#!/usr/bin/env node
import { createHash } from "node:crypto";
/**
 * End-to-end verification harness.
 *
 * Proves, against a running API + workers, that a real video travels the whole path:
 * auth -> multipart upload -> FFmpeg HLS -> post -> feed -> like -> comment -> search.
 *
 * Usage: node tools/verify.mjs [--media-only] [--api http://127.0.0.1:12002]
 */
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";

const args = process.argv.slice(2);
const apiArg = args.find((arg) => arg.startsWith("--api="))?.split("=")[1];
const API = apiArg ?? process.env.API_URL ?? "http://127.0.0.1:12002";
const mediaOnly = args.includes("--media-only");
const fixture = join(process.cwd(), "fixtures", "sample.mp4");

const results = [];
let failures = 0;

function check(name, passed, detail = "") {
  results.push({ name, passed, detail });
  if (!passed) failures += 1;
  const mark = passed ? "PASS" : "FAIL";
  console.log(`${mark}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function json(path, init = {}) {
  const hasBody = init.body !== undefined && init.body !== null;
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      ...(hasBody ? { "content-type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body, response };
}

async function waitFor(url, timeoutMs = 60_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return true;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

async function main() {
  console.log(`Lume verification against ${API}\n`);

  const apiUp = await waitFor(`${API}/v1/health`, 30_000);
  check("API health", apiUp, `${API}/v1/health`);
  if (!apiUp) return finish();

  const health = await json("/v1/health");
  check("Database reachable", health.body?.checks?.db === true, String(health.body?.checks?.db));
  check("Redis reachable", health.body?.checks?.redis === true, String(health.body?.checks?.redis));

  const email = `verify-${Date.now()}@lume.test`;
  const handle = `verify${Math.floor(Math.random() * 1e6)}`;
  const register = await json("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email,
      password: "verification-pass-2026",
      handle,
      displayName: "Verify Bot",
    }),
  });
  check(
    "Register",
    register.status === 201 || register.status === 200,
    `status ${register.status}`,
  );
  const token = register.body?.accessToken;
  check("Access token issued", Boolean(token));
  if (!token) return finish();
  const auth = { authorization: `Bearer ${token}` };

  const me = await json("/v1/users/me", { headers: auth });
  check("Authenticated profile", me.status === 200 && me.body?.handle === handle);

  const feedBefore = await json("/v1/feed?limit=12");
  check("Public feed", feedBefore.status === 200 && Array.isArray(feedBefore.body?.items));
  const startedAt = performance.now();
  for (let i = 0; i < 5; i += 1) await json("/v1/feed?limit=20");
  const feedMs = (performance.now() - startedAt) / 5;
  check("Feed latency budget", feedMs < 120, `${feedMs.toFixed(1)} ms average`);

  if (mediaOnly) {
    await verifyMedia(token);
    return finish();
  }

  const media = await verifyMedia(token);
  if (!media) return finish();

  const post = await json("/v1/posts", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      caption: `Verification clip ${new Date().toISOString()} #verify #hls`,
      mediaIds: [media.mediaId],
    }),
  });
  check("Create post", post.status === 201 || post.status === 200, `status ${post.status}`);
  const postId = post.body?.id;
  check("Post references media", post.body?.media?.[0]?.id === media.mediaId);

  const feedAfter = await json("/v1/feed?limit=5");
  check("Post is at the top of the feed", feedAfter.body?.items?.[0]?.id === postId);
  const timestamps = (feedAfter.body?.items ?? []).map((item) => item.createdAt);
  check(
    "Feed is chronological",
    timestamps.every((value, index) => index === 0 || value <= timestamps[index - 1]),
  );

  const like = await json(`/v1/posts/${postId}/like`, { method: "POST", headers: auth });
  check("Like", like.status === 200 && like.body?.liked === true, `count ${like.body?.likeCount}`);
  const unlike = await json(`/v1/posts/${postId}/like`, { method: "DELETE", headers: auth });
  check(
    "Unlike",
    unlike.status === 200 && unlike.body?.liked === false,
    `count ${unlike.body?.likeCount}`,
  );

  const comment = await json(`/v1/posts/${postId}/comments`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ body: "Verified end to end." }),
  });
  check("Comment", comment.status === 201 || comment.status === 200, `status ${comment.status}`);
  const comments = await json(`/v1/posts/${postId}/comments`);
  check("Comment is listed", comments.body?.items?.[0]?.body === "Verified end to end.");

  const search = await json(`/v1/search?q=${encodeURIComponent(handle)}`);
  check(
    "Search finds the author",
    (search.body?.users ?? []).some((user) => user.handle === handle),
  );

  const unauthorised = await json("/v1/users/me");
  check("Private route rejects anonymous callers", unauthorised.status === 401);

  const webUrl = process.env.WEB_URL ?? "http://127.0.0.1:12000";
  try {
    const proxied = await fetch(`${webUrl}/api/proxy/v1/feed?limit=1`);
    check("Web proxy serves anonymous reads", proxied.ok, `status ${proxied.status}`);
  } catch {
    console.log("SKIP  Web proxy (web is not running)");
  }

  if (postId && !process.argv.includes("--keep")) {
    const removed = await json(`/v1/posts/${postId}`, { method: "DELETE", headers: auth });
    check("Clean up verification post", removed.status === 204 || removed.status === 200);
  }

  finish();
}

async function verifyMedia(token) {
  const bytes = await readFile(fixture);
  const digest = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
  console.log(`\nFixture ${basename(fixture)} — ${bytes.length} bytes (sha256:${digest}…)\n`);

  const init = await json("/v1/media/uploads", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify({
      kind: "video",
      mime: "video/mp4",
      bytes: bytes.length,
      durationMs: 6000,
      width: 1280,
      height: 720,
    }),
  });
  check(
    "Initiate multipart upload",
    init.status === 201 || init.status === 200,
    `status ${init.status}`,
  );
  const session = init.body;
  if (!session?.uploadId) return null;
  check(
    "Part plan",
    session.partSize === 5242880 && session.partCount >= 1,
    `${session.partCount} × ${session.partSize} bytes`,
  );

  for (let part = 1; part <= session.partCount; part += 1) {
    const start = (part - 1) * session.partSize;
    const chunk = bytes.subarray(start, Math.min(start + session.partSize, bytes.length));
    const response = await fetch(`${API}/v1/media/uploads/${session.uploadId}/parts/${part}`, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/octet-stream" },
      body: chunk,
    });
    check(`Upload part ${part}`, response.ok, `status ${response.status}`);
  }

  const complete = await json(`/v1/media/uploads/${session.uploadId}/complete`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: "{}",
  });
  check(
    "Complete upload",
    complete.status === 200 || complete.status === 201,
    `status ${complete.status}`,
  );

  const started = Date.now();
  let asset = null;
  while (Date.now() - started < 90_000) {
    const current = await json(`/v1/media/${session.mediaId}`);
    if (current.body?.status === "ready") {
      asset = current.body;
      break;
    }
    if (current.body?.status === "failed") {
      check("Media processed", false, "status failed");
      return null;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  check("Media ready", Boolean(asset), `${elapsed}s`);
  if (!asset) return null;

  check(
    "Dimensions preserved",
    asset.width === 1280 && asset.height === 720,
    `${asset.width}×${asset.height}`,
  );
  check(
    "Duration preserved",
    Math.abs((asset.durationMs ?? 0) - 6000) <= 200,
    `${asset.durationMs} ms`,
  );
  check(
    "Three or more HLS renditions",
    (asset.variants ?? []).length >= 3,
    (asset.variants ?? []).map((v) => v.name).join(", "),
  );
  check("Poster generated", Boolean(asset.posterUrl));
  check("Thumbhash generated", Boolean(asset.thumbhash));
  check(
    "Dominant color generated",
    /^#[0-9a-f]{6}$/i.test(asset.dominantColor ?? ""),
    asset.dominantColor ?? "",
  );

  const masterUrl = new URL(asset.hlsUrl, API).toString();
  const master = await fetch(masterUrl);
  const masterText = await master.text();
  const streams = masterText.split("\n").filter((line) => line.startsWith("#EXT-X-STREAM-INF"));
  check("Master playlist served", master.ok, `status ${master.status}`);
  check("Master lists the ladder", streams.length >= 3, `${streams.length} variants`);

  const variantLines = masterText.split("\n").filter((line) => line && !line.startsWith("#"));
  let variantsOk = 0;
  for (const line of variantLines) {
    const url = new URL(line.trim(), masterUrl).toString();
    const response = await fetch(url);
    const text = await response.text();
    if (response.ok && text.includes("#EXT-X-ENDLIST")) variantsOk += 1;
  }
  check(
    "Every variant is complete",
    variantsOk === variantLines.length && variantsOk >= 3,
    `${variantsOk}/${variantLines.length}`,
  );

  const segmentUrl = new URL("360p/index.m3u8", masterUrl).toString();
  const segmentPlaylist = await fetch(segmentUrl)
    .then((response) => response.text())
    .catch(() => "");
  check("Segments referenced", segmentPlaylist.includes(".m4s") || segmentPlaylist.includes(".ts"));

  return { mediaId: session.mediaId, asset };
}

function finish() {
  const total = results.length;
  const passed = total - failures;
  console.log(`\n${passed}/${total} checks passed${failures ? `, ${failures} failed` : ""}.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

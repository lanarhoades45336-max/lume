#!/usr/bin/env node
/**
 * G3 gate: drive the real feed in a browser, scroll 2400px, prove cursor pagination,
 * single-video autoplay, double-tap like, and print the p95 requestAnimationFrame gap.
 *
 * Usage: node tools/verify-feed.mjs [--web=http://127.0.0.1:12000] [--api=http://127.0.0.1:12002]
 */
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const arg = (name, fallback) =>
  args.find((item) => item.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const WEB = arg("web", process.env.WEB_URL ?? "http://127.0.0.1:12000");
const API = arg("api", process.env.API_URL ?? "http://127.0.0.1:12002");

let failures = 0;
function check(name, passed, detail = "") {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!passed) failures += 1;
}

async function login() {
  const response = await fetch(`${API}/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "ada@lume.app", password: "lume2026light" }),
  });
  if (!response.ok) throw new Error(`login failed: ${response.status}`);
  return response.json();
}

const session = await login();
const auth = { authorization: `Bearer ${session.accessToken}` };

async function uploadVideoPost() {
  const bytes = await readFile(new URL("../fixtures/sample.mp4", import.meta.url));
  const init = await fetch(`${API}/v1/media/uploads`, {
    method: "POST",
    headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify({
      kind: "video",
      mime: "video/mp4",
      bytes: bytes.length,
      durationMs: 6000,
      width: 1280,
      height: 720,
    }),
  });
  if (!init.ok) throw new Error(`video upload init failed: ${init.status}`);
  const media = await init.json();
  for (let part = 1; part <= media.partCount; part += 1) {
    const start = (part - 1) * media.partSize;
    const chunk = bytes.subarray(start, Math.min(start + media.partSize, bytes.length));
    const response = await fetch(`${API}/v1/media/uploads/${media.uploadId}/parts/${part}`, {
      method: "PUT",
      headers: { ...auth, "content-type": "application/octet-stream" },
      body: chunk,
    });
    if (!response.ok) throw new Error(`video upload part ${part} failed: ${response.status}`);
  }
  const complete = await fetch(`${API}/v1/media/uploads/${media.uploadId}/complete`, {
    method: "POST",
    headers: { ...auth, "content-type": "application/json" },
    body: "{}",
  });
  if (!complete.ok) throw new Error(`video upload complete failed: ${complete.status}`);

  let asset = null;
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const response = await fetch(`${API}/v1/media/${media.mediaId}`, { headers: auth });
    const current = await response.json();
    if (current.status === "ready") {
      asset = current;
      break;
    }
    if (current.status === "failed") throw new Error("video processing failed");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (!asset) throw new Error("video processing timed out");

  const response = await fetch(`${API}/v1/posts`, {
    method: "POST",
    headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify({
      caption: `Feed autoplay fixture ${Date.now()}`,
      mediaIds: [media.mediaId],
    }),
  });
  if (!response.ok) throw new Error(`video post failed: ${response.status}`);
  return response.json();
}

let videoPost = null;
try {
  videoPost = await uploadVideoPost();
} catch (error) {
  check(
    "feed: real video fixture is available",
    false,
    error instanceof Error ? error.message : String(error),
  );
}

const feed = await fetch(`${API}/v1/feed?limit=30`, { headers: auth }).then((response) =>
  response.json(),
);
const target = feed.items?.find(
  (post) => post.id !== videoPost?.id && !post.likedByMe && post.media?.[0]?.posterUrl,
);

const firstPage = await fetch(`${API}/v1/feed?limit=20`).then((response) => response.json());
const secondPage = firstPage.nextCursor
  ? await fetch(`${API}/v1/feed?limit=20&cursor=${encodeURIComponent(firstPage.nextCursor)}`).then(
      (response) => response.json(),
    )
  : { items: [] };
const firstIds = new Set((firstPage.items ?? []).map((post) => post.id));
const disjoint = (secondPage.items ?? []).every((post) => !firstIds.has(post.id));
check(
  "feed: cursor returns a disjoint second page",
  (secondPage.items?.length ?? 0) > 0 && disjoint,
  `${firstPage.items?.length ?? 0} + ${secondPage.items?.length ?? 0} posts`,
);

const ssrHtml = await fetch(WEB).then((response) => response.text());
const ssrCount = (ssrHtml.match(/data-post-id=/g) ?? []).length;
check("feed: server renders the first page", ssrCount === 20, `${ssrCount} posts in HTML`);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));
let likedByTest = false;

try {
  await page.goto(`${WEB}/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "ada@lume.app");
  await page.fill('input[type="password"]', "lume2026light");
  await Promise.all([
    page.waitForURL((url) => !url.pathname.endsWith("/login"), { timeout: 20_000 }),
    page.click('button[type="submit"]'),
  ]);

  await page.goto(WEB, { waitUntil: "networkidle" });
  await page.waitForSelector("article.post", { timeout: 20_000 });
  const initial = await page.locator("article.post").count();

  const measureRaf = (total) =>
    page.evaluate(
      (frames) =>
        new Promise((resolve) => {
          const gaps = [];
          let last = performance.now();
          let count = 0;
          const tick = (now) => {
            gaps.push(now - last);
            last = now;
            count += 1;
            if (count < frames) requestAnimationFrame(tick);
            else resolve(gaps);
          };
          requestAnimationFrame(tick);
        }),
      total,
    );

  let p95 = 0;
  let gaps = [];
  if (videoPost) {
    const videoCard = page.locator(`[data-post-id="${videoPost.id}"]`);
    await videoCard.evaluate((element) => element.scrollIntoView({ block: "center" }));
    await page
      .waitForFunction(
        (id) => {
          const shell = document.querySelector(`[data-post-id="${id}"] .video-shell`);
          return shell?.getAttribute("data-playing") === "true";
        },
        videoPost.id,
        { timeout: 30_000 },
      )
      .catch(() => undefined);
    const inView = await page.evaluate((id) => {
      const card = document.querySelector(`[data-post-id="${id}"]`);
      const shell = card?.querySelector(".video-shell");
      const video = card?.querySelector("video");
      return {
        playing: document.querySelectorAll('[data-playing="true"]').length,
        paused: video?.paused ?? true,
        currentTime: video?.currentTime ?? 0,
        shell: shell?.getAttribute("data-playing"),
      };
    }, videoPost.id);
    check(
      "feed: exactly one video plays in the viewport",
      inView.playing === 1 &&
        inView.shell === "true" &&
        inView.paused === false &&
        inView.currentTime > 0,
      `${inView.playing} playing, paused=${inView.paused}, t=${inView.currentTime.toFixed(2)}s`,
    );

    gaps = await measureRaf(180);
    const sorted = gaps.slice().sort((a, b) => a - b);
    p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;
    const stillPlaying = await page.locator('[data-playing="true"]').count();
    check(
      "feed: p95 RAF gap stays under 20 ms with video playing",
      p95 < 20 && stillPlaying === 1,
      `${p95.toFixed(1)} ms over ${gaps.length} frames, ${stillPlaying} playing`,
    );
  }

  for (let step = 0; step < 8; step += 1) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(90);
  }

  await page
    .waitForFunction(
      () => document.querySelectorAll('[data-playing="true"]').length === 0,
      undefined,
      {
        timeout: 10_000,
      },
    )
    .catch(() => undefined);
  const away = await page.evaluate(() => ({
    playing: document.querySelectorAll('[data-playing="true"]').length,
    paused: [...document.querySelectorAll("video")].every((video) => video.paused),
  }));
  check(
    "feed: zero videos play outside the viewport",
    away.playing === 0 && away.paused,
    `${away.playing} playing, all paused=${away.paused}`,
  );

  await page
    .waitForFunction(() => document.querySelectorAll("article.post").length > 20, undefined, {
      timeout: 20_000,
    })
    .catch(() => undefined);
  const afterScroll = await page.locator("article.post").count();
  check(
    "feed: scroll 2400px paginates past the first page",
    afterScroll > 20,
    `${ssrCount} SSR / ${initial} hydrated -> ${afterScroll} client posts`,
  );
  check(
    "feed: no console errors",
    consoleErrors.length === 0,
    consoleErrors.slice(0, 2).join(" | "),
  );

  if (!target) {
    check("feed: found an unliked post for double tap", false, "no target");
  } else {
    const card = page.locator(`[data-post-id="${target.id}"]`);
    await card.scrollIntoViewIfNeeded();
    const counter = card.locator("[data-like-count]");
    const before = Number(await counter.getAttribute("data-like-count"));
    await card.locator(".post-media").dblclick();
    await page
      .waitForFunction(
        ({ id, count }) => {
          const button = document.querySelector(`[data-post-id="${id}"] [data-like-count]`);
          return Number(button?.getAttribute("data-like-count")) > count;
        },
        { id: target.id, count: before },
        { timeout: 10_000 },
      )
      .catch(() => undefined);
    const after = Number(await counter.getAttribute("data-like-count"));
    likedByTest = after > before;
    check("feed: double tap increments the like", after > before, `${before} -> ${after}`);

    const burstGaps = await measureRaf(60);
    const burstSorted = burstGaps.slice().sort((a, b) => a - b);
    const burstP95 = burstSorted[Math.max(0, Math.ceil(burstSorted.length * 0.95) - 1)] ?? 0;
    check(
      "feed: like burst holds the frame budget",
      burstP95 < 20,
      `p95 ${burstP95.toFixed(1)} ms`,
    );
  }

  console.log(`\np95 RAF gap ${p95.toFixed(1)} ms over ${gaps.length} frames`);
} catch (error) {
  check("feed: run completed", false, error instanceof Error ? error.message : String(error));
} finally {
  await browser.close();
  if (likedByTest && target) {
    await fetch(`${API}/v1/posts/${target.id}/like`, { method: "DELETE", headers: auth }).catch(
      () => undefined,
    );
  }
  if (videoPost) {
    await fetch(`${API}/v1/posts/${videoPost.id}`, { method: "DELETE", headers: auth }).catch(
      () => undefined,
    );
  }
}

console.log(
  `\n${failures === 0 ? "PASS" : "FAIL"}  ${failures === 0 ? "feed gate clean" : `${failures} check(s) failed`}`,
);
process.exit(failures === 0 ? 0 : 1);

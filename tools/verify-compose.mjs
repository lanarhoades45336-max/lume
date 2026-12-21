#!/usr/bin/env node
import { execFile } from "node:child_process";
/**
 * G2 gate: drive the composer in a real browser, publish a 4:5 frame with a look and
 * a text overlay, then prove the published poster keeps the 0.8 ratio and new bytes.
 *
 * Usage: node tools/verify-compose.mjs [--web=http://127.0.0.1:12000] [--api=http://127.0.0.1:12002]
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { chromium } from "playwright";

const run = promisify(execFile);
const args = process.argv.slice(2);
const arg = (name, fallback) =>
  args.find((item) => item.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const WEB = arg("web", process.env.WEB_URL ?? "http://127.0.0.1:12000");
const API = arg("api", process.env.API_URL ?? "http://127.0.0.1:12002");
const fixture = join(process.cwd(), "fixtures", "landscape.jpg");
const posterPath = join(process.cwd(), "fixtures", ".compose-poster.jpg");

let failures = 0;
function check(name, passed, detail = "") {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!passed) failures += 1;
}

async function apiJson(path, init = {}) {
  const response = await fetch(`${API}${path}`, init);
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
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

const sha = (buffer) => createHash("sha256").update(buffer).digest("hex");

async function dimensions(file) {
  const { stdout } = await run("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height",
    "-of",
    "json",
    file,
  ]);
  const stream = JSON.parse(stdout).streams?.[0];
  return { width: Number(stream.width), height: Number(stream.height) };
}

const session = await login();
const auth = { authorization: `Bearer ${session.accessToken}` };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
let postId = null;

try {
  await page.goto(`${WEB}/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "ada@lume.app");
  await page.fill('input[type="password"]', "lume2026light");
  await Promise.all([
    page.waitForURL((url) => !url.pathname.endsWith("/login"), { timeout: 20_000 }),
    page.click('button[type="submit"]'),
  ]);
  check("composer: signed in through the web form", true, page.url());

  await page.goto(`${WEB}/upload`, { waitUntil: "networkidle" });
  await page.setInputFiles('input[type="file"]', fixture);
  await page.waitForSelector("[data-crop]", { timeout: 20_000 });

  await page.click('[data-aspect="4:5"]');
  await page.click('[data-lut="ember"]');
  await page.fill('input[placeholder="A line of light"]', "Golden hour");

  const frame = page.locator('[data-crop="4:5"]');
  check("composer: crop frame exposes 4:5", (await frame.count()) === 1);
  const before = await frame.getAttribute("aria-valuetext");
  check("composer: crop frame has aria-valuetext", Boolean(before), before ?? "");
  await frame.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const after = await frame.getAttribute("aria-valuetext");
  check("composer: arrow keys move the crop", before !== after, `${before} -> ${after}`);

  await page.click('button:has-text("Publish")');
  await page.waitForURL(/\/p\/[0-9a-f-]{36}/, { timeout: 120_000 });
  postId = page.url().split("/p/")[1]?.split(/[?#]/)[0] ?? null;
  check("composer: publish reached a post page", Boolean(postId), postId ?? "");

  const post = await apiJson(`/v1/posts/${postId}`, { headers: auth });
  const media = post.body?.media?.[0];
  check("composer: post carries one media asset", Boolean(media), media?.status ?? "missing");

  for (let attempt = 0; attempt < 60 && media?.status !== "ready"; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const again = await apiJson(`/v1/media/${media.id}`, { headers: auth });
    Object.assign(media, again.body ?? {});
  }
  check("composer: media is ready", media?.status === "ready", media?.status ?? "");

  const poster = await fetch(`${API}/v1/media/${media.id}/poster`);
  const bytes = Buffer.from(await poster.arrayBuffer());
  await writeFile(posterPath, bytes);
  const { width, height } = await dimensions(posterPath);
  const ratio = width / height;
  const drift = Math.abs(ratio - 0.8) / 0.8;
  check(
    "composer: poster is 4:5 (0.8 ±1%)",
    drift <= 0.01,
    `${width}x${height} → ${ratio.toFixed(4)} (${(drift * 100).toFixed(2)}% drift)`,
  );

  const source = await readFile(fixture);
  check(
    "composer: poster bytes differ from the original",
    sha(source) !== sha(bytes),
    `${sha(source).slice(0, 12)} vs ${sha(bytes).slice(0, 12)}`,
  );

  console.log(`\nposter ${width}x${height}, ratio ${ratio.toFixed(4)}`);
} catch (error) {
  check("composer: run completed", false, error instanceof Error ? error.message : String(error));
} finally {
  await browser.close();
  if (postId)
    await apiJson(`/v1/posts/${postId}`, { method: "DELETE", headers: auth }).catch(() => {});
}

console.log(
  `\n${failures === 0 ? "PASS" : "FAIL"}  ${failures === 0 ? "composer gate clean" : `${failures} check(s) failed`}`,
);
process.exit(failures === 0 ? 0 : 1);

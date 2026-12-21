#!/usr/bin/env node
/**
 * G3 gate: drive the real feed in a browser, scroll 2400px, prove cursor pagination,
 * single-video autoplay, double-tap like, and print the p95 requestAnimationFrame gap.
 *
 * Usage: node tools/verify-feed.mjs [--web=http://127.0.0.1:12000] [--api=http://127.0.0.1:12002]
 */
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
const feed = await fetch(`${API}/v1/feed?limit=30`, { headers: auth }).then((response) =>
  response.json(),
);
const target = feed.items?.find((post) => !post.likedByMe && post.media?.[0]?.posterUrl);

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
  const raf = measureRaf(180);

  for (let step = 0; step < 8; step += 1) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(90);
  }

  const gaps = await raf;
  const sorted = gaps.slice().sort((a, b) => a - b);
  const p95 = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;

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
  check("feed: p95 RAF gap stays interactive", p95 < 120, `${p95.toFixed(1)} ms`);

  const playing = await page.locator('[data-playing="true"]').count();
  check("feed: at most one video plays", playing <= 1, `${playing} playing`);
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
      burstP95 < 40,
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
}

console.log(
  `\n${failures === 0 ? "PASS" : "FAIL"}  ${failures === 0 ? "feed gate clean" : `${failures} check(s) failed`}`,
);
process.exit(failures === 0 ? 0 : 1);

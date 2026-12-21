#!/usr/bin/env node
/** R2 gate: adaptive two-column feed at 768px with fade/scale entry. */
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const WEB = process.env.WEB_URL ?? "http://127.0.0.1:12000";
const EMAIL = process.env.GRID_EMAIL ?? "ada@lume.app";
const PASSWORD = process.env.GRID_PASSWORD ?? "lume2026light";

let failures = 0;
function check(name, passed, detail = "") {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!passed) failures += 1;
}

const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({ viewport: { width: 768, height: 1000 } });
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));

async function login() {
  await page.goto(`${WEB}/login`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await Promise.all([
    page.waitForURL((url) => new URL(url).pathname === "/", { timeout: 15_000 }),
    page.getByRole("button", { name: "Sign in" }).click(),
  ]);
  await page.waitForSelector("[data-feed-count] [data-post-id]", { timeout: 10_000 });
}

function trackCount(value) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

try {
  await login();
  await page.waitForTimeout(500);

  const layout = await page.evaluate(() => {
    const feed = document.querySelector("[data-feed-count]");
    const items = [...document.querySelectorAll("[data-feed-count] .feed-item")].slice(0, 2);
    const first = items[0]?.getBoundingClientRect();
    const second = items[1]?.getBoundingClientRect();
    return {
      columns: feed ? getComputedStyle(feed).gridTemplateColumns : "",
      width: feed?.getBoundingClientRect().width ?? 0,
      first: first ? { x: first.x, y: first.y, width: first.width } : null,
      second: second ? { x: second.x, y: second.y, width: second.width } : null,
    };
  });

  check("R2: feed uses two grid tracks at 768px", trackCount(layout.columns) === 2, layout.columns);
  check(
    "R2: the first two posts sit side by side",
    Boolean(
      layout.first &&
        layout.second &&
        Math.abs(layout.first.y - layout.second.y) < 4 &&
        layout.second.x - layout.first.x > layout.first.width * 0.8,
    ),
    `x=${layout.first?.x.toFixed(0)}/${layout.second?.x.toFixed(0)} y=${layout.first?.y.toFixed(0)}/${layout.second?.y.toFixed(0)}`,
  );

  const transition = await page.evaluate(() => {
    const post = document.querySelector("[data-post-id][data-transition]");
    if (!post) return null;
    return {
      value: post.getAttribute("data-transition"),
      animation: getComputedStyle(post).animationName,
      duration: getComputedStyle(post).animationDuration,
    };
  });
  check(
    "R2: posts declare a fade/scale entry transition",
    transition?.value === "fade-scale" && transition.animation.includes("post-enter"),
    `${transition?.value} ${transition?.animation} ${transition?.duration}`,
  );

  await mkdir("tmp", { recursive: true });
  await page.screenshot({ path: "tmp/verify-grid-768.png", fullPage: false });
  console.log("screenshot: tmp/verify-grid-768.png");

  await page.setViewportSize({ width: 390, height: 900 });
  await page.waitForTimeout(250);
  const narrow = await page.evaluate(() => {
    const feed = document.querySelector("[data-feed-count]");
    return feed ? getComputedStyle(feed).gridTemplateColumns : "";
  });
  check("R2: feed collapses to one track at 390px", trackCount(narrow) === 1, narrow);

  check("R2: no console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");
} finally {
  await browser.close();
}

if (failures > 0) {
  console.error(`\nFAIL grid gate: ${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nPASS grid gate clean");

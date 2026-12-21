#!/usr/bin/env node
/**
 * INP-R1/R2 gate: click real controls on the feed and require Event Timing entries.
 * Also proves a broken probe scores 0 instead of becoming notApplicable.
 */
import { createRequire } from "node:module";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const config = require("./lighthouse.config.cjs");
const InpAudit = config.audits[0].implementation;

const WEB = process.env.WEB_URL ?? "http://127.0.0.1:12000";
const EMAIL = process.env.INP_EMAIL ?? "ada@lume.app";
const PASSWORD = process.env.INP_PASSWORD ?? "lume2026light";

let failures = 0;
function check(name, passed, detail = "") {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!passed) failures += 1;
}

const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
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
  await page.waitForSelector("[data-post-id]", { timeout: 10_000 });
}

async function armProbe() {
  await page.evaluate(() => {
    globalThis.__inpDurations = [];
    if (globalThis.__inpObserver) return;
    globalThis.__inpObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        globalThis.__inpDurations.push({ duration: entry.duration, name: entry.name });
      }
    });
    globalThis.__inpObserver.observe({ type: "event", buffered: true, durationThreshold: 16 });
  });
}

async function measure(selector) {
  const target = page.locator(selector).first();
  if ((await target.count()) === 0) return { missing: true, durations: [] };
  await armProbe();
  await target.click({ noWaitAfter: true });
  await page.waitForTimeout(350);
  return page.evaluate(() => ({ missing: false, durations: globalThis.__inpDurations }));
}

try {
  await login();

  const themeTarget = await page.locator("[data-theme-toggle]").count();
  if (themeTarget === 0) {
    const fallback = await measure("h1");
    check(
      "INP-R1: theme toggle exists and produces Event Timing entries",
      false,
      `toggle missing; fallback h1 durations=${fallback.durations.length}`,
    );
  } else {
    const before = await page.evaluate(() => document.documentElement.dataset.theme);
    const theme = await measure("[data-theme-toggle]");
    const after = await page.evaluate(() => document.documentElement.dataset.theme);
    check(
      "INP-R1: theme toggle changes theme and produces Event Timing entries",
      before !== after && theme.durations.length > 0,
      `${before}->${after}, durations=${theme.durations.length}, max=${Math.max(0, ...theme.durations.map((entry) => entry.duration))}ms`,
    );
  }

  const likeBefore = await page
    .locator("[data-post-id] button[data-liked]")
    .first()
    .getAttribute("data-like-count");
  const like = await measure("[data-post-id] button[data-liked]");
  const likeAfter = await page
    .locator("[data-post-id] button[data-liked]")
    .first()
    .getAttribute("data-like-count");
  check(
    "INP-R1: like changes count and produces Event Timing entries",
    likeBefore !== likeAfter && like.durations.length > 0,
    `${likeBefore}->${likeAfter}, durations=${like.durations.length}, max=${Math.max(0, ...like.durations.map((entry) => entry.duration))}ms`,
  );

  const broken = await InpAudit.audit(
    { InpProbe: { error: "probe exploded", timing: null, entries: 0, interactive: true } },
    { options: {} },
  );
  check(
    "INP-R2: probe error scores 0, never notApplicable",
    broken.score === 0 && !broken.notApplicable,
    `score=${broken.score} notApplicable=${Boolean(broken.notApplicable)}`,
  );

  const noControl = await InpAudit.audit(
    { InpProbe: { error: null, timing: 0, entries: 0, interactive: false } },
    { options: {} },
  );
  check(
    "INP-R2: no interactive control is the only notApplicable case",
    noControl.notApplicable === true,
    `notApplicable=${Boolean(noControl.notApplicable)}`,
  );

  check("INP: no console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");
} finally {
  await browser.close();
}

if (failures > 0) {
  console.error(`\nFAIL INP gate: ${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nPASS INP gate clean");

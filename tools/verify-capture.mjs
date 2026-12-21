#!/usr/bin/env node
/** R3 gate: central capture button, swipe-up gesture, and native camera capture. */
import { chromium } from "playwright";

const WEB = process.env.WEB_URL ?? "http://127.0.0.1:12000";
const EMAIL = process.env.CAPTURE_EMAIL ?? "ada@lume.app";
const PASSWORD = process.env.CAPTURE_PASSWORD ?? "lume2026light";

let failures = 0;
function check(name, passed, detail = "") {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!passed) failures += 1;
}

const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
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
  await page.waitForSelector("[data-capture-gesture] [data-post-id]", { timeout: 10_000 });
}

async function swipeUp() {
  const box = await page.locator("[data-capture-gesture]").boundingBox();
  if (!box) throw new Error("capture gesture area not found");
  const x = Math.round(box.x + box.width / 2);
  const startY = Math.round(box.y + Math.min(box.height - 20, 420));
  const endY = startY - 150;
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y: startY }],
  });
  for (let step = 1; step <= 5; step += 1) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: Math.round(startY + ((endY - startY) * step) / 5) }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

try {
  await login();

  const fab = page.locator('[data-capture="fab"]');
  check(
    "R3: central capture button is visible",
    (await fab.count()) === 1 && (await fab.isVisible()),
    (await fab.getAttribute("href")) ?? "",
  );

  await swipeUp();
  await page.waitForURL((url) => new URL(url).pathname === "/upload", { timeout: 10_000 });
  check("R3: swipe-up opens the composer", new URL(page.url()).pathname === "/upload");
  await page.waitForSelector("[data-composer]", { timeout: 10_000 });
  check(
    "R3: composer is mounted",
    (await page.locator("[data-composer]").count()) === 1,
    await page.locator("[data-composer]").getAttribute("data-composer"),
  );

  const camera = page.locator('input[type="file"][capture]');
  check(
    "R3: native camera input exposes capture",
    (await camera.count()) === 1 &&
      (await camera.getAttribute("capture")) === "environment" &&
      (await camera.getAttribute("accept"))?.includes("image"),
    `${await camera.getAttribute("capture")} ${await camera.getAttribute("accept")}`,
  );
  check(
    "R3: camera action is offered to the user",
    (await page.getByRole("button", { name: "Take a photo" }).count()) === 1,
  );

  await page.goto(`${WEB}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-capture="fab"]');
  await page.locator('[data-capture="fab"]').click();
  await page.waitForURL((url) => new URL(url).pathname === "/upload", { timeout: 10_000 });
  check("R3: tapping the central button opens the composer", true);

  check("R3: no console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");
} finally {
  await browser.close();
}

if (failures > 0) {
  console.error(`\nFAIL capture gate: ${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nPASS capture gate clean");

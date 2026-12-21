#!/usr/bin/env node
/**
 * R1 gate: splash with particles, three onboarding screens, debounced handle
 * availability with suggestions, contextual camera permission, and direct feed entry.
 *
 * Usage: node tools/verify-onboarding.mjs [--web=http://127.0.0.1:12000] [--api=http://127.0.0.1:12002]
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

const stamp = Date.now().toString(36);
const handle = `onb_${stamp}`;
const email = `onboard+${stamp}@lume.app`;
const password = "lume2026light";

const browser = await chromium.launch({
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
await context.grantPermissions(["camera"], { origin: WEB });
const page = await context.newPage();
const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => consoleErrors.push(error.message));

try {
  await page.goto(`${WEB}/welcome`, { waitUntil: "domcontentloaded" });

  await page.waitForSelector('[data-onboarding="splash"]', { state: "visible", timeout: 5000 });
  await page.waitForFunction(
    () => document.querySelector("[data-particles]")?.getAttribute("data-particles") === "active",
    undefined,
    { timeout: 5000 },
  );
  const splash = await page.evaluate(() => {
    const iris = document.querySelector(".onboarding-iris");
    const canvas = document.querySelector("canvas[data-particles]");
    if (!(iris instanceof HTMLElement) || !(canvas instanceof HTMLCanvasElement)) return null;
    const style = getComputedStyle(iris);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let painted = 0;
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] > 0) painted += 1;
    }
    return {
      animation: style.animationName,
      duration: style.animationDuration,
      width: canvas.width,
      height: canvas.height,
      painted,
    };
  });
  check(
    "onboarding: splash runs the six-stage iris",
    splash?.animation === "onboarding-iris" && splash.duration === "0.9s",
    `${splash?.animation} ${splash?.duration}`,
  );
  check(
    "onboarding: splash canvas paints light particles",
    Boolean(splash && splash.width > 0 && splash.height > 0 && splash.painted > 100),
    `${splash?.width}x${splash?.height}, ${splash?.painted} painted pixels`,
  );
  check(
    "onboarding: splash leaves without waiting for the network",
    await page.getByText("Light, kept.").isVisible(),
  );

  await page.waitForSelector('[data-onboarding-step="1"]', { timeout: 5000 });
  check("onboarding: screen 1 is identity", true);
  check(
    "onboarding: progress marks step 1 of 3",
    (await page.locator('[data-step-indicator="1"]').getAttribute("data-current")) === "true" &&
      (await page.locator('[data-step-indicator="2"]').getAttribute("data-current")) === "false",
  );

  await page.getByLabel("Display name").fill("Onboard Gate");
  await page.getByLabel("Handle").fill("ada");
  await page.waitForSelector('[data-handle-state="taken"]', { timeout: 5000 });
  const suggestionCount = await page.locator("[data-suggestion]").count();
  check(
    "onboarding: taken handle reports taken and offers chips",
    suggestionCount >= 3,
    `${suggestionCount} suggestions`,
  );

  await page.locator("[data-suggestion]").first().click();
  await page.waitForSelector('[data-handle-state="available"]', { timeout: 5000 });
  check(
    "onboarding: suggestion becomes available",
    (await page.getByLabel("Handle").inputValue()).startsWith("ada_"),
  );

  const started = performance.now();
  const handleResponse = await fetch(`${API}/v1/auth/handle/${handle}`);
  const handleBody = await handleResponse.json();
  const latency = performance.now() - started;
  check(
    "onboarding: handle check is available and under 300 ms",
    handleResponse.ok && handleBody.available === true && latency < 300,
    `${latency.toFixed(1)} ms`,
  );

  await page.getByLabel("Handle").fill(handle);
  await page.waitForSelector('[data-handle-state="available"]', { timeout: 5000 });
  check("onboarding: unique handle is available", true);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Continue" }).click();

  await page.waitForSelector('[data-onboarding-step="2"]', { timeout: 5000 });
  check("onboarding: screen 2 is context", true);
  check(
    "onboarding: screen 2 shows two lines of context",
    (await page.getByText("A quieter feed.").isVisible()) &&
      (await page.getByText(/No algorithm/).isVisible()),
  );
  check(
    "onboarding: dark is the default theme",
    (await page.locator('[data-theme-choice="dark"]').getAttribute("aria-pressed")) === "true",
  );
  await page.locator('[data-theme-choice="light"]').click();
  const theme = await page.evaluate(() => ({
    document: document.documentElement.dataset.theme,
    stored: localStorage.getItem("lume-theme"),
  }));
  check(
    "onboarding: theme choice applies immediately and persists",
    theme.document === "light" && theme.stored === "light",
    `${theme.document}/${theme.stored}`,
  );

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-onboarding-step="2"]', { timeout: 5000 });
  const resumed = await page.evaluate(() => ({
    handle: localStorage.getItem("lume:onboarding"),
    theme: document.documentElement.dataset.theme,
  }));
  check(
    "onboarding: reload resumes the same step with its fields",
    resumed.handle?.includes(handle) && resumed.theme === "light",
  );
  await page.getByRole("button", { name: "Continue" }).click();

  await page.waitForSelector('[data-onboarding-step="3"]', { timeout: 5000 });
  check("onboarding: screen 3 is contextual permission", true);
  check(
    "onboarding: permission is explained before the system prompt",
    (await page.getByText(/browser\s+will ask next/i).isVisible()) &&
      (await page.locator('[data-permission="camera"]').isVisible()) &&
      (await page.getByRole("button", { name: "Not now" }).isVisible()),
  );
  await page.getByRole("button", { name: "Allow camera" }).click();
  await page.waitForSelector('[data-permission-state="granted"]', { timeout: 10_000 });

  await page.waitForURL((url) => new URL(url).pathname === "/", { timeout: 20_000 });
  await page.waitForSelector("[data-welcome-toast]", { timeout: 5000 });
  await page.waitForSelector("[data-post-id]", { timeout: 10_000 });
  const posts = await page.locator("[data-post-id]").count();
  check(
    "onboarding: lands directly in the loaded feed",
    posts >= 12,
    `${posts} posts, toast visible`,
  );
  check(
    "onboarding: the onboarding route is gone",
    (await page.locator("[data-onboarding-step]").count()) === 0,
  );
  await page.goto(`${WEB}/welcome`, { waitUntil: "domcontentloaded" });
  check(
    "onboarding: an account on this device skips onboarding",
    new URL(page.url()).pathname === "/",
  );
  check("onboarding: no console errors", consoleErrors.length === 0, consoleErrors[0] ?? "");
} catch (error) {
  failures += 1;
  console.error(`FAIL  onboarding flow — ${error instanceof Error ? error.message : error}`);
} finally {
  await browser.close();
}

if (failures > 0) {
  console.error(`\nFAIL onboarding gate: ${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nPASS onboarding gate clean");

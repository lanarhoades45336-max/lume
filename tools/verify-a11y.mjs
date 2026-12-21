import { createRequire } from "node:module";
import { chromium } from "playwright";

const BASE = process.env.WEB_URL ?? "http://127.0.0.1:12000";
const API = process.env.API_URL ?? "http://127.0.0.1:12002";
const EMAIL = process.env.A11Y_EMAIL ?? "ada@lume.app";
const PASSWORD = process.env.A11Y_PASSWORD ?? "lume2026light";
const require = createRequire(import.meta.url);
const axePath = require.resolve("axe-core/axe.min.js");
const THEMES = ["light", "dark"];

const feed = await fetch(`${API}/v1/feed?limit=3`).then((response) => response.json());
const posts = (feed.items ?? []).slice(0, 2).map((post) => post.id);
if (posts.length < 2) throw new Error("a11y gate needs at least two seeded posts");

const routes = [
  "/",
  "/explore",
  "/notifications",
  "/settings",
  "/upload",
  "/login",
  "/register",
  "/offline",
  `/p/${posts[0]}`,
  `/p/${posts[1]}`,
  "/u/ada",
  "/u/luz",
];

async function login(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await Promise.all([
    page.waitForURL((url) => new URL(url).pathname === "/", { timeout: 15_000 }),
    page.getByRole("button", { name: "Sign in" }).click(),
  ]);
}

const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const failures = [];
let checks = 0;

for (const theme of THEMES) {
  const context = await browser.newContext({
    colorScheme: theme,
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await login(page);

  for (const route of routes) {
    await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
    await page.evaluate((wanted) => {
      document.documentElement.dataset.theme = wanted;
    }, theme);
    await page.addScriptTag({ path: axePath });
    const result = await page.evaluate(async () => {
      return await globalThis.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      });
    });
    checks += 1;
    if (result.violations.length > 0) {
      failures.push({ theme, route, violations: result.violations });
      console.error(`FAIL ${theme} ${route}: ${result.violations.length} axe violations`);
    } else {
      console.log(`PASS ${theme} ${route}`);
    }
  }

  await context.close();
}

await browser.close();

if (failures.length > 0) {
  for (const failure of failures) {
    for (const violation of failure.violations) {
      console.error(
        `\n[${failure.theme} ${failure.route}] ${violation.id} (${violation.impact}): ${violation.help}`,
      );
      for (const node of violation.nodes.slice(0, 3)) {
        console.error(`  ${node.target.join(" ")}`);
        console.error(`  ${node.failureSummary?.split("\n").join(" ")}`);
      }
    }
  }
  console.error(`\nFAIL a11y gate: ${failures.length}/${checks} route/theme checks failed`);
  process.exit(1);
}

console.log(`\nPASS a11y gate clean: ${checks} route/theme checks, zero axe violations`);

import { chromium } from "playwright";

const BASE = process.env.WEB_URL ?? "http://127.0.0.1:12000";
const ROUTE = process.env.PERF_ROUTE ?? "/";
const FRAMES = Number(process.env.PERF_FRAMES ?? 180);

const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  reducedMotion: "no-preference",
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send("Performance.enable");

await page.goto(`${BASE}${ROUTE}`, { waitUntil: "networkidle" });
await page.waitForTimeout(500);

const webVitals = await page.evaluate(async (frames) => {
  const lcp = { value: 0 };
  const cls = { value: 0 };
  const longTasks = { total: 0, count: 0 };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) lcp.value = Math.max(lcp.value, entry.startTime);
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.hadRecentInput) cls.value += entry.value;
    }
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      longTasks.total += Math.max(0, entry.duration - 50);
      longTasks.count += 1;
    }
  }).observe({ type: "longtask", buffered: true });

  const deltas = [];
  let previous = performance.now();
  const startScroll = window.scrollY;
  await new Promise((resolve) => {
    function tick(now) {
      deltas.push(now - previous);
      previous = now;
      window.scrollBy(0, 24);
      if (
        deltas.length >= frames ||
        window.scrollY + window.innerHeight >= document.body.scrollHeight - 2
      ) {
        resolve();
      } else {
        requestAnimationFrame(tick);
      }
    }
    requestAnimationFrame(tick);
  });
  const scrolled = window.scrollY - startScroll;
  window.scrollTo(0, startScroll);
  deltas.sort((a, b) => a - b);
  const percentile = (p) => deltas[Math.min(deltas.length - 1, Math.ceil(p * deltas.length) - 1)];
  return {
    frames: deltas.length,
    p50: percentile(0.5),
    p95: percentile(0.95),
    max: deltas.at(-1) ?? 0,
    lcp: lcp.value,
    cls: cls.value,
    tbt: longTasks.total,
    longTasks: longTasks.count,
    scrolled,
  };
}, FRAMES);

await page.evaluate(() => {
  globalThis.__inpDurations = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) globalThis.__inpDurations.push(entry.duration);
  }).observe({ type: "event", buffered: true, durationThreshold: 16 });
});
const inpTarget = page.locator("[data-theme-toggle], [data-liked], button").first();
if ((await inpTarget.count()) === 0) throw new Error("perf gate needs a control with a handler");
await inpTarget.click();
await page.waitForTimeout(250);
const inp = await page.evaluate(() => ({
  durations: globalThis.__inpDurations,
}));
const inpProbe = inp.durations.length ? Math.max(...inp.durations) : null;

const { metrics } = await cdp.send("Performance.getMetrics");
const metric = (name) => metrics.find((entry) => entry.name === name)?.value ?? 0;
const taskSeconds = metric("TaskDuration");
const scriptSeconds = metric("ScriptDuration");

const checks = [
  ["p95 RAF", webVitals.p95, 20, "ms"],
  ["LCP", webVitals.lcp, 1500, "ms"],
  ["CLS", webVitals.cls, 0.02, ""],
  ["TBT", webVitals.tbt, 200, "ms"],
  ["INP probe", inpProbe, 100, "ms"],
];
let failed = inp.durations.length === 0;
console.log(`${failed ? "FAIL" : "PASS"} INP entries=${inp.durations.length} (needs at least one)`);
for (const [name, value, limit, unit] of checks) {
  const ok = typeof value === "number" && value <= limit;
  if (!ok) failed = true;
  console.log(
    `${ok ? "PASS" : "FAIL"} ${name}=${typeof value === "number" ? value.toFixed(2) : "none"}${unit} (budget ${limit}${unit})`,
  );
}

console.log(
  `CDP TaskDuration=${(taskSeconds * 1000).toFixed(1)}ms ScriptDuration=${(scriptSeconds * 1000).toFixed(1)}ms`,
);
console.log(
  `RAF p50=${webVitals.p50.toFixed(2)}ms p95=${webVitals.p95.toFixed(2)}ms max=${webVitals.max.toFixed(2)}ms over ${webVitals.frames} frames while scrolling ${webVitals.scrolled}px`,
);
console.log(
  `Long tasks=${webVitals.longTasks}, total blocking ${webVitals.tbt.toFixed(1)}ms, INP probe=${typeof inpProbe === "number" ? inpProbe.toFixed(1) : "none"}ms`,
);

await browser.close();
if (failed) process.exit(1);
console.log("PASS perf gate clean");

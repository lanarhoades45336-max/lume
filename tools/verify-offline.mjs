#!/usr/bin/env node
/**
 * G5 gate: prove the PWA manifest, service worker shell, IndexedDB draft autosave,
 * and the offline outbox publishing after reconnect.
 *
 * Usage: node tools/verify-offline.mjs [--web=http://127.0.0.1:12000] [--api=http://127.0.0.1:12002]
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

const login = await fetch(`${API}/v1/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: "ada@lume.app", password: "lume2026light" }),
});
if (!login.ok) throw new Error(`API login failed: ${login.status}`);
const session = await login.json();
const auth = { authorization: `Bearer ${session.accessToken}` };

const manifestResponse = await fetch(`${WEB}/manifest.webmanifest`);
const manifest = manifestResponse.ok ? await manifestResponse.json() : null;
check("offline: manifest is served", manifestResponse.ok, `status ${manifestResponse.status}`);
check(
  "offline: manifest is installable",
  manifest?.name === "Lume — light, kept" &&
    manifest?.short_name === "Lume" &&
    manifest?.start_url === "/" &&
    manifest?.display === "standalone" &&
    /^#([0-9a-f]{6})$/i.test(manifest?.theme_color ?? "") &&
    (manifest?.icons ?? []).some((icon) => icon.sizes === "192x192") &&
    (manifest?.icons ?? []).some((icon) => icon.sizes === "512x512") &&
    (manifest?.icons ?? []).some((icon) => icon.purpose === "maskable"),
  `${manifest?.icons?.length ?? 0} icons`,
);
const iconResponse = await fetch(`${WEB}/icons/maskable-512.png`);
check(
  "offline: maskable icon is served",
  iconResponse.ok && iconResponse.headers.get("content-type")?.includes("image/png"),
  `status ${iconResponse.status}`,
);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
const page = await context.newPage();
const consoleErrors = [];
let offlineMode = false;
page.on("console", (message) => {
  if (!offlineMode && message.type() === "error") consoleErrors.push(message.text());
});
page.on("pageerror", (error) => {
  if (!offlineMode) consoleErrors.push(error.message);
});
const caption = `Offline draft ${Date.now()} #offlinegate`;
let postId = null;

async function readStore(store, key) {
  return page.evaluate(
    async ({ storeName, keyName }) => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open("lume", 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return new Promise((resolve) => {
        const request = db.transaction(storeName, "readonly").objectStore(storeName).get(keyName);
        request.onsuccess = () => {
          const record = request.result;
          resolve(
            record
              ? {
                  caption: record.caption,
                  kind: record.kind,
                  fileSize: record.file?.size ?? 0,
                }
              : null,
          );
        };
        request.onerror = () => resolve(null);
      });
    },
    { storeName: store, keyName: key },
  );
}

try {
  await page.goto(`${WEB}/login`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', "ada@lume.app");
  await page.fill('input[type="password"]', "lume2026light");
  await Promise.all([
    page.waitForURL((url) => !url.pathname.endsWith("/login"), { timeout: 20_000 }),
    page.click('button[type="submit"]'),
  ]);

  await page.goto(`${WEB}/upload`, { waitUntil: "networkidle" });
  await page.waitForSelector("[data-phase]", { timeout: 20_000 });
  const firstWorker = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return { supported: false };
    const registration = await navigator.serviceWorker.ready;
    return {
      supported: true,
      active: Boolean(registration.active),
      controller: Boolean(navigator.serviceWorker.controller),
      scope: registration.scope,
    };
  });
  check("offline: service worker is active", firstWorker.supported && firstWorker.active);
  if (!firstWorker.controller) {
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector("[data-phase]", { timeout: 20_000 });
  }
  await page.goto(`${WEB}/upload`, { waitUntil: "networkidle" });
  await page.waitForSelector("[data-phase]", { timeout: 20_000 });
  const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
  check("offline: service worker controls the page", controlled);

  const manifestHref = await page.evaluate(
    () => document.querySelector('link[rel="manifest"]')?.getAttribute("href") ?? "",
  );
  check("offline: document links the manifest", manifestHref.includes("manifest.webmanifest"));

  offlineMode = true;
  await context.setOffline(true);
  await page.setInputFiles('input[type="file"]', "fixtures/landscape.jpg");
  await page.fill("textarea", caption);
  await page.waitForFunction(
    () =>
      document.querySelector("[data-draft-state]")?.getAttribute("data-draft-state") === "saved",
    undefined,
    { timeout: 10_000 },
  );
  const draft = await readStore("drafts", "compose");
  check(
    "offline: draft autosaves to IndexedDB",
    draft?.caption === caption && draft?.fileSize > 0,
    `${draft?.fileSize ?? 0} bytes`,
  );

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector("textarea", { timeout: 20_000 });
  const restoredCaption = await page.inputValue("textarea");
  const restoredFile = await page.locator(".drop strong").innerText();
  const offlineBanner = await page.locator('[data-offline="true"]').count();
  check(
    "offline: shell and draft survive a reload",
    restoredCaption === caption && restoredFile.includes("landscape.jpg") && offlineBanner === 1,
    `caption restored, ${restoredFile}, banner=${offlineBanner}`,
  );

  await page.getByRole("button", { name: "Publish" }).click();
  await page.waitForSelector('[data-phase="queued"]', { timeout: 10_000 });
  const outbox = await readStore("outbox", "publish");
  check("offline: publish queues the draft", outbox?.caption === caption && outbox?.fileSize > 0);

  await context.setOffline(false);
  await page.waitForURL((url) => url.pathname.startsWith("/p/"), { timeout: 90_000 });
  offlineMode = false;
  postId = new URL(page.url()).pathname.split("/").filter(Boolean).pop() ?? null;
  check("offline: queued draft publishes on reconnect", Boolean(postId), postId ?? "no post id");

  if (postId) {
    const postResponse = await fetch(`${API}/v1/posts/${postId}`, { headers: auth });
    const post = postResponse.ok ? await postResponse.json() : null;
    check(
      "offline: published post carries the draft caption",
      post?.caption === caption,
      post?.caption ?? "missing",
    );
  }
  const remainingDraft = await readStore("drafts", "compose");
  const remainingOutbox = await readStore("outbox", "publish");
  check(
    "offline: draft and outbox clear after publish",
    remainingDraft === null && remainingOutbox === null,
  );
  check(
    "offline: no console errors",
    consoleErrors.length === 0,
    consoleErrors.slice(0, 2).join(" | "),
  );
} catch (error) {
  check("offline: run completed", false, error instanceof Error ? error.message : String(error));
} finally {
  await browser.close();
  if (postId) {
    await fetch(`${API}/v1/posts/${postId}`, { method: "DELETE", headers: auth }).catch(
      () => undefined,
    );
  }
}

console.log(
  `\n${failures === 0 ? "PASS" : "FAIL"}  ${failures === 0 ? "offline gate clean" : `${failures} check(s) failed`}`,
);
process.exit(failures === 0 ? 0 : 1);

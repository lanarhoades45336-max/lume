import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(root, "..", "..", "packages", "design-tokens", "dist", "icons");
const target = join(root, "public", "icons");
const icons = [
  "icon-192.png",
  "icon-512.png",
  "maskable-512.png",
  "apple-touch-icon.png",
  "favicon.svg",
];

await mkdir(target, { recursive: true });
for (const icon of icons) await copyFile(join(source, icon), join(target, icon));

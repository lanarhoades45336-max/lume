#!/usr/bin/env node
/** Rasterises the brand SVGs into the icon sizes the web app and stores need. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "dist", "icons");
const SIZES = [32, 48, 72, 96, 128, 144, 152, 180, 192, 256, 384, 512, 1024];

await mkdir(OUT, { recursive: true });
const monogram = await readFile(join(ROOT, "assets", "monogram.svg"));

for (const size of SIZES) {
  const png = await sharp(monogram).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
  await writeFile(join(OUT, `icon-${size}.png`), png);
  if (size === 180) await writeFile(join(OUT, "apple-touch-icon.png"), png);
  if (size === 512) await writeFile(join(OUT, "maskable-512.png"), png);
}

await writeFile(join(OUT, "favicon.svg"), await readFile(join(ROOT, "assets", "favicon.svg")));
await writeFile(join(OUT, "wordmark.svg"), await readFile(join(ROOT, "assets", "wordmark.svg")));
await writeFile(join(OUT, "monogram.svg"), monogram);
console.log(`✓ icons: ${SIZES.length} sizes + favicon + wordmark → dist/icons`);

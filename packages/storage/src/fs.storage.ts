import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { appendFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import type { MultipartPart, MultipartSession, StoragePort, StoredObject } from "./storage.port";

type Meta = { key: string; contentType: string; partCount: number };

/**
 * Filesystem driver used in development and tests. Multipart parts land in
 * .multipart/<uploadId>/ and are concatenated in order on completion, which is
 * the same observable protocol the S3 driver implements.
 */
export class FsStorage implements StoragePort {
  constructor(
    private readonly root: string,
    private readonly publicPrefix: string,
    private readonly publicOrigin: string,
  ) {}

  private pathFor(key: string): string {
    const safe = key.replace(/\.\./g, "").replace(/^\/+/, "");
    return join(resolve(this.root), safe);
  }

  private sessionDir(uploadId: string): string {
    return join(resolve(this.root), ".multipart", uploadId);
  }

  async beginMultipart(
    key: string,
    contentType: string,
    partCount: number,
    uploadId: string,
  ): Promise<MultipartSession> {
    const dir = this.sessionDir(uploadId);
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, "meta.json"),
      JSON.stringify({ key, contentType, partCount } satisfies Meta),
    );
    const partUrls = Array.from(
      { length: partCount },
      (_, i) => `${this.publicOrigin}/v1/media/uploads/${uploadId}/parts/${i + 1}`,
    );
    return { uploadId, partUrls };
  }

  async writePart(uploadId: string, partNumber: number, body: Buffer): Promise<MultipartPart> {
    const dir = this.sessionDir(uploadId);
    const meta = JSON.parse(await readFile(join(dir, "meta.json"), "utf8")) as Meta;
    if (partNumber < 1 || partNumber > meta.partCount) throw new RangeError("part out of range");
    const etag = createHash("sha1").update(body).digest("hex");
    await writeFile(join(dir, `${partNumber}.part`), body);
    await writeFile(join(dir, `${partNumber}.etag`), etag);
    return { partNumber, etag };
  }

  async listParts(_key: string, uploadId: string): Promise<MultipartPart[]> {
    const dir = this.sessionDir(uploadId);
    let entries: string[];
    try {
      entries = await readdir(dir);
    } catch {
      return [];
    }
    const parts = await Promise.all(
      entries
        .filter((entry) => entry.endsWith(".etag"))
        .map(async (entry) => ({
          partNumber: Number(entry.replace(".etag", "")),
          etag: await readFile(join(dir, entry), "utf8"),
        })),
    );
    return parts.sort((a, b) => a.partNumber - b.partNumber);
  }

  async completeMultipart(key: string, uploadId: string, parts: MultipartPart[]): Promise<void> {
    const dir = this.sessionDir(uploadId);
    const meta = JSON.parse(await readFile(join(dir, "meta.json"), "utf8")) as Meta;
    if (meta.key !== key) throw new Error("upload key mismatch");
    const ordered = [...parts].sort((a, b) => a.partNumber - b.partNumber);
    if (ordered.length !== meta.partCount)
      throw new Error(`expected ${meta.partCount} parts, got ${ordered.length}`);

    const target = this.pathFor(meta.key);
    await mkdir(dirname(target), { recursive: true });
    await rm(target, { force: true });
    await writeFile(target, Buffer.alloc(0));
    for (const part of ordered) {
      const stored = await readFile(join(dir, `${part.partNumber}.etag`), "utf8");
      if (stored !== part.etag) throw new Error(`etag mismatch on part ${part.partNumber}`);
      await pipeline(
        createReadStream(join(dir, `${part.partNumber}.part`)),
        createWriteStream(target, { flags: "a" }),
      );
    }
    await rm(dir, { recursive: true, force: true });
  }

  async abortMultipart(_key: string, uploadId: string): Promise<void> {
    await rm(this.sessionDir(uploadId), { recursive: true, force: true });
  }

  async putObject(key: string, body: Buffer, _contentType?: string): Promise<void> {
    const target = this.pathFor(key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, body);
  }

  async getObject(
    key: string,
    range?: { start: number; end: number },
  ): Promise<StoredObject | null> {
    const target = this.pathFor(key);
    try {
      const info = await stat(target);
      if (!info.isFile()) return null;
      if (range) {
        const end = Math.min(range.end, info.size - 1);
        return {
          stream: createReadStream(target, { start: range.start, end }),
          size: end - range.start + 1,
          total: info.size,
          contentType: contentTypeFor(key),
        };
      }
      return {
        stream: createReadStream(target),
        size: info.size,
        total: info.size,
        contentType: contentTypeFor(key),
      };
    } catch {
      return null;
    }
  }

  async stat(key: string): Promise<number | null> {
    try {
      const info = await stat(this.pathFor(key));
      return info.isFile() ? info.size : null;
    } catch {
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }

  publicUrl(key: string): string {
    return `${this.publicPrefix}/${key}`;
  }

  localPath(key: string): string | null {
    return this.pathFor(key);
  }

  async appendChunk(key: string, chunk: Buffer): Promise<void> {
    const target = this.pathFor(key);
    await mkdir(dirname(target), { recursive: true });
    await appendFile(target, chunk);
  }
}

export function contentTypeFor(key: string): string {
  if (key.endsWith(".m3u8")) return "application/vnd.apple.mpegurl";
  if (key.endsWith(".m4s") || key.endsWith(".mp4")) return "video/mp4";
  if (key.endsWith(".avif")) return "image/avif";
  if (key.endsWith(".webp")) return "image/webp";
  if (key.endsWith(".jpg") || key.endsWith(".jpeg")) return "image/jpeg";
  if (key.endsWith(".png")) return "image/png";
  if (key.endsWith(".vtt")) return "text/vtt";
  return "application/octet-stream";
}

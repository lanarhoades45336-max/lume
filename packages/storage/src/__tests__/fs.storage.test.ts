import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FsStorage } from "../fs.storage";

let root: string;
let storage: FsStorage;

async function readAll(stream: NodeJS.ReadableStream): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Buffer));
  return Buffer.concat(chunks).toString();
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lume-storage-"));
  storage = new FsStorage(root, "/storage", "http://localhost:12002");
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("FsStorage", () => {
  it("round-trips an object and reports its size", async () => {
    await storage.putObject("a/b.txt", Buffer.from("hello"), "text/plain");
    const object = await storage.getObject("a/b.txt");
    expect(object).not.toBeNull();
    expect(await readAll(object!.stream)).toBe("hello");
    expect(object!.total).toBe(5);
    expect(await storage.stat("a/b.txt")).toBe(5);
    expect(await storage.stat("a/missing.txt")).toBeNull();
  });

  it("serves byte ranges", async () => {
    await storage.putObject("a/range.txt", Buffer.from("0123456789"));
    const object = await storage.getObject("a/range.txt", { start: 2, end: 5 });
    expect(await readAll(object!.stream)).toBe("2345");
    expect(object!.size).toBe(4);
  });

  it("assembles multipart parts in order", async () => {
    const session = await storage.beginMultipart("media/2/source.mp4", "video/mp4", 2, "upload-1");
    expect(session.partUrls).toHaveLength(2);
    const first = await storage.writePart(session.uploadId, 1, Buffer.from("hello "));
    const second = await storage.writePart(session.uploadId, 2, Buffer.from("world"));
    expect(await storage.listParts("media/2/source.mp4", session.uploadId)).toHaveLength(2);
    await storage.completeMultipart("media/2/source.mp4", session.uploadId, [first, second]);
    const object = await storage.getObject("media/2/source.mp4");
    expect(await readAll(object!.stream)).toBe("hello world");
  });

  it("rejects a part number outside the plan", async () => {
    const session = await storage.beginMultipart("media/3/source.mp4", "video/mp4", 1, "upload-2");
    await expect(storage.writePart(session.uploadId, 2, Buffer.from("x"))).rejects.toThrow(
      /out of range/,
    );
  });

  it("builds a public URL and a local path", () => {
    expect(storage.publicUrl("media/4/poster.jpg")).toBe("/storage/media/4/poster.jpg");
    expect(storage.localPath("media/4/poster.jpg")).toBe(join(root, "media/4/poster.jpg"));
  });

  it("removes objects", async () => {
    await storage.putObject("media/5/a.txt", Buffer.from("a"));
    await storage.remove("media/5/a.txt");
    expect(await storage.stat("media/5/a.txt")).toBeNull();
  });
});

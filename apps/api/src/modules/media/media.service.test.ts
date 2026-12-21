import type { StoragePort } from "@lume/storage";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MetricsService } from "../../infra/metrics.service";
import type { PrismaService } from "../../infra/prisma.service";
import type { QueueService } from "../../infra/queue.service";
import type { PostsService } from "../posts/posts.service";
import { MediaService } from "./media.service";

const MEDIA_ID = "22222222-2222-4222-8222-222222222222";
const UPLOAD_ID = "33333333-3333-4333-8333-333333333333";

function mediaRow(overrides: Record<string, unknown> = {}) {
  return {
    id: MEDIA_ID,
    kind: "image",
    status: "uploading",
    width: 1200,
    height: 1500,
    durationMs: null,
    posterKey: null,
    thumbhash: null,
    dominantColor: null,
    hlsMasterKey: null,
    composeAspect: null,
    composeOffsetX: 0,
    composeOffsetY: 0,
    composeLut: null,
    composeAdjustments: null,
    composeText: null,
    composeMusic: null,
    variants: [],
    ...overrides,
  };
}

function createFakes() {
  const state = {
    media: mediaRow() as ReturnType<typeof mediaRow>,
    upload: {
      id: UPLOAD_ID,
      ownerId: "u1",
      kind: "image",
      bytes: 1024n,
      partSize: 5 * 1024 * 1024,
      partCount: 1,
      status: "uploading",
      mediaId: MEDIA_ID,
    },
    parts: [] as Array<{ partNumber: number; etag: string }>,
  };

  const prisma = {
    mediaAsset: {
      create: vi.fn(async () => ({ id: MEDIA_ID })),
      findUniqueOrThrow: vi.fn(async () => state.media),
      findUnique: vi.fn(async () => state.media),
      update: vi.fn(async ({ data }: { data: Partial<typeof state.media> }) => {
        state.media = { ...state.media, ...data };
        return state.media;
      }),
    },
    upload: {
      create: vi.fn(async () => ({ id: UPLOAD_ID })),
      findUnique: vi.fn(async () => state.upload),
      update: vi.fn(async ({ data }: { data: Partial<typeof state.upload> }) => {
        state.upload = { ...state.upload, ...data };
        return state.upload;
      }),
    },
    postMedia: { findMany: vi.fn(async () => [{ postId: "p1" }]) },
    $transaction: vi.fn(async (operations: Array<Promise<unknown>>) => Promise.all(operations)),
  };

  const storage = {
    beginMultipart: vi.fn(async () => ({ partUrls: ["http://storage/part/1"] })),
    writePart: vi.fn(async (_uploadId: string, partNumber: number) => ({
      partNumber,
      etag: `etag-${partNumber}`,
    })),
    listParts: vi.fn(async () => state.parts),
    completeMultipart: vi.fn(async () => undefined),
    abortMultipart: vi.fn(async () => undefined),
  };

  const queue = { enqueueMedia: vi.fn(async () => undefined) } as unknown as QueueService;
  const metrics = {
    uploads: { labels: vi.fn(() => ({ inc: vi.fn() })) },
  } as unknown as MetricsService;
  const posts = { markReadyIfMediaDone: vi.fn(async () => undefined) } as unknown as PostsService;

  return {
    prisma: prisma as unknown as PrismaService,
    storage: storage as unknown as StoragePort,
    queue,
    metrics,
    posts,
    state,
  };
}

describe("MediaService", () => {
  let fake: ReturnType<typeof createFakes>;
  let service: MediaService;

  beforeEach(() => {
    fake = createFakes();
    service = new MediaService(fake.prisma, fake.queue, fake.metrics, fake.posts, fake.storage);
  });

  it("starts an upload session", async () => {
    const session = await service.init("u1", {
      kind: "image",
      mime: "image/jpeg",
      bytes: 1024,
      width: 1200,
      height: 1500,
      compose: { aspect: "4:5", offsetX: 0, offsetY: 0, lut: "neutral" },
    });
    expect(session).toMatchObject({ uploadId: UPLOAD_ID, mediaId: MEDIA_ID, partCount: 1 });
    expect(fake.storage.beginMultipart).toHaveBeenCalled();
    expect(fake.metrics.uploads.labels).toHaveBeenCalledWith("image", "started");
  });

  it("rejects unsupported media before creating rows", async () => {
    await expect(
      service.init("u1", { kind: "image", mime: "image/gif", bytes: 10 }),
    ).rejects.toMatchObject({ code: "validation_error" });
    expect(fake.prisma.mediaAsset.create).not.toHaveBeenCalled();
  });

  it("reports upload status", async () => {
    fake.state.parts = [{ partNumber: 1, etag: "e1" }];
    await expect(service.uploadStatus("u1", UPLOAD_ID)).resolves.toMatchObject({
      status: "uploading",
      uploaded: [1],
      mediaId: MEDIA_ID,
    });
  });

  it("accepts a repeated part write and rejects bad ranges", async () => {
    const first = await service.putPart("u1", UPLOAD_ID, 1, Buffer.alloc(4));
    const second = await service.putPart("u1", UPLOAD_ID, 1, Buffer.alloc(4));
    expect(first).toEqual(second);
    expect(fake.storage.writePart).toHaveBeenCalledTimes(2);

    await expect(service.putPart("u1", UPLOAD_ID, 2, Buffer.alloc(1))).rejects.toMatchObject({
      code: "validation_error",
    });
    await expect(
      service.putPart("u1", UPLOAD_ID, 1, Buffer.alloc(6 * 1024 * 1024)),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("rejects part writes after the upload closes", async () => {
    fake.state.upload.status = "uploaded";
    await expect(service.putPart("u1", UPLOAD_ID, 1, Buffer.alloc(1))).rejects.toMatchObject({
      code: "upload_closed",
    });
  });

  it("completes an upload after every part exists", async () => {
    fake.state.parts = [{ partNumber: 1, etag: "e1" }];
    const result = await service.complete("u1", UPLOAD_ID);
    expect(result.id).toBe(MEDIA_ID);
    expect(fake.storage.completeMultipart).toHaveBeenCalled();
    expect(fake.queue.enqueueMedia).toHaveBeenCalledWith({ kind: "process", mediaId: MEDIA_ID });
  });

  it("rejects completion with missing parts", async () => {
    fake.state.upload.partCount = 2;
    fake.state.parts = [{ partNumber: 1, etag: "e1" }];
    await expect(service.complete("u1", UPLOAD_ID)).rejects.toMatchObject({
      code: "validation_error",
      details: { missing: [2] },
    });
  });

  it("returns the existing media when completing twice", async () => {
    fake.state.upload.status = "ready";
    fake.state.media.status = "ready";
    await expect(service.complete("u1", UPLOAD_ID)).resolves.toMatchObject({ id: MEDIA_ID });
    expect(fake.storage.completeMultipart).not.toHaveBeenCalled();
  });

  it("aborts an upload", async () => {
    await service.abort("u1", UPLOAD_ID);
    expect(fake.storage.abortMultipart).toHaveBeenCalled();
    expect(fake.state.media.status).toBe("failed");
  });

  it("gets media, poster and master URLs", async () => {
    await expect(service.get(MEDIA_ID)).resolves.toMatchObject({ id: MEDIA_ID });
    fake.state.media.posterKey = "poster.jpg";
    fake.state.media.hlsMasterKey = "master.m3u8";
    await expect(service.posterUrl(MEDIA_ID)).resolves.toContain("poster.jpg");
    await expect(service.masterUrl(MEDIA_ID)).resolves.toContain("master.m3u8");

    fake.state.media.posterKey = null;
    fake.state.media.hlsMasterKey = null;
    await expect(service.posterUrl(MEDIA_ID)).rejects.toMatchObject({ code: "not_found" });
    await expect(service.masterUrl(MEDIA_ID)).rejects.toMatchObject({ code: "not_found" });
  });

  it("rejects unknown media and foreign uploads", async () => {
    fake.state.media = null as unknown as ReturnType<typeof mediaRow>;
    await expect(service.get(MEDIA_ID)).rejects.toMatchObject({ code: "not_found" });
    fake.state.media = mediaRow();
    fake.state.upload.ownerId = "other";
    await expect(service.uploadStatus("u1", UPLOAD_ID)).rejects.toMatchObject({
      code: "forbidden",
    });
    fake.state.upload.ownerId = "u1";
    fake.state.upload = null as unknown as typeof fake.state.upload;
    await expect(service.uploadStatus("u1", UPLOAD_ID)).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("marks media ready and advances waiting posts", async () => {
    await service.markReady(MEDIA_ID);
    expect(fake.state.media.status).toBe("ready");
    expect(fake.posts.markReadyIfMediaDone).toHaveBeenCalledWith("p1");
  });

  it("maps variants and compose metadata", () => {
    const dto = service.toDto(
      mediaRow({
        status: "ready",
        posterKey: "p.jpg",
        hlsMasterKey: "m.m3u8",
        composeAspect: "9:16",
        variants: [
          { name: "720p", width: 720, height: 1280, bitrateKbps: 1200, playlistKey: "720.m3u8" },
        ],
      }) as never,
    );
    expect(dto).toMatchObject({
      posterUrl: `/v1/media/${MEDIA_ID}/poster`,
      hlsUrl: "/storage/m.m3u8",
      compose: { aspect: "9:16" },
      variants: [{ playlistUrl: "/storage/720.m3u8" }],
    });
  });
});

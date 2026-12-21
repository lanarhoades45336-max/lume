import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../../infra/prisma.service";
import type { QueueService } from "../../infra/queue.service";
import { PostsService } from "./posts.service";

const AUTHOR = { id: "u1", handle: "ada", displayName: "Ada", avatarMediaId: null };

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: "p1",
    state: "ready",
    caption: "hello #light",
    createdAt: new Date("2026-12-21T10:00:00Z"),
    likeCount: 2,
    commentCount: 1,
    author: AUTHOR,
    media: [],
    hashtags: [],
    likes: [],
    ...overrides,
  };
}

function createPrisma() {
  const state = {
    assets: [] as Array<{ id: string; kind: string; status: string }>,
    existing: null as ReturnType<typeof row> | null,
    row: row() as ReturnType<typeof row>,
    rows: [] as Array<ReturnType<typeof row>>,
    uniqueError: null as Error | null,
    created: [] as Array<Record<string, unknown>>,
  };

  const tx = {
    post: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if (state.uniqueError) throw state.uniqueError;
        state.created.push(data);
        return { id: "p1" };
      }),
    },
    hashtag: {
      upsert: vi.fn(async ({ where }: { where: { tag: string } }) => ({ id: `h-${where.tag}` })),
    },
    postHashtag: { create: vi.fn(async () => undefined) },
  };

  const prisma = {
    mediaAsset: {
      findMany: vi.fn(async () => state.assets),
    },
    post: {
      findFirst: vi.fn(async () => state.existing),
      findUnique: vi.fn(async () => state.row),
      findUniqueOrThrow: vi.fn(async () => state.row),
      findMany: vi.fn(async () => state.rows),
      update: vi.fn(async () => undefined),
    },
    $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)),
  };

  return { prisma: prisma as unknown as PrismaService, state, tx };
}

describe("PostsService", () => {
  let service: PostsService;
  let fake: ReturnType<typeof createPrisma>;
  let queue: QueueService;

  beforeEach(() => {
    fake = createPrisma();
    queue = { enqueueNotify: vi.fn(async () => undefined) } as unknown as QueueService;
    service = new PostsService(fake.prisma, queue);
  });

  it("creates a ready image post and records hashtags", async () => {
    fake.state.assets = [{ id: "m1", kind: "image", status: "ready" }];
    const result = await service.create("u1", { caption: " hello #light ", mediaIds: ["m1"] });
    expect(result.id).toBe("p1");
    expect(fake.state.created[0]).toMatchObject({ caption: "hello #light", state: "ready" });
    expect(fake.tx.hashtag.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tag: "light" } }),
    );
  });

  it("creates a processing video post and honours idempotency", async () => {
    fake.state.assets = [{ id: "m1", kind: "video", status: "processing" }];
    await service.create("u1", { caption: "", mediaIds: ["m1"] }, "key-1");
    expect(fake.state.created[0]).toMatchObject({ idempotencyKey: "key-1", state: "processing" });

    fake.state.existing = row({ id: "existing" });
    const result = await service.create("u1", { caption: "", mediaIds: ["m1"] }, "key-1");
    expect(result.id).toBe("existing");
  });

  it("returns the existing post when the unique constraint races", async () => {
    fake.state.assets = [{ id: "m1", kind: "image", status: "ready" }];
    fake.state.uniqueError = Object.assign(new Error("unique"), { code: "P2002" });
    fake.state.existing = row({ id: "raced" });
    const result = await service.create("u1", { caption: "", mediaIds: ["m1"] }, "race");
    expect(result.id).toBe("raced");
  });

  it("rejects a too-long idempotency key", async () => {
    await expect(
      service.create("u1", { caption: "", mediaIds: ["m1"] }, "x".repeat(201)),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("rejects missing, pending and failed media", async () => {
    fake.state.assets = [];
    await expect(service.create("u1", { caption: "", mediaIds: ["m1"] })).rejects.toMatchObject({
      code: "not_found",
    });

    fake.state.assets = [{ id: "m1", kind: "video", status: "uploaded" }];
    await expect(service.create("u1", { caption: "", mediaIds: ["m1"] })).rejects.toMatchObject({
      code: "media_not_uploaded",
    });

    fake.state.assets = [{ id: "m1", kind: "video", status: "failed" }];
    await expect(service.create("u1", { caption: "", mediaIds: ["m1"] })).rejects.toMatchObject({
      code: "media_failed",
    });
  });

  it("gets a post and maps the DTO", async () => {
    fake.state.existing = row({
      author: { ...AUTHOR, avatarMediaId: "a1" },
      likes: [{ userId: "u1" }],
      hashtags: [{ hashtag: { tag: "light" } }],
      media: [
        {
          media: {
            id: "m1",
            kind: "video",
            status: "ready",
            width: 1280,
            height: 720,
            durationMs: 6000,
            posterKey: "poster.jpg",
            hlsMasterKey: "master.m3u8",
            thumbhash: "hash",
            dominantColor: "#000",
            variants: [
              {
                name: "720p",
                width: 1280,
                height: 720,
                bitrateKbps: 2000,
                playlistKey: "720.m3u8",
              },
            ],
            composeAspect: "4:5",
          },
        },
      ],
    });
    fake.state.row = fake.state.existing;
    const result = await service.get("11111111-1111-4111-8111-111111111111", "u1");
    expect(result).toMatchObject({
      id: "p1",
      likedByMe: true,
      hashtags: ["light"],
      media: [{ id: "m1", hlsUrl: "/storage/master.m3u8", compose: { aspect: "4:5" } }],
    });
  });

  it("rejects missing or malformed posts", async () => {
    fake.state.row = null as unknown as ReturnType<typeof row>;
    await expect(service.get("11111111-1111-4111-8111-111111111111", null)).rejects.toMatchObject({
      code: "not_found",
    });
    await expect(service.get("not-a-uuid", null)).rejects.toMatchObject({ code: "not_found" });
  });

  it("removes only the author's post", async () => {
    fake.state.row = row({ authorId: "other" }) as unknown as ReturnType<typeof row>;
    await expect(
      service.remove("u1", "11111111-1111-4111-8111-111111111111"),
    ).rejects.toMatchObject({ code: "forbidden" });

    fake.state.row = row({ authorId: "u1" }) as unknown as ReturnType<typeof row>;
    await service.remove("u1", "11111111-1111-4111-8111-111111111111");
    expect(fake.prisma.post.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { state: "deleted" } }),
    );

    fake.state.row = null as unknown as ReturnType<typeof row>;
    await expect(
      service.remove("u1", "11111111-1111-4111-8111-111111111111"),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("paginates the feed and returns a cursor", async () => {
    fake.state.rows = [row({ id: "p2" }), row({ id: "p1" })];
    const page = await service.feed({ limit: 1 }, null);
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBeTruthy();

    fake.state.rows = [row()];
    const last = await service.feed({ limit: 20, cursor: page.nextCursor ?? undefined }, null);
    expect(last.nextCursor).toBeNull();
  });

  it("marks processing posts ready only when every asset is ready", async () => {
    fake.state.row = row({
      state: "processing",
      media: [{ media: { status: "ready" } }, { media: { status: "ready" } }],
    }) as unknown as ReturnType<typeof row>;
    await service.markReadyIfMediaDone("p1");
    expect(fake.prisma.post.update).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: { state: "ready" },
    });
    expect(queue.enqueueNotify).toHaveBeenCalled();

    fake.state.row = row({
      state: "processing",
      media: [{ media: { status: "processing" } }],
    }) as unknown as ReturnType<typeof row>;
    vi.mocked(queue.enqueueNotify).mockClear();
    await service.markReadyIfMediaDone("p1");
    expect(queue.enqueueNotify).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../../infra/prisma.service";
import type { RedisService } from "../../infra/redis.service";
import { SocialService } from "./social.service";

const POST_ID = "44444444-4444-4444-8444-444444444444";
const USER_ID = "55555555-5555-4555-8555-555555555555";

function createFakes() {
  const state = {
    post: { id: POST_ID, authorId: USER_ID, likeCount: 1, commentCount: 1 } as {
      id: string;
      authorId: string;
      likeCount: number;
      commentCount: number;
    } | null,
    likes: [] as Array<{ userId: string; postId: string }>,
    comments: [] as Array<{
      id: string;
      postId: string;
      authorId: string;
      body: string;
      parentId?: string | null;
      createdAt: Date;
      author: { id: string; handle: string; displayName: string; avatarMediaId: string | null };
    }>,
    users: new Map([
      [
        "ada",
        {
          id: USER_ID,
          handle: "ada",
          displayName: "Ada",
          bio: "light",
          avatarMediaId: null,
          coverMediaId: null,
          _count: { posts: 2, followers: 1, following: 1 },
          followers: [],
        },
      ],
      [
        "luz",
        {
          id: "66666666-6666-4666-8666-666666666666",
          handle: "luz",
          displayName: "Luz",
          bio: null,
          avatarMediaId: "a1",
          coverMediaId: null,
          _count: { posts: 0, followers: 0, following: 0 },
          followers: [],
        },
      ],
    ]),
    follows: [] as Array<{ followerId: string; followingId: string }>,
    notifications: [] as Array<{
      id: string;
      userId: string;
      actorId: string;
      kind: string;
      postId: string | null;
      readAt: Date | null;
      createdAt: Date;
      actor: { id: string; handle: string; displayName: string; avatarMediaId: string | null };
    }>,
    reports: [] as Array<{ id: string; severity: string }>,
  };

  const prisma: Record<string, unknown> = {
    post: {
      findFirst: vi.fn(async () => (state.post ? { authorId: state.post.authorId } : null)),
      findUniqueOrThrow: vi.fn(async () => ({ likeCount: state.post?.likeCount ?? 0 })),
      update: vi.fn(
        async ({
          data,
        }: {
          data: {
            likeCount?: { increment?: number; decrement?: number };
            commentCount?: { increment?: number; decrement?: number };
          };
        }) => {
          if (!state.post) throw new Error("missing post");
          if (data.likeCount?.increment) state.post.likeCount += data.likeCount.increment;
          if (data.likeCount?.decrement) state.post.likeCount -= data.likeCount.decrement;
          if (data.commentCount?.increment) state.post.commentCount += data.commentCount.increment;
          if (data.commentCount?.decrement) state.post.commentCount -= data.commentCount.decrement;
          return { likeCount: state.post.likeCount };
        },
      ),
    },
    like: {
      findUnique: vi.fn(
        async ({ where }: { where: { userId_postId: { userId: string; postId: string } } }) =>
          state.likes.find(
            (like) =>
              like.userId === where.userId_postId.userId &&
              like.postId === where.userId_postId.postId,
          ) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: { userId: string; postId: string } }) => {
        state.likes.push(data);
        return data;
      }),
      delete: vi.fn(
        async ({ where }: { where: { userId_postId: { userId: string; postId: string } } }) => {
          state.likes = state.likes.filter(
            (like) =>
              like.userId !== where.userId_postId.userId ||
              like.postId !== where.userId_postId.postId,
          );
        },
      ),
    },
    comment: {
      findMany: vi.fn(async () => state.comments),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const comment = state.comments.find((row) => row.id === where.id);
        return comment ? { ...comment, post: { authorId: state.post?.authorId ?? USER_ID } } : null;
      }),
      create: vi.fn(
        async ({ data }: { data: { postId: string; authorId: string; body: string } }) => {
          const row = {
            id: `c-${state.comments.length + 1}`,
            ...data,
            createdAt: new Date("2026-12-21T12:00:00Z"),
            author: { id: data.authorId, handle: "ada", displayName: "Ada", avatarMediaId: null },
          };
          state.comments.push(row);
          return row;
        },
      ),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        state.comments = state.comments.filter((row) => row.id !== where.id);
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: { where: { handle?: string; id?: string } }) => {
        if (where.handle) return state.users.get(where.handle) ?? null;
        for (const user of state.users.values()) if (user.id === where.id) return user;
        return null;
      }),
    },
    follow: {
      upsert: vi.fn(async ({ create }: { create: { followerId: string; followingId: string } }) => {
        state.follows.push(create);
        return create;
      }),
      deleteMany: vi.fn(
        async ({ where }: { where: { followerId: string; followingId: string } }) => {
          state.follows = state.follows.filter(
            (row) => row.followerId !== where.followerId || row.followingId !== where.followingId,
          );
          return { count: 1 };
        },
      ),
    },
    notification: {
      create: vi.fn(
        async ({
          data,
        }: {
          data: Omit<(typeof state.notifications)[number], "id" | "createdAt" | "readAt" | "actor">;
        }) => {
          const row = {
            ...data,
            id: `n-${state.notifications.length + 1}`,
            readAt: null,
            createdAt: new Date("2026-12-21T12:00:00Z"),
            actor: { id: data.actorId, handle: "ada", displayName: "Ada", avatarMediaId: null },
          };
          state.notifications.push(row);
          return row;
        },
      ),
      findMany: vi.fn(async () => state.notifications),
      updateMany: vi.fn(async ({ where }: { where: { userId: string; readAt: null } }) => {
        let count = 0;
        for (const row of state.notifications) {
          if (row.userId === where.userId && row.readAt === null) {
            row.readAt = new Date();
            count += 1;
          }
        }
        return { count };
      }),
    },
    report: {
      create: vi.fn(async ({ data }: { data: { severity: string } }) => {
        const row = { id: `r-${state.reports.length + 1}`, severity: data.severity };
        state.reports.push(row);
        return row;
      }),
    },
  };

  prisma.$transaction = vi.fn(async (arg: unknown) => {
    if (typeof arg === "function") return (arg as (tx: typeof prisma) => Promise<unknown>)(prisma);
    return Promise.all(arg as Array<Promise<unknown>>);
  });

  const redis = { publish: vi.fn(async () => undefined) } as unknown as RedisService;
  return { prisma: prisma as unknown as PrismaService, redis, state };
}

describe("SocialService", () => {
  let fake: ReturnType<typeof createFakes>;
  let service: SocialService;

  beforeEach(() => {
    fake = createFakes();
    service = new SocialService(fake.prisma, fake.redis);
  });

  it("likes once and returns the current count", async () => {
    if (fake.state.post) fake.state.post.authorId = "other";
    await expect(service.like(USER_ID, POST_ID)).resolves.toEqual({ likeCount: 2, liked: true });
    await expect(service.like(USER_ID, POST_ID)).resolves.toEqual({ likeCount: 2, liked: true });
    expect(fake.state.likes).toHaveLength(1);
    expect(fake.redis.publish).toHaveBeenCalledTimes(1);
  });

  it("does not notify on a self-like and rejects a missing post", async () => {
    fake.state.post = null;
    await expect(service.like(USER_ID, POST_ID)).rejects.toMatchObject({ code: "not_found" });
    fake.state.post = { id: POST_ID, authorId: USER_ID, likeCount: 0, commentCount: 0 };
    fake.state.notifications = [];
    await service.like(USER_ID, POST_ID);
    expect(fake.redis.publish).not.toHaveBeenCalled();
  });

  it("unlikes once and is idempotent", async () => {
    fake.state.likes = [{ userId: USER_ID, postId: POST_ID }];
    fake.state.post = { id: POST_ID, authorId: USER_ID, likeCount: 1, commentCount: 0 };
    await expect(service.unlike(USER_ID, POST_ID)).resolves.toEqual({ likeCount: 0, liked: false });
    await expect(service.unlike(USER_ID, POST_ID)).resolves.toEqual({ likeCount: 0, liked: false });
  });

  it("lists comments with a cursor", async () => {
    fake.state.comments = [
      {
        id: "c1",
        postId: POST_ID,
        authorId: USER_ID,
        body: "first",
        createdAt: new Date(),
        author: { id: USER_ID, handle: "ada", displayName: "Ada", avatarMediaId: null },
      },
    ];
    const page = await service.comments(POST_ID);
    expect(page.items).toHaveLength(1);
    expect(page.nextCursor).toBeNull();
    await service.comments(POST_ID, "invalid-cursor");
  });

  it("adds and deletes comments", async () => {
    const comment = await service.addComment(USER_ID, POST_ID, { body: "hello" });
    expect(comment.body).toBe("hello");
    expect(fake.state.post?.commentCount).toBe(2);
    await service.deleteComment(USER_ID, comment.id);
    expect(fake.state.comments).toHaveLength(0);

    fake.state.comments = [
      {
        id: "c1",
        postId: POST_ID,
        authorId: "other",
        body: "x",
        createdAt: new Date(),
        author: { id: "other", handle: "other", displayName: "Other", avatarMediaId: null },
      },
    ];
    if (fake.state.post) fake.state.post.authorId = "other";
    await expect(service.deleteComment(USER_ID, "c1")).rejects.toMatchObject({ code: "forbidden" });
    await expect(service.deleteComment(USER_ID, "missing")).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("rejects comments on missing posts", async () => {
    fake.state.post = null;
    await expect(service.addComment(USER_ID, POST_ID, { body: "x" })).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("follows and unfollows another user", async () => {
    const profile = await service.follow(USER_ID, "luz");
    expect(profile.followedByMe).toBe(false);
    expect(fake.state.follows).toHaveLength(1);
    await service.unfollow(USER_ID, "luz");
    expect(fake.state.follows).toHaveLength(0);
    await expect(service.unfollow(USER_ID, "missing")).rejects.toMatchObject({ code: "not_found" });
  });

  it("refuses to follow yourself", async () => {
    await expect(service.follow(USER_ID, "ada")).rejects.toMatchObject({
      code: "validation_error",
    });
  });

  it("loads profiles for viewers and strangers", async () => {
    await expect(service.profileByHandle("ada", USER_ID)).resolves.toMatchObject({
      handle: "ada",
      postCount: 2,
    });
    await expect(service.profileByHandle("ada", null)).resolves.toMatchObject({ handle: "ada" });
    await expect(service.profileByHandle("missing", null)).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("lists and reads notifications", async () => {
    fake.state.notifications = [
      {
        id: "n1",
        userId: USER_ID,
        actorId: "other",
        kind: "like",
        postId: POST_ID,
        readAt: null,
        createdAt: new Date(),
        actor: { id: "other", handle: "other", displayName: "Other", avatarMediaId: null },
      },
    ];
    const page = await service.notifications(USER_ID);
    expect(page.items[0]?.kind).toBe("like");
    await expect(service.markNotificationsRead(USER_ID)).resolves.toEqual({ updated: 1 });
    await service.notifications(USER_ID, "invalid");
  });

  it("classifies reports and flags human review", async () => {
    const result = await service.report(USER_ID, {
      targetType: "post",
      targetId: POST_ID,
      reason: "harassment",
      detail: "threat",
    });
    expect(result.queued).toBe(true);
    expect(result.severity).toBeTruthy();
  });
});

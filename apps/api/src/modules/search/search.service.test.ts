import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../../infra/prisma.service";
import type { PostsService } from "../posts/posts.service";
import { SearchService } from "./search.service";

describe("SearchService", () => {
  let service: SearchService;
  let prisma: {
    post: { findMany: ReturnType<typeof vi.fn> };
    user: { findMany: ReturnType<typeof vi.fn> };
  };
  let posts: PostsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      post: { findMany: vi.fn(async () => [{ id: "p1" }]) },
      user: {
        findMany: vi.fn(async () => [
          { id: "u1", handle: "ada", displayName: "Ada", avatarMediaId: "a1" },
        ]),
      },
    };
    posts = { toDto: vi.fn(() => ({ id: "p1" })) } as unknown as PostsService;
    service = new SearchService(prisma as unknown as PrismaService, posts);
  });

  it("searches posts and users together", async () => {
    const result = await service.search({ q: " #Light ", type: "all", limit: 5 }, "u1");
    expect(result.posts).toEqual([{ id: "p1" }]);
    expect(result.users[0]).toMatchObject({ avatarUrl: "/v1/media/a1/poster" });
  });

  it("limits the search to one type", async () => {
    const users = await service.search({ q: "@ada", type: "users", limit: 5 }, null);
    expect(users.posts).toEqual([]);
    expect(prisma.post.findMany).not.toHaveBeenCalled();

    vi.clearAllMocks();
    const onlyPosts = await service.search({ q: "light", type: "posts", limit: 5 }, null);
    expect(onlyPosts.users).toEqual([]);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});

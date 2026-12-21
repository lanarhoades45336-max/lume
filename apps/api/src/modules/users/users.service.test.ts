import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../../infra/prisma.service";
import type { SocialService } from "../social/social.service";
import { UsersService } from "./users.service";

describe("UsersService", () => {
  const profile = {
    id: "u1",
    handle: "ada",
    displayName: "Ada",
    bio: null,
    avatarUrl: null,
    coverUrl: null,
    postCount: 1,
    followerCount: 0,
    followingCount: 0,
    followedByMe: false,
  };
  let service: UsersService;
  let prisma: {
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    mediaAsset: { count: ReturnType<typeof vi.fn> };
  };
  let social: SocialService;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: vi.fn(async () => ({ handle: "ada" })),
        update: vi.fn(async () => ({ handle: "ada" })),
      },
      mediaAsset: { count: vi.fn(async () => 1) },
    };
    social = { profileByHandle: vi.fn(async () => profile) } as unknown as SocialService;
    service = new UsersService(prisma as unknown as PrismaService, social);
  });

  it("returns the current profile", async () => {
    await expect(service.me("u1")).resolves.toMatchObject({ handle: "ada" });
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.me("u1")).rejects.toMatchObject({ code: "not_found" });
  });

  it("updates a profile and validates owned media", async () => {
    await expect(
      service.update("u1", { displayName: "Ada", avatarMediaId: "m1" }),
    ).resolves.toMatchObject({ handle: "ada" });
    expect(prisma.mediaAsset.count).toHaveBeenCalledWith({
      where: { id: { in: ["m1"] }, ownerId: "u1" },
    });

    prisma.mediaAsset.count.mockResolvedValueOnce(0);
    await expect(service.update("u1", { avatarMediaId: "m1" })).rejects.toMatchObject({
      code: "validation_error",
    });
  });

  it("returns a user summary", async () => {
    prisma.user.findUnique.mockResolvedValueOnce({
      id: "u1",
      handle: "ada",
      displayName: "Ada",
      avatarMediaId: "a1",
    });
    await expect(service.summary("u1")).resolves.toMatchObject({
      avatarUrl: "/v1/media/a1/poster",
    });
    prisma.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.summary("u1")).rejects.toMatchObject({ code: "not_found" });
  });
});

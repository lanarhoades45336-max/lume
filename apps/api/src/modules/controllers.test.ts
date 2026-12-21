import { describe, expect, it, vi } from "vitest";
import { AuthController } from "./auth/auth.controller";
import { HealthController } from "./health/health.controller";
import { MediaController } from "./media/media.controller";
import { PostsController } from "./posts/posts.controller";
import { SearchController } from "./search/search.controller";
import { SocialController } from "./social/social.controller";
import { UsersController } from "./users/users.controller";

const request = { ip: "127.0.0.1", headers: { "user-agent": "vitest" } } as never;
const user = { sub: "u1", handle: "ada" };

describe("controllers", () => {
  it("maps auth routes to the service", async () => {
    const auth = {
      register: vi.fn(async () => ({ accessToken: "a" })),
      login: vi.fn(async () => ({ accessToken: "a" })),
      refresh: vi.fn(async () => ({ accessToken: "a" })),
      logout: vi.fn(async () => undefined),
      handleAvailability: vi.fn(async () => ({ handle: "ada", available: true })),
    };
    const controller = new AuthController(auth as never);
    await controller.handle("ada");
    await controller.register(
      {
        email: "ada@lume.app",
        password: "lume2026light",
        handle: "ada",
        displayName: "Ada",
      },
      request,
    );
    await controller.login({ email: "ada@lume.app", password: "lume2026light" }, request);
    await controller.refresh({ refreshToken: "x".repeat(32) }, request);
    await controller.logout({ refreshToken: "x".repeat(32) });
    expect(auth.register).toHaveBeenCalled();
    expect(auth.handleAvailability).toHaveBeenCalledWith("ada");
    expect(auth.logout).toHaveBeenCalled();
  });

  it("maps post routes, including idempotency headers", async () => {
    const posts = {
      feed: vi.fn(async () => ({ items: [], nextCursor: null })),
      create: vi.fn(async () => ({ id: "p1" })),
      get: vi.fn(async () => ({ id: "p1" })),
      remove: vi.fn(async () => undefined),
    };
    const controller = new PostsController(posts as never);
    await controller.feed({ limit: 10 }, user as never);
    await controller.feed({ limit: 10 }, null);
    await controller.create(
      { caption: "hi", mediaIds: ["11111111-1111-4111-8111-111111111111"] },
      user as never,
      "idem-1",
    );
    await controller.get("11111111-1111-4111-8111-111111111111", user as never);
    await controller.remove("11111111-1111-4111-8111-111111111111", user as never);
    expect(posts.create).toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({ caption: "hi" }),
      "idem-1",
    );
  });

  it("maps media routes", async () => {
    const media = {
      init: vi.fn(async () => ({ uploadId: "u1" })),
      uploadStatus: vi.fn(async () => ({ status: "uploading" })),
      putPart: vi.fn(async () => ({ partNumber: 1 })),
      complete: vi.fn(async () => ({ id: "m1" })),
      abort: vi.fn(async () => undefined),
      get: vi.fn(async () => ({ id: "m1" })),
      posterUrl: vi.fn(async () => "/poster"),
      masterUrl: vi.fn(async () => "/master"),
    };
    const controller = new MediaController(media as never);
    await controller.init(
      {
        kind: "image",
        mime: "image/jpeg",
        bytes: 10,
      },
      user as never,
    );
    await controller.status("u1", user as never);
    await controller.putPart("u1", 1, Buffer.alloc(1), user as never);
    expect(() => controller.putPart("u1", 1, "text" as never, user as never)).toThrow();
    await controller.complete("u1", { parts: [{ partNumber: 1, etag: "e" }] }, user as never);
    await controller.abort("u1", user as never);
    await controller.get("m1");
    const reply = { redirect: vi.fn(async () => undefined) } as never;
    await controller.poster("m1", reply);
    await controller.master("m1", reply);
    expect(reply.redirect).toHaveBeenCalledTimes(2);
  });

  it("maps social routes", async () => {
    const social = {
      like: vi.fn(async () => ({ liked: true })),
      unlike: vi.fn(async () => ({ liked: false })),
      comments: vi.fn(async () => ({ items: [] })),
      addComment: vi.fn(async () => ({ id: "c1" })),
      deleteComment: vi.fn(async () => undefined),
      follow: vi.fn(async () => ({ handle: "luz" })),
      unfollow: vi.fn(async () => ({ handle: "luz" })),
      notifications: vi.fn(async () => ({ items: [] })),
      markNotificationsRead: vi.fn(async () => ({ updated: 1 })),
      report: vi.fn(async () => ({ id: "r1" })),
    };
    const controller = new SocialController(social as never, {} as never);
    await controller.like("p1", user as never);
    await controller.unlike("p1", user as never);
    await controller.comments("p1");
    await controller.addComment("p1", { body: "hi" }, user as never);
    await controller.removeComment("c1", user as never);
    await controller.follow("luz", user as never);
    await controller.unfollow("luz", user as never);
    await controller.notifications(user as never);
    await controller.markRead(user as never);
    await controller.report(
      { targetType: "post", targetId: "11111111-1111-4111-8111-111111111111" },
      user as never,
    );
    expect(social.addComment).toHaveBeenCalled();
  });

  it("maps user routes", async () => {
    const users = {
      me: vi.fn(async () => ({ handle: "ada" })),
      update: vi.fn(async () => ({ handle: "ada" })),
    };
    const social = { profileByHandle: vi.fn(async () => ({ handle: "ada" })) };
    const posts = { feed: vi.fn(async () => ({ items: [] })) };
    const controller = new UsersController(users as never, social as never, posts as never);
    await controller.me(user as never);
    await controller.update({ displayName: "Ada" }, user as never);
    await controller.profile("ada", user as never);
    await controller.postsByHandle("ada", { limit: 10 }, null);
    expect(posts.feed).toHaveBeenCalledWith(expect.objectContaining({ author: "ada" }), null);
  });

  it("maps search and health routes", async () => {
    const search = { search: vi.fn(async () => ({ posts: [], users: [] })) };
    await new SearchController(search as never).run({ q: "light" }, null);
    expect(search.search).toHaveBeenCalled();

    const metrics = {
      queueDepth: { labels: vi.fn(() => ({ set: vi.fn() })) },
      scrape: vi.fn(async () => "ok"),
    };
    const health = new HealthController(
      { $queryRaw: vi.fn(async () => []) } as never,
      { client: { ping: vi.fn(async () => "PONG") } } as never,
      { depths: vi.fn(async () => ({ media: 0, notify: 0 })) } as never,
      metrics as never,
    );
    await expect(health.health()).resolves.toMatchObject({ status: "ok" });
    await expect(health.metricsText()).resolves.toBe("ok");
  });
});

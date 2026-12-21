import { describe, expect, it, vi } from "vitest";
import { ApiError, ApiExceptionFilter } from "./errors";
import { RATE_LIMIT, RateLimitGuard } from "./rate-limit.guard";

function context(userId = "u1") {
  return {
    getHandler: () => "handler",
    switchToHttp: () => ({
      getRequest: () => ({ user: { sub: userId }, ip: "127.0.0.1" }),
      getResponse: () => ({}),
    }),
  } as never;
}

describe("RateLimitGuard", () => {
  it("allows routes without a limit", async () => {
    const guard = new RateLimitGuard(
      { get: vi.fn(() => undefined) } as never,
      { hit: vi.fn() } as never,
    );
    await expect(guard.canActivate(context())).resolves.toBe(true);
  });

  it("uses the authenticated user and allows within budget", async () => {
    const redis = { hit: vi.fn(async () => ({ allowed: true, remaining: 2, reset: 10 })) };
    const guard = new RateLimitGuard(
      { get: vi.fn(() => ({ limit: 3, windowSeconds: 60, scope: "like" })) } as never,
      redis as never,
    );
    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(redis.hit).toHaveBeenCalledWith("rl:like:u1", 3, 60);
  });

  it("falls back to IP and throws 429 with retry-after details", async () => {
    const redis = { hit: vi.fn(async () => ({ allowed: false, remaining: 0, reset: 42 })) };
    const guard = new RateLimitGuard(
      { get: vi.fn(() => ({ limit: 1, windowSeconds: 60, scope: "login" })) } as never,
      redis as never,
    );
    await expect(guard.canActivate(context(undefined as never))).rejects.toMatchObject({
      code: "rate_limited",
      status: 429,
      details: { retryAfter: 42 },
    });
    expect(RATE_LIMIT).toBe("lume:rate-limit");
  });
});

describe("ApiExceptionFilter retry-after", () => {
  it("writes Retry-After for rate-limited errors", () => {
    const headers: Record<string, string> = {};
    const reply = {
      status: vi.fn(() => reply),
      header: vi.fn((key: string, value: string) => {
        headers[key] = value;
        return reply;
      }),
      send: vi.fn(() => reply),
    };
    const host = {
      switchToHttp: () => ({ getResponse: () => reply }),
    } as never;
    new ApiExceptionFilter().catch(ApiError.rateLimited(42), host);
    expect(reply.status).toHaveBeenCalledWith(429);
    expect(headers["retry-after"]).toBe("42");
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({ code: "rate_limited", details: { retryAfter: 42 } }),
    );
  });
});

import argon2 from "argon2";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaService } from "../../infra/prisma.service";
import { AuthService } from "./auth.service";
import { TokensService } from "./tokens.service";

type SessionRow = {
  id: string;
  familyId: string;
  tokenHash: string;
  userId: string;
  revokedAt: Date | null;
  expiresAt: Date;
  ip: string | null;
  userAgent: string | null;
  user: { id: string; handle: string; displayName: string; avatarMediaId: string | null };
};

const USER = {
  id: "11111111-1111-4111-8111-111111111111",
  handle: "ada",
  displayName: "Ada Lumen",
  avatarMediaId: null,
};

function createPrisma() {
  const users = new Map<string, typeof USER & { email: string; passwordHash: string }>();
  const sessions = new Map<string, SessionRow>();
  let sequence = 0;

  const prisma = {
    user: {
      findFirst: vi.fn(async ({ where }: { where: { OR: Array<Record<string, string>> } }) => {
        for (const user of users.values()) {
          if (where.OR.some((part) => part.email === user.email || part.handle === user.handle)) {
            return { email: user.email, handle: user.handle };
          }
        }
        return null;
      }),
      findUnique: vi.fn(
        async ({ where }: { where: { email?: string; id?: string; handle?: string } }) => {
          for (const user of users.values()) {
            if (where.email === user.email || where.id === user.id || where.handle === user.handle)
              return user;
          }
          return null;
        },
      ),
      findMany: vi.fn(async ({ where }: { where: { handle: { in: string[] } } }) => {
        return [...users.values()]
          .filter((user) => where.handle.in.includes(user.handle))
          .map((user) => ({ handle: user.handle }));
      }),
      create: vi.fn(async ({ data }: { data: Record<string, string> }) => {
        const user = { ...USER, email: data.email ?? "", passwordHash: data.passwordHash ?? "" };
        users.set(user.email, user);
        return user;
      }),
    },
    session: {
      findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
        const session = sessions.get(where.tokenHash);
        return session ? { ...session, user: USER } : null;
      }),
      create: vi.fn(async ({ data }: { data: Omit<SessionRow, "id"> }) => {
        sequence += 1;
        const row = { ...data, revokedAt: null, id: `session-${sequence}` };
        sessions.set(row.tokenHash, row);
        return row;
      }),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<SessionRow> }) => {
          for (const [hash, session] of sessions) {
            if (session.id === where.id) {
              const next = { ...session, ...data };
              sessions.set(hash, next);
              return next;
            }
          }
          throw new Error("session not found");
        },
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { familyId?: string; tokenHash?: string; revokedAt: null };
          data: Partial<SessionRow>;
        }) => {
          let count = 0;
          for (const [hash, session] of sessions) {
            const family = where.familyId ? session.familyId === where.familyId : true;
            const token = where.tokenHash ? session.tokenHash === where.tokenHash : true;
            if (family && token && session.revokedAt === null) {
              sessions.set(hash, { ...session, ...data });
              count += 1;
            }
          }
          return { count };
        },
      ),
    },
  };
  return { prisma: prisma as unknown as PrismaService, users, sessions };
}

describe("AuthService", () => {
  let service: AuthService;
  let tokens: TokensService;
  let fake: ReturnType<typeof createPrisma>;

  beforeEach(async () => {
    fake = createPrisma();
    tokens = new TokensService();
    service = new AuthService(fake.prisma, tokens);
    const passwordHash = await argon2.hash("lume2026light", { type: argon2.argon2id });
    fake.users.set("ada@lume.app", { ...USER, email: "ada@lume.app", passwordHash });
  });

  it("registers a new account and issues a session", async () => {
    const result = await service.register(
      {
        email: "new@lume.app",
        password: "lume2026light",
        handle: "new_handle",
        displayName: "New Handle",
      },
      "127.0.0.1",
      "vitest",
    );
    expect(result.user.handle).toBe("ada");
    expect(await tokens.verifyAccess(result.accessToken)).toMatchObject({ sub: USER.id });
    expect(fake.sessions.size).toBe(1);
  });

  it("rejects a taken email and an invalid handle", async () => {
    await expect(
      service.register(
        {
          email: "ada@lume.app",
          password: "lume2026light",
          handle: "other",
          displayName: "Other",
        },
        "127.0.0.1",
        undefined,
      ),
    ).rejects.toMatchObject({ code: "email_taken" });
    await expect(
      service.register(
        {
          email: "other@lume.app",
          password: "lume2026light",
          handle: "ada",
          displayName: "Other",
        },
        "127.0.0.1",
        undefined,
      ),
    ).rejects.toMatchObject({ code: "handle_taken" });
    await expect(
      service.register(
        { email: "x@lume.app", password: "lume2026light", handle: "x", displayName: "X" },
        "127.0.0.1",
        undefined,
      ),
    ).rejects.toMatchObject({ code: "validation_error" });
  });

  it("checks handle availability and suggests valid alternatives", async () => {
    await expect(service.handleAvailability("new_handle")).resolves.toMatchObject({
      available: true,
      problem: null,
      suggestions: [],
    });
    await expect(service.handleAvailability("ada")).resolves.toMatchObject({
      available: false,
      problem: null,
      suggestions: ["ada_01", "ada_02", "ada_frames"],
    });
    await expect(service.handleAvailability("lume")).resolves.toMatchObject({
      available: false,
      problem: "reserved",
      suggestions: ["lume_01", "lume_02", "lume_frames"],
    });
    await expect(service.handleAvailability("x")).resolves.toMatchObject({
      available: false,
      problem: "too_short",
    });
  });

  it("logs in with the right password and rejects the wrong one", async () => {
    const result = await service.login(
      { email: "ada@lume.app", password: "lume2026light" },
      "127.0.0.1",
      "vitest",
    );
    expect(result.refreshToken).toBeTruthy();
    await expect(
      service.login({ email: "ada@lume.app", password: "wrong-password" }, "127.0.0.1", undefined),
    ).rejects.toMatchObject({ code: "invalid_credentials" });
    await expect(
      service.login(
        { email: "nobody@lume.app", password: "lume2026light" },
        "127.0.0.1",
        undefined,
      ),
    ).rejects.toMatchObject({ code: "invalid_credentials" });
  });

  it("rotates refresh tokens and revokes the family on reuse", async () => {
    const first = await service.login(
      { email: "ada@lume.app", password: "lume2026light" },
      "127.0.0.1",
      undefined,
    );
    const rotated = await service.refresh(first.refreshToken, "127.0.0.1", undefined);
    expect(rotated.refreshToken).not.toBe(first.refreshToken);

    await expect(service.refresh(first.refreshToken, "127.0.0.1", undefined)).rejects.toMatchObject(
      {
        code: "unauthorized",
      },
    );
    await expect(
      service.refresh(rotated.refreshToken, "127.0.0.1", undefined),
    ).rejects.toMatchObject({ code: "unauthorized" });
    expect([...fake.sessions.values()].every((session) => session.revokedAt !== null)).toBe(true);
  });

  it("rejects unknown and expired refresh tokens", async () => {
    await expect(service.refresh("not-a-session", "127.0.0.1", undefined)).rejects.toMatchObject({
      code: "unauthorized",
    });
    const login = await service.login(
      { email: "ada@lume.app", password: "lume2026light" },
      "127.0.0.1",
      undefined,
    );
    for (const session of fake.sessions.values()) session.expiresAt = new Date(0);
    await expect(service.refresh(login.refreshToken, "127.0.0.1", undefined)).rejects.toMatchObject(
      {
        code: "unauthorized",
      },
    );
  });

  it("logs out by revoking the matching token", async () => {
    const login = await service.login(
      { email: "ada@lume.app", password: "lume2026light" },
      "127.0.0.1",
      undefined,
    );
    await service.logout(login.refreshToken);
    expect([...fake.sessions.values()][0]?.revokedAt).toBeInstanceOf(Date);
  });

  it("signs and rejects access tokens", async () => {
    const token = await tokens.signAccess({ sub: USER.id, handle: USER.handle });
    expect(await tokens.verifyAccess(token)).toEqual({ sub: USER.id, handle: USER.handle });
    expect(await tokens.verifyAccess("not-a-token")).toBeNull();
    const refresh = tokens.createRefreshToken();
    expect(tokens.hashRefreshToken(refresh.token)).toBe(refresh.hash);
  });
});

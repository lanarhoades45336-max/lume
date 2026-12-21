import { randomUUID } from "node:crypto";
import {
  checkHandle,
  HANDLE_PROBLEM_MESSAGES,
  type HandleProblem,
  type LoginInput,
  normalizeHandle,
  type RegisterInput,
  type UserSummary,
} from "@lume/shared";
import { Injectable } from "@nestjs/common";
import argon2 from "argon2";
import { ApiError } from "../../common/errors";
import { config } from "../../config";
import { PrismaService } from "../../infra/prisma.service";
import { TokensService } from "./tokens.service";

export type AuthResult = { accessToken: string; refreshToken: string; user: UserSummary };

const USER_SELECT = { id: true, handle: true, displayName: true, avatarMediaId: true } as const;

export type HandleAvailability = {
  handle: string;
  available: boolean;
  problem: HandleProblem | null;
  message: string | null;
  suggestions: string[];
};

function suggestionSeeds(raw: string): string[] {
  const normalized = normalizeHandle(raw)
    .replace(/[^a-z0-9_]/g, "")
    .replace(/^_+/, "")
    .slice(0, 18);
  const stem = normalized.length >= 2 ? normalized : "light";
  return [`${stem}_01`, `${stem}_02`, `${stem}_frames`]
    .map((candidate) => checkHandle(candidate))
    .filter((candidate) => candidate.ok)
    .map((candidate) => candidate.handle);
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokensService,
  ) {}

  async handleAvailability(raw: string): Promise<HandleAvailability> {
    const check = checkHandle(raw);
    if (!check.ok) {
      return {
        handle: normalizeHandle(raw),
        available: false,
        problem: check.problem,
        message: HANDLE_PROBLEM_MESSAGES[check.problem],
        suggestions: suggestionSeeds(raw),
      };
    }

    const existing = await this.prisma.user.findUnique({
      where: { handle: check.handle },
      select: { handle: true },
    });
    if (!existing) {
      return {
        handle: check.handle,
        available: true,
        problem: null,
        message: null,
        suggestions: [],
      };
    }

    const candidates = suggestionSeeds(check.handle);
    const taken = await this.prisma.user.findMany({
      where: { handle: { in: candidates } },
      select: { handle: true },
    });
    const takenHandles = new Set(taken.map((row) => row.handle));
    return {
      handle: check.handle,
      available: false,
      problem: null,
      message: "That handle is taken.",
      suggestions: candidates.filter((candidate) => !takenHandles.has(candidate)),
    };
  }

  async register(
    input: RegisterInput,
    ip: string,
    userAgent: string | undefined,
  ): Promise<AuthResult> {
    const handle = checkHandle(input.handle);
    if (!handle.ok) throw ApiError.validation({ handle: handle.problem }, "Choose another handle");

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email: input.email }, { handle: handle.handle }] },
      select: { email: true, handle: true },
    });
    if (existing) {
      throw existing.email === input.email
        ? ApiError.conflict("email_taken", "That email already has an account")
        : ApiError.conflict("handle_taken", "That handle is taken");
    }

    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });

    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        handle: handle.handle,
        displayName: input.displayName,
      },
      select: USER_SELECT,
    });

    return this.issue(user, ip, userAgent, randomUUID());
  }

  async login(input: LoginInput, ip: string, userAgent: string | undefined): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { ...USER_SELECT, passwordHash: true },
    });
    const valid = user ? await argon2.verify(user.passwordHash, input.password) : false;
    if (!user || !valid)
      throw new ApiError("invalid_credentials", "Email or password is wrong", 401);
    return this.issue(user, ip, userAgent, randomUUID());
  }

  async refresh(rawToken: string, ip: string, userAgent: string | undefined): Promise<AuthResult> {
    const hash = this.tokens.hashRefreshToken(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hash },
      select: {
        id: true,
        familyId: true,
        revokedAt: true,
        expiresAt: true,
        userId: true,
        user: { select: USER_SELECT },
      },
    });
    if (!session) throw ApiError.unauthorized("Session not found");

    if (session.revokedAt) {
      // Reuse of a rotated token: the whole family is compromised.
      await this.prisma.session.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw ApiError.unauthorized("Session reuse detected. Sign in again.");
    }
    if (session.expiresAt.getTime() <= Date.now()) throw ApiError.unauthorized("Session expired");

    await this.prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    return this.issue(session.user, ip, userAgent, session.familyId);
  }

  async logout(rawToken: string): Promise<void> {
    const hash = this.tokens.hashRefreshToken(rawToken);
    await this.prisma.session.updateMany({
      where: { tokenHash: hash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issue(
    user: { id: string; handle: string; displayName: string; avatarMediaId: string | null },
    ip: string,
    userAgent: string | undefined,
    familyId: string,
  ): Promise<AuthResult> {
    const refresh = this.tokens.createRefreshToken();
    const accessToken = await this.tokens.signAccess({ sub: user.id, handle: user.handle });

    await this.prisma.session.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: refresh.hash,
        expiresAt: new Date(Date.now() + config().REFRESH_TTL_SECONDS * 1000),
        ip,
        userAgent: userAgent?.slice(0, 255),
      },
    });

    return {
      accessToken,
      refreshToken: refresh.token,
      user: {
        id: user.id,
        handle: user.handle,
        displayName: user.displayName,
        avatarUrl: user.avatarMediaId ? `/v1/media/${user.avatarMediaId}/poster` : null,
      },
    };
  }
}

import { createHash, randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { jwtVerify, SignJWT } from "jose";
import { config } from "../../config";

export type AccessClaims = { sub: string; handle: string };

const encoder = new TextEncoder();

@Injectable()
export class TokensService {
  private readonly secret = encoder.encode(config().JWT_SECRET);

  async signAccess(claims: AccessClaims): Promise<string> {
    return new SignJWT({ handle: claims.handle })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setSubject(claims.sub)
      .setIssuedAt()
      .setIssuer("lume")
      .setAudience("lume-web")
      .setExpirationTime(`${config().ACCESS_TTL_SECONDS}s`)
      .sign(this.secret);
  }

  async verifyAccess(token: string): Promise<AccessClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.secret, {
        issuer: "lume",
        audience: "lume-web",
      });
      if (!payload.sub || typeof payload.handle !== "string") return null;
      return { sub: payload.sub, handle: payload.handle };
    } catch {
      return null;
    }
  }

  /** Refresh tokens are opaque; only their SHA-256 hash is stored. */
  createRefreshToken(): { token: string; hash: string } {
    const token = randomBytes(32).toString("base64url");
    return { token, hash: hashToken(token) };
  }

  hashRefreshToken(token: string): string {
    return hashToken(token);
  }
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

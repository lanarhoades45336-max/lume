import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import type { AccessClaims } from "../modules/auth/tokens.service";
import { TokensService } from "../modules/auth/tokens.service";
import { ApiError } from "./errors";

export type AuthedRequest = FastifyRequest & { user?: AccessClaims };

async function claimsFrom(
  request: AuthedRequest,
  tokens: TokensService,
): Promise<AccessClaims | null> {
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return tokens.verifyAccess(header.slice(7).trim());
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly tokens: TokensService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const claims = await claimsFrom(request, this.tokens);
    if (!claims) throw ApiError.unauthorized();
    request.user = claims;
    return true;
  }
}

/** Feed and post detail stay public but personalise when a token is present. */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly tokens: TokensService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    request.user = (await claimsFrom(request, this.tokens)) ?? undefined;
    return true;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AccessClaims => {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    if (!request.user) throw ApiError.unauthorized();
    return request.user;
  },
);

export const MaybeUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AccessClaims | null => {
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    return request.user ?? null;
  },
);

export const ClientIp = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    return request.ip;
  },
);

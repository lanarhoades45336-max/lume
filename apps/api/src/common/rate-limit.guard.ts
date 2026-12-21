import { type CanActivate, type ExecutionContext, Injectable, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyRequest } from "fastify";
import { RedisService } from "../infra/redis.service";
import { ApiError } from "./errors";

export type RateLimitOptions = { limit: number; windowSeconds: number; scope: string };

export const RATE_LIMIT = "lume:rate-limit";

export const RateLimit = (options: RateLimitOptions): MethodDecorator =>
  SetMetadata(RATE_LIMIT, options);

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.get<RateLimitOptions>(RATE_LIMIT, context.getHandler());
    if (!options) return true;

    const request = context
      .switchToHttp()
      .getRequest<FastifyRequest & { user?: { sub: string } }>();
    const identity = request.user?.sub ?? request.ip;
    const key = `rl:${options.scope}:${identity}`;
    const result = await this.redis.hit(key, options.limit, options.windowSeconds);
    if (!result.allowed) throw ApiError.rateLimited(result.reset);
    return true;
  }
}

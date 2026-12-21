import {
  type Comment as CommentDto,
  commentSchema,
  type Notification as NotificationDto,
  type Page,
  type Profile,
  reportSchema,
} from "@lume/shared";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { AuthGuard, CurrentUser } from "../../common/auth.guard";
import { RateLimit, RateLimitGuard } from "../../common/rate-limit.guard";
import { parseBody } from "../../common/zod";
import { RedisService } from "../../infra/redis.service";
import type { AccessClaims } from "../auth/tokens.service";
import { SocialService } from "./social.service";

@Controller("v1")
export class SocialController {
  constructor(
    private readonly social: SocialService,
    private readonly redis: RedisService,
  ) {}

  @Post("posts/:id/like")
  @HttpCode(200)
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ scope: "like", limit: 240, windowSeconds: 3600 })
  like(@Param("id") id: string, @CurrentUser() user: AccessClaims) {
    return this.social.like(user.sub, id);
  }

  @Delete("posts/:id/like")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  unlike(@Param("id") id: string, @CurrentUser() user: AccessClaims) {
    return this.social.unlike(user.sub, id);
  }

  @Get("posts/:id/comments")
  comments(@Param("id") id: string, @Query("cursor") cursor?: string): Promise<Page<CommentDto>> {
    return this.social.comments(id, cursor);
  }

  @Post("posts/:id/comments")
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ scope: "comment", limit: 60, windowSeconds: 3600 })
  addComment(
    @Param("id") id: string,
    @Body() body: unknown,
    @CurrentUser() user: AccessClaims,
  ): Promise<CommentDto> {
    return this.social.addComment(user.sub, id, parseBody(commentSchema, body));
  }

  @Delete("comments/:id")
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async removeComment(@Param("id") id: string, @CurrentUser() user: AccessClaims): Promise<void> {
    await this.social.deleteComment(user.sub, id);
  }

  @Post("users/:handle/follow")
  @HttpCode(200)
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ scope: "follow", limit: 120, windowSeconds: 3600 })
  follow(@Param("handle") handle: string, @CurrentUser() user: AccessClaims): Promise<Profile> {
    return this.social.follow(user.sub, handle);
  }

  @Delete("users/:handle/follow")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  unfollow(@Param("handle") handle: string, @CurrentUser() user: AccessClaims): Promise<Profile> {
    return this.social.unfollow(user.sub, handle);
  }

  @Get("notifications")
  @UseGuards(AuthGuard)
  notifications(
    @CurrentUser() user: AccessClaims,
    @Query("cursor") cursor?: string,
  ): Promise<Page<NotificationDto>> {
    return this.social.notifications(user.sub, cursor);
  }

  @Post("notifications/read")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  markRead(@CurrentUser() user: AccessClaims): Promise<{ updated: number }> {
    return this.social.markNotificationsRead(user.sub);
  }

  @Get("notifications/stream")
  @UseGuards(AuthGuard)
  async stream(@CurrentUser() user: AccessClaims, @Res() reply: FastifyReply): Promise<void> {
    reply.raw.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });
    reply.raw.write(": connected\n\n");

    const subscriber = this.redis.client.duplicate();
    const channel = `notify:${user.sub}`;
    await subscriber.subscribe(channel);
    subscriber.on("message", (_channel, message) => {
      reply.raw.write(`data: ${message}\n\n`);
    });

    const heartbeat = setInterval(() => reply.raw.write(": ping\n\n"), 25_000);
    reply.raw.on("close", () => {
      clearInterval(heartbeat);
      void subscriber.quit();
    });
  }

  @Post("reports")
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ scope: "report", limit: 20, windowSeconds: 86_400 })
  report(@Body() body: unknown, @CurrentUser() user: AccessClaims) {
    return this.social.report(user.sub, parseBody(reportSchema, body));
  }
}

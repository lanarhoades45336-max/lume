import {
  type CreatePostInput,
  createPostSchema,
  feedQuerySchema,
  type Page,
  type Post as PostDto,
} from "@lume/shared";
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard, CurrentUser, MaybeUser, OptionalAuthGuard } from "../../common/auth.guard";
import { RateLimit, RateLimitGuard } from "../../common/rate-limit.guard";
import { parseBody } from "../../common/zod";
import type { AccessClaims } from "../auth/tokens.service";
import { PostsService } from "./posts.service";

@Controller("v1")
export class PostsController {
  constructor(private readonly posts: PostsService) {}

  @Get("feed")
  @UseGuards(OptionalAuthGuard)
  feed(@Query() query: unknown, @MaybeUser() user: AccessClaims | null): Promise<Page<PostDto>> {
    const params = parseBody(feedQuerySchema, query);
    return this.posts.feed(params, user?.sub ?? null);
  }

  @Post("posts")
  @UseGuards(AuthGuard, RateLimitGuard)
  @RateLimit({ scope: "post:create", limit: 30, windowSeconds: 3600 })
  create(
    @Body() body: unknown,
    @CurrentUser() user: AccessClaims,
    @Headers("idempotency-key") idempotencyKey?: string,
  ): Promise<PostDto> {
    return this.posts.create(
      user.sub,
      parseBody(createPostSchema, body) as CreatePostInput,
      idempotencyKey,
    );
  }

  @Get("posts/:id")
  @UseGuards(OptionalAuthGuard)
  get(@Param("id") id: string, @MaybeUser() user: AccessClaims | null): Promise<PostDto> {
    return this.posts.get(id, user?.sub ?? null);
  }

  @Delete("posts/:id")
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async remove(@Param("id") id: string, @CurrentUser() user: AccessClaims): Promise<void> {
    await this.posts.remove(user.sub, id);
  }
}

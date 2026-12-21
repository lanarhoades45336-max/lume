import {
  feedQuerySchema,
  type Page,
  type Post as PostDto,
  type Profile,
  profileUpdateSchema,
} from "@lume/shared";
import { Body, Controller, Get, Param, Patch, Query, UseGuards } from "@nestjs/common";
import { AuthGuard, CurrentUser, MaybeUser, OptionalAuthGuard } from "../../common/auth.guard";
import { parseBody } from "../../common/zod";
import type { AccessClaims } from "../auth/tokens.service";
import { PostsService } from "../posts/posts.service";
import { SocialService } from "../social/social.service";
import { UsersService } from "./users.service";

@Controller("v1/users")
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly social: SocialService,
    private readonly posts: PostsService,
  ) {}

  @Get("me")
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AccessClaims): Promise<Profile> {
    return this.users.me(user.sub);
  }

  @Patch("me")
  @UseGuards(AuthGuard)
  update(@Body() body: unknown, @CurrentUser() user: AccessClaims): Promise<Profile> {
    return this.users.update(user.sub, parseBody(profileUpdateSchema, body));
  }

  @Get(":handle")
  @UseGuards(OptionalAuthGuard)
  profile(
    @Param("handle") handle: string,
    @MaybeUser() user: AccessClaims | null,
  ): Promise<Profile> {
    return this.social.profileByHandle(handle, user?.sub ?? null);
  }

  @Get(":handle/posts")
  @UseGuards(OptionalAuthGuard)
  postsByHandle(
    @Param("handle") handle: string,
    @Query() query: unknown,
    @MaybeUser() user: AccessClaims | null,
  ): Promise<Page<PostDto>> {
    const params = parseBody(feedQuerySchema, query);
    return this.posts.feed({ ...params, author: handle }, user?.sub ?? null);
  }
}

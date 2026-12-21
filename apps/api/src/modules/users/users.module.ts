import { Module } from "@nestjs/common";
import { PostsModule } from "../posts/posts.module";
import { SocialModule } from "../social/social.module";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";

@Module({
  imports: [PostsModule, SocialModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}

import { Module } from "@nestjs/common";
import { InfraModule } from "./infra/infra.module";
import { AuthModule } from "./modules/auth/auth.module";
import { HealthModule } from "./modules/health/health.module";
import { MediaModule } from "./modules/media/media.module";
import { PostsModule } from "./modules/posts/posts.module";
import { SearchModule } from "./modules/search/search.module";
import { SocialModule } from "./modules/social/social.module";
import { UsersModule } from "./modules/users/users.module";
import { StorageModule } from "./storage/storage.module";

@Module({
  imports: [
    InfraModule,
    StorageModule,
    AuthModule,
    UsersModule,
    PostsModule,
    SocialModule,
    MediaModule,
    SearchModule,
    HealthModule,
  ],
})
export class AppModule {}

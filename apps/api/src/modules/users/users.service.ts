import type { Profile, UserSummary } from "@lume/shared";
import { Injectable } from "@nestjs/common";
import { ApiError } from "../../common/errors";
import { PrismaService } from "../../infra/prisma.service";
import { SocialService } from "../social/social.service";

export type ProfileUpdate = {
  displayName?: string;
  bio?: string;
  avatarMediaId?: string | null;
  coverMediaId?: string | null;
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly social: SocialService,
  ) {}

  async me(userId: string): Promise<Profile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { handle: true },
    });
    if (!user) throw ApiError.notFound("User");
    return this.social.profileByHandle(user.handle, userId);
  }

  async update(userId: string, input: ProfileUpdate): Promise<Profile> {
    const mediaIds = [input.avatarMediaId, input.coverMediaId].filter((id): id is string =>
      Boolean(id),
    );
    if (mediaIds.length > 0) {
      const owned = await this.prisma.mediaAsset.count({
        where: { id: { in: mediaIds }, ownerId: userId },
      });
      if (owned !== mediaIds.length) throw ApiError.validation({ media: "not your media" });
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        displayName: input.displayName,
        bio: input.bio,
        avatarMediaId: input.avatarMediaId,
        coverMediaId: input.coverMediaId,
      },
      select: { handle: true },
    });
    return this.social.profileByHandle(user.handle, userId);
  }

  async summary(userId: string): Promise<UserSummary> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, handle: true, displayName: true, avatarMediaId: true },
    });
    if (!user) throw ApiError.notFound("User");
    return {
      id: user.id,
      handle: user.handle,
      displayName: user.displayName,
      avatarUrl: user.avatarMediaId ? `/v1/media/${user.avatarMediaId}/poster` : null,
    };
  }
}

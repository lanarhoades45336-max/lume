import type { SearchQuery, UserSummary } from "@lume/shared";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../infra/prisma.service";
import { PostsService } from "../posts/posts.service";

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
  ) {}

  async search(query: SearchQuery, viewerId: string | null) {
    const term = query.q.trim();
    const wantsPosts = query.type !== "users";
    const wantsUsers = query.type !== "posts";

    const [posts, users] = await Promise.all([
      wantsPosts ? this.searchPosts(term, query.limit, viewerId) : [],
      wantsUsers ? this.searchUsers(term, query.limit) : [],
    ]);
    return { posts, users };
  }

  private async searchPosts(term: string, limit: number, viewerId: string | null) {
    const rows = await this.prisma.post.findMany({
      where: {
        state: "ready",
        visibility: "public",
        OR: [
          { caption: { contains: term, mode: "insensitive" } },
          { hashtags: { some: { hashtag: { tag: term.toLowerCase().replace(/^#/, "") } } } },
        ],
      },
      include: {
        author: { select: { id: true, handle: true, displayName: true, avatarMediaId: true } },
        media: {
          include: { media: { include: { variants: true } } },
          orderBy: { position: "asc" },
        },
        hashtags: { include: { hashtag: true } },
        likes: { select: { userId: true } },
      },
      orderBy: [{ likeCount: "desc" }, { createdAt: "desc" }],
      take: limit,
    });
    return rows.map((row) => this.posts.toDto(row, viewerId));
  }

  private async searchUsers(term: string, limit: number): Promise<UserSummary[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        OR: [
          { handle: { contains: term.toLowerCase().replace(/^@/, ""), mode: "insensitive" } },
          { displayName: { contains: term, mode: "insensitive" } },
        ],
      },
      select: { id: true, handle: true, displayName: true, avatarMediaId: true },
      orderBy: [{ followers: { _count: "desc" } }, { createdAt: "asc" }],
      take: limit,
    });
    return rows.map((row) => ({
      id: row.id,
      handle: row.handle,
      displayName: row.displayName,
      avatarUrl: row.avatarMediaId ? `/v1/media/${row.avatarMediaId}/poster` : null,
    }));
  }
}

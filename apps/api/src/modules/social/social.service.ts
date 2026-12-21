import {
  type Comment as CommentDto,
  type CommentInput,
  classifyReport,
  decodeCursor,
  encodeCursor,
  type Notification as NotificationDto,
  type Page,
  type Profile,
  type ReportInput,
  requiresHumanReview,
} from "@lume/shared";
import { Injectable } from "@nestjs/common";
import { ApiError } from "../../common/errors";
import { PrismaService } from "../../infra/prisma.service";
import { RedisService } from "../../infra/redis.service";

const AUTHOR_SELECT = { id: true, handle: true, displayName: true, avatarMediaId: true } as const;

@Injectable()
export class SocialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async like(userId: string, postId: string): Promise<{ likeCount: number; liked: boolean }> {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, state: "ready" },
      select: { authorId: true },
    });
    if (!post) throw ApiError.notFound("Post");

    const created = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.like.findUnique({ where: { userId_postId: { userId, postId } } });
      if (existing) return null;
      await tx.like.create({ data: { userId, postId } });
      const updated = await tx.post.update({
        where: { id: postId },
        data: { likeCount: { increment: 1 } },
        select: { likeCount: true },
      });
      return updated.likeCount;
    });

    if (created !== null) await this.notify(post.authorId, userId, "like", postId);
    const count =
      created ??
      (
        await this.prisma.post.findUniqueOrThrow({
          where: { id: postId },
          select: { likeCount: true },
        })
      ).likeCount;
    return { likeCount: count, liked: true };
  }

  async unlike(userId: string, postId: string): Promise<{ likeCount: number; liked: boolean }> {
    const count = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.like.findUnique({ where: { userId_postId: { userId, postId } } });
      if (!existing) return null;
      await tx.like.delete({ where: { userId_postId: { userId, postId } } });
      const updated = await tx.post.update({
        where: { id: postId },
        data: { likeCount: { decrement: 1 } },
        select: { likeCount: true },
      });
      return Math.max(0, updated.likeCount);
    });
    const final =
      count ??
      (
        await this.prisma.post.findUniqueOrThrow({
          where: { id: postId },
          select: { likeCount: true },
        })
      ).likeCount;
    return { likeCount: final, liked: false };
  }

  async comments(postId: string, cursorRaw?: string): Promise<Page<CommentDto>> {
    const cursor = decodeCursor(cursorRaw);
    const rows = await this.prisma.comment.findMany({
      where: {
        postId,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: new Date(cursor.createdAt) } },
                { createdAt: new Date(cursor.createdAt), id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      include: { author: { select: AUTHOR_SELECT } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 31,
    });
    const page = rows.slice(0, 30);
    const last = page.at(-1);
    return {
      items: page.map((row) => this.commentDto(row)),
      nextCursor:
        rows.length > 30 && last
          ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
          : null,
    };
  }

  async addComment(userId: string, postId: string, input: CommentInput): Promise<CommentDto> {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, state: "ready" },
      select: { authorId: true },
    });
    if (!post) throw ApiError.notFound("Post");

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: { postId, authorId: userId, body: input.body, parentId: input.parentId },
        include: { author: { select: AUTHOR_SELECT } },
      });
      await tx.post.update({ where: { id: postId }, data: { commentCount: { increment: 1 } } });
      return created;
    });

    await this.notify(post.authorId, userId, "comment", postId, row.id);
    return this.commentDto(row);
  }

  async deleteComment(userId: string, commentId: string): Promise<void> {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { authorId: true, postId: true, post: { select: { authorId: true } } },
    });
    if (!comment) throw ApiError.notFound("Comment");
    if (comment.authorId !== userId && comment.post.authorId !== userId) throw ApiError.forbidden();
    await this.prisma.$transaction([
      this.prisma.comment.delete({ where: { id: commentId } }),
      this.prisma.post.update({
        where: { id: comment.postId },
        data: { commentCount: { decrement: 1 } },
      }),
    ]);
  }

  async follow(followerId: string, handle: string): Promise<Profile> {
    const target = await this.profileByHandle(handle, followerId);
    if (target.id === followerId) throw ApiError.validation({ handle: "cannot follow yourself" });
    await this.prisma.follow.upsert({
      where: { followerId_followingId: { followerId, followingId: target.id } },
      create: { followerId, followingId: target.id },
      update: {},
    });
    await this.notify(target.id, followerId, "follow", null);
    return this.profileByHandle(handle, followerId);
  }

  async unfollow(followerId: string, handle: string): Promise<Profile> {
    const target = await this.prisma.user.findUnique({ where: { handle }, select: { id: true } });
    if (!target) throw ApiError.notFound("User");
    await this.prisma.follow.deleteMany({ where: { followerId, followingId: target.id } });
    return this.profileByHandle(handle, followerId);
  }

  async profileByHandle(handle: string, viewerId: string | null): Promise<Profile> {
    const user = await this.prisma.user.findUnique({
      where: { handle },
      select: {
        id: true,
        handle: true,
        displayName: true,
        bio: true,
        avatarMediaId: true,
        coverMediaId: true,
        _count: {
          select: { posts: { where: { state: "ready" } }, followers: true, following: true },
        },
        followers: viewerId
          ? { where: { followerId: viewerId }, select: { followerId: true } }
          : false,
      },
    });
    if (!user) throw ApiError.notFound("User");
    return {
      id: user.id,
      handle: user.handle,
      displayName: user.displayName,
      bio: user.bio,
      avatarUrl: user.avatarMediaId ? `/v1/media/${user.avatarMediaId}/poster` : null,
      coverUrl: user.coverMediaId ? `/v1/media/${user.coverMediaId}/poster` : null,
      postCount: user._count.posts,
      followerCount: user._count.followers,
      followingCount: user._count.following,
      followedByMe: Array.isArray(user.followers) && user.followers.length > 0,
    };
  }

  async notifications(userId: string, cursorRaw?: string): Promise<Page<NotificationDto>> {
    const cursor = decodeCursor(cursorRaw);
    const rows = await this.prisma.notification.findMany({
      where: {
        userId,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: new Date(cursor.createdAt) } },
                { createdAt: new Date(cursor.createdAt), id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      include: { actor: { select: AUTHOR_SELECT } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 31,
    });
    const page = rows.slice(0, 30);
    const last = page.at(-1);
    return {
      items: page.map((row) => ({
        id: row.id,
        kind: row.kind,
        createdAt: row.createdAt.toISOString(),
        readAt: row.readAt?.toISOString() ?? null,
        actor: {
          id: row.actor.id,
          handle: row.actor.handle,
          displayName: row.actor.displayName,
          avatarUrl: row.actor.avatarMediaId ? `/v1/media/${row.actor.avatarMediaId}/poster` : null,
        },
        postId: row.postId,
      })),
      nextCursor:
        rows.length > 30 && last
          ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
          : null,
    };
  }

  async markNotificationsRead(userId: string): Promise<{ updated: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  async report(
    reporterId: string,
    input: ReportInput,
  ): Promise<{ id: string; severity: string; queued: boolean }> {
    const classification = classifyReport(`${input.reason ?? ""} ${input.detail ?? ""}`);
    const row = await this.prisma.report.create({
      data: {
        reporterId,
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason ?? classification.reason,
        severity: classification.severity,
        detail: input.detail,
      },
      select: { id: true, severity: true },
    });
    return { id: row.id, severity: row.severity, queued: requiresHumanReview(classification) };
  }

  private async notify(
    recipientId: string,
    actorId: string,
    kind: "like" | "comment" | "follow",
    postId: string | null,
    commentId?: string,
  ): Promise<void> {
    if (recipientId === actorId) return;
    const row = await this.prisma.notification.create({
      data: { userId: recipientId, actorId, kind, postId, commentId },
      select: { id: true, createdAt: true, userId: true, kind: true },
    });
    await this.redis.publish(`notify:${recipientId}`, {
      id: row.id,
      kind: row.kind,
      createdAt: row.createdAt.toISOString(),
    });
  }

  private commentDto(row: {
    id: string;
    postId: string;
    body: string;
    createdAt: Date;
    author: { id: string; handle: string; displayName: string; avatarMediaId: string | null };
  }): CommentDto {
    return {
      id: row.id,
      postId: row.postId,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      author: {
        id: row.author.id,
        handle: row.author.handle,
        displayName: row.author.displayName,
        avatarUrl: row.author.avatarMediaId ? `/v1/media/${row.author.avatarMediaId}/poster` : null,
      },
    };
  }
}

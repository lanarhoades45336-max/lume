import {
  type CreatePostInput,
  type Cursor,
  cleanCaption,
  decodeCursor,
  encodeCursor,
  type Page,
  type Post as PostDto,
  type PostState,
  parseCaption,
  publishTarget,
} from "@lume/shared";
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { ApiError } from "../../common/errors";
import { assertUuid } from "../../common/id";
import { storageUrl } from "../../common/urls";
import { PrismaService } from "../../infra/prisma.service";
import { QueueService } from "../../infra/queue.service";
import { composeFromRow } from "../media/compose";

export const POST_INCLUDE = {
  author: { select: { id: true, handle: true, displayName: true, avatarMediaId: true } },
  media: { include: { media: { include: { variants: true } } }, orderBy: { position: "asc" } },
  hashtags: { include: { hashtag: true } },
  likes: { select: { userId: true } },
} satisfies Prisma.PostInclude;

type PostRow = Prisma.PostGetPayload<{ include: typeof POST_INCLUDE }>;

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
  ) {}

  toDto(row: PostRow, viewerId: string | null): PostDto {
    return {
      id: row.id,
      state: row.state as PostState,
      caption: row.caption,
      createdAt: row.createdAt.toISOString(),
      author: {
        id: row.author.id,
        handle: row.author.handle,
        displayName: row.author.displayName,
        avatarUrl: row.author.avatarMediaId ? `/v1/media/${row.author.avatarMediaId}/poster` : null,
      },
      media: row.media.map(({ media }) => ({
        id: media.id,
        kind: media.kind,
        status: media.status,
        width: media.width,
        height: media.height,
        durationMs: media.durationMs,
        posterUrl: media.posterKey ? `/v1/media/${media.id}/poster` : null,
        thumbhash: media.thumbhash,
        dominantColor: media.dominantColor,
        hlsUrl: storageUrl(media.hlsMasterKey),
        variants: media.variants.map((variant) => ({
          name: variant.name,
          width: variant.width,
          height: variant.height,
          bitrateKbps: variant.bitrateKbps,
          playlistUrl: `/v1/media/${media.id}/${variant.name}.m3u8`,
        })),
        compose: composeFromRow(media),
      })),
      likeCount: row.likeCount,
      commentCount: row.commentCount,
      likedByMe: viewerId ? row.likes.some((like) => like.userId === viewerId) : false,
      hashtags: row.hashtags.map(({ hashtag }) => hashtag.tag),
    };
  }

  async create(
    authorId: string,
    input: CreatePostInput,
    idempotencyKey?: string,
  ): Promise<PostDto> {
    const key = idempotencyKey?.trim() || null;
    if (key && key.length > 200) throw ApiError.validation({ idempotencyKey: "too_long" });
    if (key) {
      const existing = await this.prisma.post.findFirst({
        where: { authorId, idempotencyKey: key },
        include: POST_INCLUDE,
      });
      if (existing) return this.toDto(existing, authorId);
    }

    const media = await this.prisma.mediaAsset.findMany({
      where: { id: { in: input.mediaIds }, ownerId: authorId },
      select: { id: true, kind: true, status: true },
    });
    if (media.length !== input.mediaIds.length) throw ApiError.notFound("Media");

    const pending = media.some(
      (asset) => asset.status === "uploading" || asset.status === "uploaded",
    );
    if (pending) throw ApiError.conflict("media_not_uploaded", "Finish uploading media first");
    const failed = media.find((asset) => asset.status === "failed");
    if (failed) throw ApiError.conflict("media_failed", "That media failed to process");

    const video = media.find((asset) => asset.kind === "video");
    const allReady = media.every((asset) => asset.status === "ready");
    const state = publishTarget(video ? "video" : "image", allReady);

    const caption = cleanCaption(input.caption);
    const { hashtags } = parseCaption(caption);

    const post = await this.prisma
      .$transaction(async (tx) => {
        const created = await tx.post.create({
          data: {
            authorId,
            caption,
            altText: input.altText,
            idempotencyKey: key,
            visibility: input.visibility,
            state,
            media: {
              create: input.mediaIds.map((mediaId, position) => ({ mediaId, position })),
            },
          },
          select: { id: true },
        });

        for (const tag of hashtags) {
          const hashtag = await tx.hashtag.upsert({
            where: { tag },
            create: { tag, postCount: 1 },
            update: { postCount: { increment: 1 } },
            select: { id: true },
          });
          await tx.postHashtag.create({ data: { postId: created.id, hashtagId: hashtag.id } });
        }
        return created;
      })
      .catch(async (cause: unknown) => {
        if (key && (cause as { code?: string }).code === "P2002") {
          const existing = await this.prisma.post.findFirst({
            where: { authorId, idempotencyKey: key },
            include: POST_INCLUDE,
          });
          if (existing) return existing;
        }
        throw cause;
      });
    if ("author" in post) return this.toDto(post, authorId);

    const row = await this.prisma.post.findUniqueOrThrow({
      where: { id: post.id },
      include: POST_INCLUDE,
    });
    return this.toDto(row, authorId);
  }

  async get(id: string, viewerId: string | null): Promise<PostDto> {
    assertUuid(id, "Post");
    const row = await this.prisma.post.findFirst({
      where: { id, state: { in: ["ready", "processing"] } },
      include: POST_INCLUDE,
    });
    if (!row) throw ApiError.notFound("Post");
    return this.toDto(row, viewerId);
  }

  async remove(authorId: string, id: string): Promise<void> {
    assertUuid(id, "Post");
    const post = await this.prisma.post.findUnique({
      where: { id },
      select: { authorId: true, state: true },
    });
    if (!post) throw ApiError.notFound("Post");
    if (post.authorId !== authorId) throw ApiError.forbidden();
    await this.prisma.post.update({ where: { id }, data: { state: "deleted" } });
  }

  async feed(
    params: { cursor?: string; limit: number; author?: string },
    viewerId: string | null,
  ): Promise<Page<PostDto>> {
    const cursor: Cursor | null = decodeCursor(params.cursor);
    const where: Prisma.PostWhereInput = {
      state: "ready",
      visibility: "public",
      ...(params.author ? { author: { handle: params.author } } : {}),
      ...(cursor
        ? {
            OR: [
              { createdAt: { lt: new Date(cursor.createdAt) } },
              { createdAt: new Date(cursor.createdAt), id: { lt: cursor.id } },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.post.findMany({
      where,
      include: POST_INCLUDE,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
    });

    const page = rows.slice(0, params.limit);
    const last = page.at(-1);
    return {
      items: page.map((row) => this.toDto(row, viewerId)),
      nextCursor:
        rows.length > params.limit && last
          ? encodeCursor({ createdAt: last.createdAt.toISOString(), id: last.id })
          : null,
    };
  }

  async markReadyIfMediaDone(postId: string): Promise<void> {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { state: true, media: { select: { media: { select: { status: true } } } } },
    });
    if (post?.state !== "processing") return;
    if (post.media.every(({ media }) => media.status === "ready")) {
      await this.prisma.post.update({ where: { id: postId }, data: { state: "ready" } });
      await this.queue.enqueueNotify({ kind: "fanout", postId });
    }
  }
}

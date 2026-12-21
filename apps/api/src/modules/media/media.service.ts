import { randomUUID } from "node:crypto";
import {
  checkMedia,
  type MediaAsset as MediaDto,
  type MediaInitInput,
  missingParts,
  planParts,
} from "@lume/shared";
import type { MultipartPart, StoragePort } from "@lume/storage";
import { Inject, Injectable } from "@nestjs/common";
import type { MediaAsset, MediaVariant, Upload } from "@prisma/client";
import { ApiError } from "../../common/errors";
import { assertUuid } from "../../common/id";
import { storageUrl } from "../../common/urls";
import { MetricsService } from "../../infra/metrics.service";
import { PrismaService } from "../../infra/prisma.service";
import { QueueService } from "../../infra/queue.service";
import { STORAGE } from "../../storage/storage.module";
import { PostsService } from "../posts/posts.service";
import { composeFromRow } from "./compose";

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "image/heic": ".heic",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
};

export type UploadSession = {
  uploadId: string;
  mediaId: string;
  partSize: number;
  partCount: number;
  partUrls: string[];
  expiresAt: string;
};

const PROBLEM_MESSAGES: Record<string, string> = {
  unsupported_type: "That file type is not supported",
  too_large: "That file is too large",
  too_long: "Videos are limited to 60 seconds",
  empty: "That file is empty",
  duration_required: "We could not read the video duration",
  duration_unknown: "We could not read the video duration",
};

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: QueueService,
    private readonly metrics: MetricsService,
    private readonly posts: PostsService,
    @Inject(STORAGE) private readonly storage: StoragePort,
  ) {}

  toDto(media: MediaAsset & { variants: MediaVariant[] }): MediaDto {
    return {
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
        playlistUrl: storageUrl(variant.playlistKey) ?? "",
      })),
      compose: composeFromRow(media),
    };
  }

  async init(ownerId: string, input: MediaInitInput): Promise<UploadSession> {
    const check = checkMedia(input);
    if (!check.ok)
      throw ApiError.validation(
        { media: check.problem },
        PROBLEM_MESSAGES[check.problem] ?? "Bad file",
      );

    const plan = planParts(input.bytes);
    if (plan.count > 1000)
      throw ApiError.validation({ media: "too_many_parts" }, "That file is too large");

    const mediaId = randomUUID();
    const key = `media/${ownerId}/${mediaId}/original${EXTENSIONS[input.mime] ?? ""}`;

    const media = await this.prisma.mediaAsset.create({
      data: {
        id: mediaId,
        ownerId,
        kind: input.kind,
        mime: input.mime,
        bytes: BigInt(input.bytes),
        durationMs: input.durationMs ?? null,
        width: input.width,
        height: input.height,
        storageKey: key,
        status: "uploading",
        composeAspect: input.compose?.aspect ?? null,
        composeOffsetX: input.compose?.offsetX ?? 0,
        composeOffsetY: input.compose?.offsetY ?? 0,
        composeLut: input.compose?.lut ?? null,
        composeAdjustments: input.compose?.adjustments ?? undefined,
        composeText: input.compose?.text ?? undefined,
        composeMusic: input.compose?.music ?? null,
      },
      select: { id: true },
    });

    const upload = await this.prisma.upload.create({
      data: {
        ownerId,
        kind: input.kind,
        mime: input.mime,
        bytes: BigInt(input.bytes),
        durationMs: input.durationMs ?? null,
        partSize: plan.partSize,
        partCount: plan.count,
        status: "uploading",
        mediaId: media.id,
      },
      select: { id: true },
    });

    const session = await this.storage.beginMultipart(key, input.mime, plan.count, upload.id);
    this.metrics.uploads.labels(input.kind, "started").inc();

    return {
      uploadId: upload.id,
      mediaId: media.id,
      partSize: plan.partSize,
      partCount: plan.count,
      partUrls: session.partUrls,
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    };
  }

  async uploadStatus(
    ownerId: string,
    uploadId: string,
  ): Promise<{
    status: Upload["status"];
    partCount: number;
    partSize: number;
    uploaded: number[];
    mediaId: string | null;
  }> {
    const upload = await this.requireUpload(ownerId, uploadId);
    const media = await this.prisma.mediaAsset.findUniqueOrThrow({
      where: { id: upload.mediaId ?? "" },
      select: { storageKey: true },
    });
    const parts = await this.storage.listParts(media.storageKey, uploadId);
    return {
      status: upload.status,
      partCount: upload.partCount,
      partSize: upload.partSize,
      uploaded: parts.map((part) => part.partNumber),
      mediaId: upload.mediaId,
    };
  }

  async putPart(
    ownerId: string,
    uploadId: string,
    partNumber: number,
    body: Buffer,
  ): Promise<MultipartPart> {
    const upload = await this.requireUpload(ownerId, uploadId);
    if (upload.status !== "uploading")
      throw ApiError.conflict("upload_closed", "This upload already finished");
    if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > upload.partCount) {
      throw ApiError.validation({ part: "out_of_range" });
    }
    const expectedMax =
      partNumber === upload.partCount
        ? Number(upload.bytes) - (upload.partCount - 1) * upload.partSize
        : upload.partSize;
    if (body.length > expectedMax)
      throw ApiError.validation({ part: "too_large" }, "Part exceeds the planned size");

    const part = await this.storage.writePart(uploadId, partNumber, body);
    this.metrics.uploads.labels(upload.kind, "part").inc();
    return part;
  }

  async complete(ownerId: string, uploadId: string, provided?: MultipartPart[]): Promise<MediaDto> {
    const upload = await this.requireUpload(ownerId, uploadId);
    if (upload.status === "ready") {
      const existing = await this.prisma.mediaAsset.findUniqueOrThrow({
        where: { id: upload.mediaId ?? "" },
        include: { variants: true },
      });
      return this.toDto(existing);
    }
    if (upload.status !== "uploading")
      throw ApiError.conflict("upload_closed", "This upload already finished");

    const media = await this.prisma.mediaAsset.findUniqueOrThrow({
      where: { id: upload.mediaId ?? "" },
      select: { storageKey: true, kind: true },
    });

    const stored = await this.storage.listParts(media.storageKey, uploadId);
    const parts = provided?.length ? provided : stored;
    const missing = missingParts(
      parts.map((part) => part.partNumber),
      upload.partCount,
    );
    if (missing.length > 0) {
      throw ApiError.validation({ missing }, `Missing ${missing.length} part(s)`);
    }

    await this.storage.completeMultipart(media.storageKey, uploadId, parts);

    await this.prisma.$transaction([
      this.prisma.upload.update({ where: { id: uploadId }, data: { status: "uploaded" } }),
      this.prisma.mediaAsset.update({
        where: { id: upload.mediaId ?? "" },
        data: { status: "processing" },
      }),
    ]);

    await this.queue.enqueueMedia({ kind: "process", mediaId: upload.mediaId ?? "" });
    this.metrics.uploads.labels(upload.kind, "completed").inc();

    const updated = await this.prisma.mediaAsset.findUniqueOrThrow({
      where: { id: upload.mediaId ?? "" },
      include: { variants: true },
    });
    return this.toDto(updated);
  }

  async abort(ownerId: string, uploadId: string): Promise<void> {
    const upload = await this.requireUpload(ownerId, uploadId);
    const media = await this.prisma.mediaAsset.findUniqueOrThrow({
      where: { id: upload.mediaId ?? "" },
      select: { storageKey: true },
    });
    await this.storage.abortMultipart(media.storageKey, uploadId);
    await this.prisma.$transaction([
      this.prisma.upload.update({ where: { id: uploadId }, data: { status: "failed" } }),
      this.prisma.mediaAsset.update({
        where: { id: upload.mediaId ?? "" },
        data: { status: "failed" },
      }),
    ]);
    this.metrics.uploads.labels(upload.kind, "aborted").inc();
  }

  async get(mediaId: string): Promise<MediaDto> {
    assertUuid(mediaId, "Media");
    const media = await this.prisma.mediaAsset.findUnique({
      where: { id: mediaId },
      include: { variants: true },
    });
    if (!media) throw ApiError.notFound("Media");
    return this.toDto(media);
  }

  async posterUrl(mediaId: string): Promise<string> {
    assertUuid(mediaId, "Media");
    const media = await this.prisma.mediaAsset.findUnique({
      where: { id: mediaId },
      select: { posterKey: true },
    });
    if (!media) throw ApiError.notFound("Media");
    if (!media.posterKey) throw ApiError.notFound("Poster");
    return storageUrl(media.posterKey) ?? "";
  }

  async masterUrl(mediaId: string): Promise<string> {
    assertUuid(mediaId, "Media");
    const media = await this.prisma.mediaAsset.findUnique({
      where: { id: mediaId },
      select: { hlsMasterKey: true },
    });
    if (!media) throw ApiError.notFound("Media");
    if (!media.hlsMasterKey) throw ApiError.notFound("Playlist");
    return storageUrl(media.hlsMasterKey) ?? "";
  }

  /** Called by the worker once every rendition is published. */
  async markReady(mediaId: string): Promise<void> {
    await this.prisma.mediaAsset.update({
      where: { id: mediaId },
      data: { status: "ready", error: null },
    });
    const posts = await this.prisma.postMedia.findMany({
      where: { mediaId },
      select: { postId: true },
    });
    for (const post of posts) await this.posts.markReadyIfMediaDone(post.postId);
  }

  private async requireUpload(ownerId: string, uploadId: string): Promise<Upload> {
    assertUuid(uploadId, "Upload");
    const upload = await this.prisma.upload.findUnique({ where: { id: uploadId } });
    if (!upload) throw ApiError.notFound("Upload");
    if (upload.ownerId !== ownerId) throw ApiError.forbidden();
    return upload;
  }
}

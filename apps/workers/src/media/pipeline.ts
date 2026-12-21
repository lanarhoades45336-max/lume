import { createWriteStream } from "node:fs";
import { access, mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline as streamPipeline } from "node:stream/promises";
import type { StoragePort } from "@lume/storage";
import type { MediaAsset } from "@prisma/client";
import sharp from "sharp";
import { rgbaToThumbHash } from "thumbhash";
import { config } from "../config";
import { renditionsTotal } from "../metrics";
import { prisma } from "../prisma";
import {
  type ComposeMeta,
  composeVideoFilters,
  cropGeometry,
  extractPoster,
  extractStoryboard,
  masterPlaylist,
  planRenditions,
  probe,
  storyboardVtt,
  transcodeRendition,
} from "./ffmpeg";

export type Artifact = { key: string; data: Buffer; contentType: string };

export type ProcessResult = {
  width: number;
  height: number;
  durationMs: number | null;
  posterKey: string;
  hlsMasterKey: string | null;
  storyboardKey: string | null;
  thumbhash: string;
  dominantColor: string;
  variants: Array<{
    name: string;
    width: number;
    height: number;
    bitrateKbps: number;
    playlistKey: string;
  }>;
};

async function materialize(storage: StoragePort, key: string, dir: string): Promise<string> {
  const local = storage.localPath(key);
  if (local) return local;
  const object = await storage.getObject(key);
  if (!object) throw new Error(`missing object ${key}`);
  const target = join(dir, "input");
  await streamPipeline(object.stream, createWriteStream(target));
  return target;
}

export async function imageFingerprint(
  buffer: Buffer,
): Promise<{ thumbhash: string; dominantColor: string }> {
  const { data, info } = await sharp(buffer)
    .resize(100, 100, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const thumbhash = Buffer.from(rgbaToThumbHash(info.width, info.height, data)).toString("base64");

  const { data: pixel } = await sharp(buffer)
    .resize(1, 1)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const dominantColor = `#${[pixel[0] ?? 0, pixel[1] ?? 0, pixel[2] ?? 0]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
  return { thumbhash, dominantColor };
}

function orientedSize(
  width: number,
  height: number,
  orientation?: number,
): { width: number; height: number } {
  return orientation && orientation >= 5 && orientation <= 8
    ? { width: height, height: width }
    : { width, height };
}

async function processImage(
  media: MediaAsset,
  input: string,
  base: string,
): Promise<{ result: ProcessResult; artifacts: Artifact[] }> {
  const buffer = await readFile(input);
  const meta = await sharp(buffer).metadata();
  const size = orientedSize(meta.width ?? 0, meta.height ?? 0, meta.orientation);
  const poster = await sharp(buffer)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  const fingerprint = await imageFingerprint(poster);

  return {
    result: {
      width: size.width,
      height: size.height,
      durationMs: null,
      posterKey: `${base}/poster.jpg`,
      hlsMasterKey: null,
      storyboardKey: null,
      ...fingerprint,
      variants: [],
    },
    artifacts: [{ key: `${base}/poster.jpg`, data: poster, contentType: "image/jpeg" }],
  };
}

async function processVideo(
  media: MediaAsset,
  input: string,
  base: string,
  workDir: string,
): Promise<{ result: ProcessResult; artifacts: Artifact[] }> {
  const cfg = config();
  const info = await probe(input, cfg.FFPROBE_PATH);
  const meta: ComposeMeta = {
    aspect: media.composeAspect,
    offsetX: media.composeOffsetX,
    offsetY: media.composeOffsetY,
    lut: media.composeLut,
    adjustments: media.composeAdjustments as ComposeMeta["adjustments"],
    text: media.composeText as ComposeMeta["text"],
    music: media.composeMusic,
  };
  const cropped = cropGeometry(info.width, info.height, meta.aspect, meta.offsetX, meta.offsetY);
  const filters = composeVideoFilters(info.width, info.height, meta, cfg.FONT_PATH);
  const renditions = planRenditions(cropped.width, cropped.height);
  let music: { path: string; hasAudio: boolean } | undefined;
  if (meta.music) {
    const path = join(cfg.MUSIC_DIR, `${meta.music}.m4a`);
    await access(path);
    music = { path, hasAudio: info.hasAudio };
  }
  const artifacts: Artifact[] = [];
  const variants: ProcessResult["variants"] = [];

  for (const rendition of renditions) {
    const dir = join(workDir, "hls", rendition.name);
    await mkdir(dir, { recursive: true });
    await transcodeRendition({
      input,
      outputDir: dir,
      ffmpeg: cfg.FFMPEG_PATH,
      rendition,
      filters,
      music,
    });
    renditionsTotal.labels(rendition.name).inc();

    for (const file of await readdir(dir)) {
      const data = await readFile(join(dir, file));
      artifacts.push({
        key: `${base}/hls/${rendition.name}/${file}`,
        data,
        contentType: file.endsWith(".m3u8") ? "application/vnd.apple.mpegurl" : "video/mp4",
      });
    }
    variants.push({
      name: rendition.name,
      width: rendition.width,
      height: rendition.height,
      bitrateKbps: rendition.bitrateKbps,
      playlistKey: `${base}/hls/${rendition.name}/index.m3u8`,
    });
  }

  artifacts.push({
    key: `${base}/hls/master.m3u8`,
    data: Buffer.from(masterPlaylist(renditions)),
    contentType: "application/vnd.apple.mpegurl",
  });

  const posterPng = join(workDir, "poster.png");
  await extractPoster(input, posterPng, cfg.FFMPEG_PATH, 0.5, filters);
  const poster = await sharp(await readFile(posterPng))
    .resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  artifacts.push({ key: `${base}/poster.jpg`, data: poster, contentType: "image/jpeg" });
  const fingerprint = await imageFingerprint(poster);

  let storyboardKey: string | null = null;
  try {
    const storyboard = join(workDir, "storyboard.jpg");
    await extractStoryboard(input, storyboard, cfg.FFMPEG_PATH);
    artifacts.push({
      key: `${base}/storyboard.jpg`,
      data: await readFile(storyboard),
      contentType: "image/jpeg",
    });
    artifacts.push({
      key: `${base}/storyboard.vtt`,
      data: Buffer.from(storyboardVtt(info.durationMs)),
      contentType: "text/vtt",
    });
    storyboardKey = `${base}/storyboard.jpg`;
  } catch {
    // Very short clips have nothing to tile; a poster is enough.
  }

  return {
    result: {
      width: cropped.width,
      height: cropped.height,
      durationMs: info.durationMs,
      posterKey: `${base}/poster.jpg`,
      hlsMasterKey: `${base}/hls/master.m3u8`,
      storyboardKey,
      ...fingerprint,
      variants,
    },
    artifacts,
  };
}

export async function processMedia(storage: StoragePort, mediaId: string): Promise<string[]> {
  const media = await prisma.mediaAsset.findUnique({ where: { id: mediaId } });
  if (!media) return [];
  if (media.status === "ready") return [];

  await prisma.mediaAsset.update({
    where: { id: mediaId },
    data: { status: "processing", error: null },
  });

  const workDir = await mkdtemp(join(tmpdir(), "lume-media-"));
  const base = `media/${media.ownerId}/${media.id}`;

  try {
    const input = await materialize(storage, media.storageKey, workDir);
    let result: ProcessResult;
    let artifacts: Artifact[];

    if (media.kind === "image") {
      const processed = await processImage(media, input, base);
      result = processed.result;
      artifacts = processed.artifacts;
    } else {
      const processed = await processVideo(media, input, base, workDir);
      result = processed.result;
      artifacts = processed.artifacts;
    }

    for (const artifact of artifacts) {
      await storage.putObject(artifact.key, artifact.data, artifact.contentType);
    }

    await prisma.$transaction(async (tx) => {
      await tx.mediaVariant.deleteMany({ where: { mediaId } });
      await tx.mediaAsset.update({
        where: { id: mediaId },
        data: {
          status: "ready",
          width: result.width,
          height: result.height,
          durationMs: result.durationMs,
          posterKey: result.posterKey,
          hlsMasterKey: result.hlsMasterKey,
          storyboardKey: result.storyboardKey,
          thumbhash: result.thumbhash,
          dominantColor: result.dominantColor,
          error: null,
          variants: {
            create: result.variants.map((variant) => ({
              name: variant.name,
              width: variant.width,
              height: variant.height,
              bitrateKbps: variant.bitrateKbps,
              playlistKey: variant.playlistKey,
            })),
          },
        },
      });
    });

    return await settlePosts(mediaId);
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "processing failed";
    await prisma.mediaAsset.update({
      where: { id: mediaId },
      data: { status: "failed", error: message },
    });
    const links = await prisma.postMedia.findMany({ where: { mediaId }, select: { postId: true } });
    await prisma.post.updateMany({
      where: { id: { in: links.map((link) => link.postId) }, state: "processing" },
      data: { state: "failed" },
    });
    throw error;
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

export async function settlePosts(mediaId: string): Promise<string[]> {
  const links = await prisma.postMedia.findMany({ where: { mediaId }, select: { postId: true } });
  const ready: string[] = [];

  for (const link of links) {
    const post = await prisma.post.findUnique({
      where: { id: link.postId },
      select: { state: true, media: { select: { media: { select: { status: true } } } } },
    });
    if (post?.state !== "processing") continue;
    if (post.media.every(({ media }) => media.status === "ready")) {
      await prisma.post.update({ where: { id: link.postId }, data: { state: "ready" } });
      ready.push(link.postId);
    }
  }
  return ready;
}

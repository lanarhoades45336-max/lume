import type { MediaAsset, Post } from "@lume/shared";
import { api } from "@/lib/client";
import { canvasToBlob, renderComposition } from "@/lib/media/render";
import type { DraftInput } from "./drafts";

type Session = {
  uploadId: string;
  mediaId: string;
  partSize: number;
  partCount: number;
};

export type PublishUpdate =
  { phase: "uploading"; progress: number } | { phase: "finishing" } | { phase: "processing" };

function probeVideo(file: Blob): Promise<{ durationMs: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve({
        durationMs: Math.round(video.duration * 1000),
        width: video.videoWidth,
        height: video.videoHeight,
      });
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That video could not be read."));
    };
    video.src = url;
  });
}

function putPart(url: string, blob: Blob, onProgress: (loaded: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("content-type", "application/octet-stream");
    request.upload.onprogress = (event) => onProgress(event.loaded);
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error(`part failed (${request.status})`));
    request.onerror = () => reject(new Error("Network error while uploading"));
    request.send(blob);
  });
}

async function prepareImage(file: Blob, draft: DraftInput): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = renderComposition(image, draft.compose, 1600);
    return await canvasToBlob(canvas, "image/jpeg", 0.92);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function publishDraft(
  draft: DraftInput,
  onUpdate: (update: PublishUpdate) => void = () => undefined,
): Promise<Post> {
  if (!draft.file) throw new Error("This draft has no file attached.");

  let payload: { blob: Blob; mime: string; width: number; height: number; durationMs?: number };
  if (draft.kind === "video") {
    const meta = await probeVideo(draft.file);
    payload = {
      blob: draft.file,
      mime: draft.fileType || "video/mp4",
      width: meta.width,
      height: meta.height,
      durationMs: meta.durationMs,
    };
  } else {
    const blob = await prepareImage(draft.file, draft);
    const image = new Image();
    const url = URL.createObjectURL(blob);
    try {
      image.src = url;
      await image.decode();
      payload = {
        blob,
        mime: "image/jpeg",
        width: image.naturalWidth,
        height: image.naturalHeight,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const session = await api<Session>("/v1/media/uploads", {
    method: "POST",
    body: JSON.stringify({
      kind: draft.kind,
      mime: payload.mime,
      bytes: payload.blob.size,
      durationMs: payload.durationMs,
      width: payload.width,
      height: payload.height,
      compose: draft.kind === "video" ? draft.compose : undefined,
    }),
  });

  let uploaded = 0;
  for (let part = 1; part <= session.partCount; part += 1) {
    const start = (part - 1) * session.partSize;
    const blob = payload.blob.slice(start, Math.min(start + session.partSize, payload.blob.size));
    const base = uploaded;
    await putPart(
      `/api/proxy/v1/media/uploads/${session.uploadId}/parts/${part}`,
      blob,
      (loaded) => {
        onUpdate({
          phase: "uploading",
          progress: Math.round(((base + loaded) / payload.blob.size) * 100),
        });
      },
    );
    uploaded += blob.size;
    onUpdate({ phase: "uploading", progress: Math.round((uploaded / payload.blob.size) * 100) });
  }

  onUpdate({ phase: "finishing" });
  await api<MediaAsset>(`/v1/media/uploads/${session.uploadId}/complete`, {
    method: "POST",
    body: "{}",
  });

  const post = await api<Post>("/v1/posts", {
    method: "POST",
    headers: { "idempotency-key": draft.idempotencyKey ?? crypto.randomUUID() },
    body: JSON.stringify({ caption: draft.caption.trim(), mediaIds: [session.mediaId] }),
  });

  onUpdate({ phase: "processing" });
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const media = await api<MediaAsset>(`/v1/media/${session.mediaId}`);
    if (media.status === "ready") break;
    if (media.status === "failed") throw new Error("Processing failed. Try a different file.");
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  return post;
}

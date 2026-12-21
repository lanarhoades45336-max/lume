"use client";

import type { MediaAsset, Post } from "@lume/shared";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Composer } from "@/components/compose/Composer";
import { api } from "@/lib/client";
import { canvasToBlob, renderComposition } from "@/lib/media/render";
import { DEFAULT_COMPOSE, type ComposeState } from "@/lib/media/types";

type Session = {
  uploadId: string;
  mediaId: string;
  partSize: number;
  partCount: number;
  partUrls: string[];
};

type Phase = "idle" | "uploading" | "finishing" | "processing" | "error";

const MAX_IMAGE = 20 * 1024 * 1024;
const MAX_VIDEO = 512 * 1024 * 1024;

function probeVideo(file: File): Promise<{ durationMs: number; width: number; height: number }> {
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

function probeImage(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That image could not be read."));
    };
    image.src = url;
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

export function Uploader() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [kind, setKind] = useState<"image" | "video">("image");
  const [caption, setCaption] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [compose, setCompose] = useState<ComposeState>(DEFAULT_COMPOSE);
  const [videoPlaying, setVideoPlaying] = useState(false);

  function choose(next: File | null): void {
    if (!next) return;
    const isVideo = next.type.startsWith("video/");
    if (!next.type.startsWith("image/") && !isVideo) {
      setError("Pick an image or a video.");
      return;
    }
    if (isVideo && next.size > MAX_VIDEO) {
      setError("Videos are limited to 512 MB.");
      return;
    }
    if (!isVideo && next.size > MAX_IMAGE) {
      setError("Images are limited to 20 MB.");
      return;
    }
    setError(null);
    setPhase("idle");
    setProgress(0);
    setFile(next);
    setKind(isVideo ? "video" : "image");
    setCompose(DEFAULT_COMPOSE);
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(next);
    });
  }

  async function publish(): Promise<void> {
    if (!file || !preview) return;
    setError(null);
    try {
      let payload: { blob: Blob; mime: string; width: number; height: number; durationMs?: number };
      if (kind === "video") {
        const meta = await probeVideo(file);
        payload = { blob: file, mime: file.type, width: meta.width, height: meta.height, durationMs: meta.durationMs };
      } else {
        const image = new Image();
        image.src = preview;
        await image.decode();
        const canvas = renderComposition(image, compose, 1600);
        const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
        payload = { blob, mime: "image/jpeg", width: canvas.width, height: canvas.height };
      }

      const session = await api<Session>("/v1/media/uploads", {
        method: "POST",
        body: JSON.stringify({
          kind,
          mime: payload.mime,
          bytes: payload.blob.size,
          durationMs: payload.durationMs,
          width: payload.width,
          height: payload.height,
          compose: kind === "video" ? compose : undefined,
        }),
      });

      setPhase("uploading");
      let uploaded = 0;
      for (let part = 1; part <= session.partCount; part += 1) {
        const start = (part - 1) * session.partSize;
        const blob = payload.blob.slice(start, Math.min(start + session.partSize, payload.blob.size));
        const base = uploaded;
        await putPart(
          `/api/proxy/v1/media/uploads/${session.uploadId}/parts/${part}`,
          blob,
          (loaded) => {
            setProgress(Math.round(((base + loaded) / payload.blob.size) * 100));
          },
        );
        uploaded += blob.size;
        setProgress(Math.round((uploaded / payload.blob.size) * 100));
      }

      setPhase("finishing");
      await api<MediaAsset>(`/v1/media/uploads/${session.uploadId}/complete`, {
        method: "POST",
        body: "{}",
      });

      const post = await api<Post>("/v1/posts", {
        method: "POST",
        body: JSON.stringify({ caption: caption.trim(), mediaIds: [session.mediaId] }),
      });

      setPhase("processing");
      for (let attempt = 0; attempt < 90; attempt += 1) {
        const media = await api<MediaAsset>(`/v1/media/${session.mediaId}`);
        if (media.status === "ready") break;
        if (media.status === "failed") throw new Error("Processing failed. Try a different file.");
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }

      router.push(`/p/${post.id}`);
      router.refresh();
    } catch (cause) {
      setPhase("error");
      setError(cause instanceof Error ? cause.message : "Upload failed");
    }
  }

  const busy = phase === "uploading" || phase === "finishing" || phase === "processing";

  return (
    <div className="form">
      <div
        className="drop"
        role="group"
        aria-label="Upload drop zone"
        data-over={dragging}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          choose(event.dataTransfer.files[0] ?? null);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*,video/*"
          hidden
          onChange={(event) => choose(event.target.files?.[0] ?? null)}
        />
        <strong>{file ? file.name : "Drop a photo or video"}</strong>
        <button
          className="btn"
          type="button"
          data-variant="ghost"
          onClick={(event) => {
            event.stopPropagation();
            inputRef.current?.click();
          }}
        >
          Choose a file
        </button>
        <span className="muted">
          {file
            ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
            : "or click to browse. Images up to 20 MB, videos up to 512 MB and 60s."}
        </span>
      </div>

      {preview ? (
        <Composer
          src={preview}
          kind={kind}
          state={compose}
          onChange={setCompose}
          duck={videoPlaying}
          onVideoPlayback={setVideoPlaying}
        />
      ) : null}

      <label className="field">
        <span>Caption</span>
        <textarea
          className="textarea"
          value={caption}
          maxLength={2200}
          onChange={(event) => setCaption(event.target.value)}
          placeholder="Tell the story behind this frame. #hashtags welcome."
        />
      </label>

      {busy || phase === "error" ? (
        <div className="form">
          <div
            className="progress"
            role="progressbar"
            aria-label="Upload progress"
            aria-valuenow={phase === "processing" ? 100 : progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <span style={{ width: `${phase === "processing" ? 100 : progress}%` }} />
          </div>
          <span className="muted">
            {phase === "uploading" ? `Uploading ${progress}%` : null}
            {phase === "finishing" ? "Assembling parts…" : null}
            {phase === "processing"
              ? "Transcoding to HLS. This usually takes a few seconds…"
              : null}
            {phase === "error" ? "Something went wrong." : null}
          </span>
        </div>
      ) : null}

      {error ? <p className="form-error">{error}</p> : null}

      <div className="row">
        <button className="btn" type="button" onClick={publish} disabled={!file || busy}>
          {busy ? "Working…" : "Publish"}
        </button>
        {file && !busy ? (
          <button
            type="button"
            className="btn"
            data-variant="ghost"
            onClick={() => {
              setFile(null);
              setPreview((current) => {
                if (current) URL.revokeObjectURL(current);
                return null;
              });
              setProgress(0);
              setPhase("idle");
            }}
          >
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}

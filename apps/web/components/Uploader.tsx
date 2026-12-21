"use client";

import { Button, FormError, ProgressBar, Textarea } from "@lume/ui";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Composer } from "@/components/compose/Composer";
import { prependPost } from "@/lib/feed-store";
import { type ComposeState, DEFAULT_COMPOSE } from "@/lib/media/types";
import {
  type DraftInput,
  deleteDraft,
  loadDraft,
  queueDraft,
  saveDraft,
} from "@/lib/offline/drafts";
import { publishDraft } from "@/lib/offline/publish";
import { flushOutbox, listenForSync, requestBackgroundSync } from "@/lib/offline/sync";

type Phase = "idle" | "queued" | "uploading" | "finishing" | "processing" | "error";
type DraftState = "idle" | "saving" | "saved" | "empty";

const MAX_IMAGE = 20 * 1024 * 1024;
const MAX_VIDEO = 512 * 1024 * 1024;

export function Uploader() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const flushing = useRef(false);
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
  const [hydrated, setHydrated] = useState(false);
  const [draftState, setDraftState] = useState<DraftState>("idle");
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const draft = useMemo<DraftInput>(
    () => ({
      caption,
      kind,
      fileName: file?.name ?? "",
      fileType: file?.type ?? "",
      file: file ?? null,
      compose,
      idempotencyKey,
    }),
    [caption, kind, file, compose, idempotencyKey],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const draft = await loadDraft();
      if (cancelled) return;
      if (draft) {
        setCaption(draft.caption);
        setCompose(draft.compose ?? DEFAULT_COMPOSE);
        setKind(draft.kind);
        if (draft.idempotencyKey) setIdempotencyKey(draft.idempotencyKey);
        if (draft.file) {
          const restored = new File([draft.file], draft.fileName || "draft", {
            type: draft.fileType || draft.file.type,
          });
          setFile(restored);
          setPreview(URL.createObjectURL(restored));
        }
        setDraftState("saved");
      } else {
        setDraftState("empty");
      }
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      if (!file && !caption.trim()) {
        void deleteDraft();
        setDraftState("empty");
        return;
      }
      setDraftState("saving");
      void saveDraft(draft).then(() => setDraftState("saved"));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [hydrated, draft, file, caption]);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      const posts = await flushOutbox((update) => {
        setPhase(update.phase);
        if (update.phase === "uploading") setProgress(update.progress);
      });
      const post = posts[0];
      if (post) {
        prependPost(post);
        setDraftState("empty");
        setPhase("processing");
        router.push(`/p/${post.id}`);
        router.refresh();
      }
    } catch (cause) {
      setPhase("queued");
      setError(cause instanceof Error ? cause.message : "Could not publish the queued draft.");
    } finally {
      flushing.current = false;
    }
  }, [router]);

  useEffect(() => {
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    const stopListening = listenForSync(() => void flush());
    void flush();
    return () => {
      window.removeEventListener("online", onOnline);
      stopListening();
    };
  }, [flush]);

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
    setIdempotencyKey(crypto.randomUUID());
    setDraftState("saving");
    setPreview((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(next);
    });
  }

  async function publish(): Promise<void> {
    if (!file || !preview) return;
    setError(null);
    if (!navigator.onLine) {
      await saveDraft(draft);
      await queueDraft(draft);
      await requestBackgroundSync();
      setDraftState("saved");
      setPhase("queued");
      return;
    }

    try {
      setPhase("uploading");
      const post = await publishDraft(draft, (update) => {
        setPhase(update.phase);
        if (update.phase === "uploading") setProgress(update.progress);
      });
      await deleteDraft();
      setDraftState("empty");
      prependPost(post);
      setPhase("processing");
      router.push(`/p/${post.id}`);
      router.refresh();
    } catch (cause) {
      setPhase("error");
      setError(cause instanceof Error ? cause.message : "Upload failed");
    }
  }

  const busy = phase === "uploading" || phase === "finishing" || phase === "processing";

  return (
    <div className="form" data-composer="upload" data-phase={phase} data-draft-state={draftState}>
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
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          data-camera-input
          onChange={(event) => choose(event.target.files?.[0] ?? null)}
        />
        <strong>{file ? file.name : "Drop a photo or video"}</strong>
        <div className="row">
          <Button
            type="button"
            variant="ghost"
            className="btn"
            onClick={(event) => {
              event.stopPropagation();
              inputRef.current?.click();
            }}
          >
            Choose a file
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="btn"
            onClick={(event) => {
              event.stopPropagation();
              cameraRef.current?.click();
            }}
          >
            Take a photo
          </Button>
        </div>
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

      <Textarea
        label="Caption"
        value={caption}
        maxLength={2200}
        onChange={(event) => setCaption(event.target.value)}
        placeholder="Tell the story behind this frame. #hashtags welcome."
      />

      <span className="muted draft-status" aria-live="polite">
        {draftState === "saving"
          ? "Saving draft on this device…"
          : draftState === "saved"
            ? "Draft saved on this device."
            : draftState === "empty"
              ? "Drafts autosave after 800 ms."
              : null}
      </span>

      {busy || phase === "error" || phase === "queued" ? (
        <div className="form">
          <ProgressBar
            label="Upload progress"
            value={phase === "processing" ? 100 : progress}
            max={100}
          />
          <span className="muted">
            {phase === "queued"
              ? "Queued — we will publish it as soon as you reconnect."
              : phase === "uploading"
                ? `Uploading ${progress}%`
                : phase === "finishing"
                  ? "Assembling parts…"
                  : phase === "processing"
                    ? "Transcoding to HLS. This usually takes a few seconds…"
                    : "Something went wrong."}
          </span>
        </div>
      ) : null}

      {error ? <FormError>{error}</FormError> : null}

      <div className="row">
        <Button
          type="button"
          onClick={() => void publish()}
          loading={busy}
          disabled={!file || phase === "queued"}
        >
          Publish
        </Button>
        {file && !busy ? (
          <Button
            type="button"
            variant="ghost"
            className="btn"
            onClick={() => {
              setFile(null);
              setPreview((current) => {
                if (current) URL.revokeObjectURL(current);
                return null;
              });
              setProgress(0);
              setPhase("idle");
              setDraftState("empty");
              void deleteDraft();
            }}
          >
            Clear
          </Button>
        ) : null}
      </div>
    </div>
  );
}

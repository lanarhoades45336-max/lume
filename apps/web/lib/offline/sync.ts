import type { Post } from "@lume/shared";
import { clearQueuedDraft, deleteDraft, readQueuedDraft } from "./drafts";
import { type PublishUpdate, publishDraft } from "./publish";

let flushing: Promise<Post[]> | null = null;

/** Publishes the queued draft once, leaving it in place if the network drops again. */
export function flushOutbox(onUpdate?: (update: PublishUpdate) => void): Promise<Post[]> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return Promise.resolve([]);
  if (flushing) return flushing;
  flushing = (async () => {
    const draft = await readQueuedDraft();
    if (!draft) return [];
    const post = await publishDraft(draft, onUpdate);
    await clearQueuedDraft();
    await deleteDraft();
    return [post];
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

export async function requestBackgroundSync(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.ready;
    const sync = (
      registration as ServiceWorkerRegistration & {
        sync?: { register: (tag: string) => Promise<void> };
      }
    ).sync;
    await sync?.register("lume-publish");
  } catch {
    // Background Sync is optional; the online listener still flushes the queue.
  }
}

export function listenForSync(onFlush: () => void): () => void {
  if (!("serviceWorker" in navigator)) return () => undefined;
  const handler = (event: MessageEvent) => {
    if (event.data?.type === "flush-outbox") onFlush();
  };
  navigator.serviceWorker.addEventListener("message", handler);
  return () => navigator.serviceWorker.removeEventListener("message", handler);
}

import type { ComposeState } from "@/lib/media/types";

export type Draft = DraftInput & { version: 1; updatedAt: number };

export type DraftInput = {
  caption: string;
  kind: "image" | "video";
  fileName: string;
  fileType: string;
  file: Blob | null;
  compose: ComposeState;
  idempotencyKey?: string;
};

const DB_NAME = "lume";
const DB_VERSION = 1;
const DRAFTS = "drafts";
const OUTBOX = "outbox";
const DRAFT_KEY = "compose";
const OUTBOX_KEY = "publish";

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DRAFTS)) db.createObjectStore(DRAFTS);
      if (!db.objectStoreNames.contains(OUTBOX)) db.createObjectStore(OUTBOX);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

async function read<T>(store: string, key: string): Promise<T | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    const request = db.transaction(store, "readonly").objectStore(store).get(key);
    request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
    request.onerror = () => resolve(null);
  });
}

async function write(store: string, key: string, value: unknown): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const transaction = db.transaction(store, "readwrite");
    transaction.objectStore(store).put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
    transaction.onabort = () => resolve();
  });
}

async function remove(store: string, key: string): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const transaction = db.transaction(store, "readwrite");
    transaction.objectStore(store).delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
    transaction.onabort = () => resolve();
  });
}

export function saveDraft(draft: DraftInput): Promise<void> {
  return write(DRAFTS, DRAFT_KEY, { ...draft, version: 1, updatedAt: Date.now() } satisfies Draft);
}

export function loadDraft(): Promise<Draft | null> {
  return read<Draft>(DRAFTS, DRAFT_KEY);
}

export function deleteDraft(): Promise<void> {
  return remove(DRAFTS, DRAFT_KEY);
}

export function queueDraft(draft: DraftInput): Promise<void> {
  return write(OUTBOX, OUTBOX_KEY, { ...draft, version: 1, updatedAt: Date.now() } satisfies Draft);
}

export function readQueuedDraft(): Promise<Draft | null> {
  return read<Draft>(OUTBOX, OUTBOX_KEY);
}

export function clearQueuedDraft(): Promise<void> {
  return remove(OUTBOX, OUTBOX_KEY);
}

export const POST_STATES = [
  "draft",
  "uploading",
  "processing",
  "ready",
  "failed",
  "deleted",
] as const;
export type PostState = (typeof POST_STATES)[number];

const TRANSITIONS: Record<PostState, readonly PostState[]> = {
  draft: ["uploading", "deleted"],
  uploading: ["processing", "failed", "deleted"],
  processing: ["ready", "failed", "deleted"],
  ready: ["deleted"],
  failed: ["uploading", "deleted"],
  deleted: [],
};

export function canTransition(from: PostState, to: PostState): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: PostState, to: PostState): void {
  if (!canTransition(from, to)) throw new Error(`illegal post transition ${from} -> ${to}`);
}

export function isVisible(state: PostState): boolean {
  return state === "ready";
}

export function isPending(state: PostState): boolean {
  return state === "uploading" || state === "processing";
}

/** A post is only publishable once its media is ready; images skip processing. */
export function publishTarget(kind: "image" | "video", mediaReady: boolean): PostState {
  if (mediaReady) return "ready";
  return kind === "image" ? "ready" : "processing";
}

"use client";

import type { Post } from "@lume/shared";
import { useCallback, useRef, useState } from "react";
import { api } from "@/lib/client";

let pendingPosts: Post[] = [];
const listeners = new Set<() => void>();

/** Keeps a freshly published post in memory until the feed mounts, so it appears before the network round-trip. */
export function prependPost(post: Post): void {
  pendingPosts = [post, ...pendingPosts.filter((item) => item.id !== post.id)];
  for (const listener of listeners) listener();
}

export function takePendingPosts(): Post[] {
  const posts = pendingPosts;
  pendingPosts = [];
  return posts;
}

export function subscribeToFeed(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function mergePosts(current: Post[], incoming: Post[]): Post[] {
  const seen = new Set(current.map((post) => post.id));
  return [...current, ...incoming.filter((post) => !seen.has(post.id))];
}

type LikeState = { liked: boolean; count: number; pending: boolean };

export function useLike(post: Post, signedIn: boolean) {
  const [state, setState] = useState<LikeState>({
    liked: post.likedByMe,
    count: post.likeCount,
    pending: false,
  });
  const inFlight = useRef(false);

  const toggle = useCallback(async (): Promise<void> => {
    if (!signedIn) {
      window.location.href = "/login";
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    const next = !state.liked;
    setState((current) => ({
      liked: next,
      count: Math.max(0, current.count + (next ? 1 : -1)),
      pending: true,
    }));
    try {
      const result = await api<{ likeCount: number; liked: boolean }>(`/v1/posts/${post.id}/like`, {
        method: next ? "POST" : "DELETE",
      });
      setState({ liked: result.liked, count: result.likeCount, pending: false });
    } catch {
      setState((current) => ({
        liked: !next,
        count: Math.max(0, current.count + (next ? -1 : 1)),
        pending: false,
      }));
    } finally {
      inFlight.current = false;
    }
  }, [post.id, signedIn, state.liked]);

  /** A double tap only ever adds a like; tapping again never removes one. */
  const likeOnce = useCallback(async (): Promise<boolean> => {
    if (state.liked || inFlight.current) return false;
    await toggle();
    return true;
  }, [state.liked, toggle]);

  return { ...state, toggle, likeOnce };
}

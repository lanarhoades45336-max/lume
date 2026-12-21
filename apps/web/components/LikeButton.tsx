"use client";

import { useState, useTransition } from "react";
import { api } from "@/lib/client";
import { compact } from "@/lib/format";
import { HeartIcon } from "./icons";

type Props = { postId: string; initialLiked: boolean; initialCount: number; signedIn: boolean };

export function LikeButton({ postId, initialLiked, initialCount, signedIn }: Props) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [pending, startTransition] = useTransition();

  function toggle(): void {
    if (!signedIn) {
      window.location.href = "/login";
      return;
    }
    const next = !liked;
    setLiked(next);
    setCount((value) => Math.max(0, value + (next ? 1 : -1)));
    startTransition(async () => {
      try {
        const result = await api<{ likeCount: number; liked: boolean }>(
          `/v1/posts/${postId}/like`,
          {
            method: next ? "POST" : "DELETE",
          },
        );
        setCount(result.likeCount);
        setLiked(result.liked);
      } catch {
        setLiked(!next);
        setCount((value) => Math.max(0, value + (next ? -1 : 1)));
      }
    });
  }

  return (
    <button
      type="button"
      className="action"
      data-liked={liked}
      onClick={toggle}
      aria-pressed={liked}
      disabled={pending}
    >
      <HeartIcon filled={liked} />
      <span>{compact(count)}</span>
    </button>
  );
}

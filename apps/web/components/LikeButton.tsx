"use client";

import { compact } from "@/lib/format";
import { HeartIcon } from "./icons";

type Props = {
  liked: boolean;
  count: number;
  pending: boolean;
  signedIn: boolean;
  onToggle: () => void;
};

export function LikeButton({ liked, count, pending, signedIn, onToggle }: Props) {
  return (
    <button
      type="button"
      className="action"
      data-liked={liked}
      data-like-count={count}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      aria-pressed={liked}
      aria-label={`${liked ? "Unlike" : "Like"} post, ${count} likes`}
      disabled={pending}
      title={signedIn ? undefined : "Sign in to like"}
    >
      <HeartIcon filled={liked} />
      <span>{compact(count)}</span>
    </button>
  );
}

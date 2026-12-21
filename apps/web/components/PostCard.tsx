"use client";

import { durations } from "@lume/motion";
import type { Post } from "@lume/shared";
import { Avatar, Badge } from "@lume/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useLike } from "@/lib/feed-store";
import { compact, duration, timeAgo } from "@/lib/format";
import { LikeBurst } from "./feed/LikeBurst";
import { CommentIcon } from "./icons";
import { LikeButton } from "./LikeButton";
import { VideoPlayer } from "./VideoPlayer";

function shape(post: Post): "tall" | "wide" | "square" {
  const media = post.media[0];
  if (!media?.width || !media.height) return "tall";
  const ratio = media.width / media.height;
  if (ratio > 1.2) return "wide";
  if (ratio > 0.9) return "square";
  return "tall";
}

export function PostCard({
  post,
  signedIn,
  priority = false,
}: {
  post: Post;
  signedIn: boolean;
  priority?: boolean;
}) {
  const media = post.media[0];
  const hashtags = new Set(post.hashtags);
  const router = useRouter();
  const like = useLike(post, signedIn);
  const [burst, setBurst] = useState(0);
  const navigation = useRef<number | null>(null);

  function openPost(): void {
    navigation.current = window.setTimeout(() => router.push(`/p/${post.id}`), 220);
  }

  async function doubleTap(): Promise<void> {
    if (navigation.current !== null) window.clearTimeout(navigation.current);
    navigation.current = null;
    if (await like.likeOnce()) setBurst((value) => value + 1);
  }

  return (
    <article
      className="card post"
      data-post-id={post.id}
      data-transition="fade-scale"
      style={{ animationDuration: `${durations.slow}ms` }}
    >
      <header className="post-head">
        <Link href={`/u/${post.author.handle}`}>
          <Avatar src={post.author.avatarUrl} name={post.author.displayName} size="sm" />
        </Link>
        <div className="post-author">
          <Link href={`/u/${post.author.handle}`}>
            <strong>{post.author.displayName}</strong>
          </Link>
          <span className="post-time">
            @{post.author.handle} ·{" "}
            <time dateTime={post.createdAt} suppressHydrationWarning>
              {timeAgo(post.createdAt)}
            </time>
          </span>
        </div>
      </header>

      {media ? (
        <fieldset
          className="post-media"
          data-shape={shape(post)}
          aria-label="Post media. Double tap to like."
          onDoubleClick={() => void doubleTap()}
        >
          {media.kind === "video" && media.status === "ready" && media.hlsUrl ? (
            <VideoPlayer
              src={media.hlsUrl}
              poster={media.posterUrl}
              label={post.caption.slice(0, 80) || "Video post"}
            />
          ) : media.posterUrl ? (
            <Link
              href={`/p/${post.id}`}
              aria-label={`Open post by ${post.author.displayName}`}
              onClick={(event) => {
                event.preventDefault();
                openPost();
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={media.posterUrl}
                alt={post.caption.slice(0, 120)}
                loading={priority ? "eager" : "lazy"}
                style={{ background: media.dominantColor ?? undefined }}
              />
            </Link>
          ) : (
            <div className="notice" style={{ margin: 16 }}>
              {media.status === "failed"
                ? "Processing failed for this upload."
                : "Processing media…"}
            </div>
          )}
          <LikeBurst seed={burst} />
          {media.kind === "video" && media.durationMs ? (
            <Badge className="video-badge">{duration(media.durationMs)}</Badge>
          ) : null}
        </fieldset>
      ) : null}

      <div className="post-body">
        <div className="actions">
          <LikeButton
            liked={like.liked}
            count={like.count}
            pending={like.pending}
            signedIn={signedIn}
            onToggle={() => void like.toggle()}
          />
          <Link className="action" href={`/p/${post.id}#comments`}>
            <CommentIcon />
            <span>{compact(post.commentCount)}</span>
          </Link>
        </div>
        <p className="caption">
          {post.caption.split(/(\s+)/).map((chunk, index) =>
            chunk.startsWith("#") && hashtags.has(chunk.slice(1).toLowerCase()) ? (
              <Link
                key={`${chunk}-${index}`}
                href={`/explore?q=${encodeURIComponent(chunk)}`}
                className="hashtag"
              >
                {chunk}
              </Link>
            ) : (
              <span key={`${chunk}-${index}`}>{chunk}</span>
            ),
          )}
        </p>
      </div>
    </article>
  );
}

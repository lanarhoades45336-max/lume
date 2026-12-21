import type { Post } from "@lume/shared";
import Link from "next/link";
import { compact, duration, timeAgo } from "@/lib/format";
import { Avatar } from "./Avatar";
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

  return (
    <article className="card post">
      <header className="post-head">
        <Link href={`/u/${post.author.handle}`} aria-label={`${post.author.displayName} profile`}>
          <Avatar user={post.author} />
        </Link>
        <div className="post-author">
          <Link href={`/u/${post.author.handle}`}>
            <strong>{post.author.displayName}</strong>
          </Link>
          <span className="post-time">
            @{post.author.handle} · <time dateTime={post.createdAt}>{timeAgo(post.createdAt)}</time>
          </span>
        </div>
      </header>

      {media ? (
        <div className="post-media" data-shape={shape(post)}>
          {media.kind === "video" && media.status === "ready" && media.hlsUrl ? (
            <VideoPlayer
              src={media.hlsUrl}
              poster={media.posterUrl}
              label={post.caption.slice(0, 80) || "Video post"}
            />
          ) : media.posterUrl ? (
            <Link href={`/p/${post.id}`}>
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
          {media.kind === "video" && media.durationMs ? (
            <span className="video-badge">{duration(media.durationMs)}</span>
          ) : null}
        </div>
      ) : null}

      <div className="post-body">
        <div className="actions">
          <LikeButton
            postId={post.id}
            initialLiked={post.likedByMe}
            initialCount={post.likeCount}
            signedIn={signedIn}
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

import type { Page, Post } from "@lume/shared";
import Link from "next/link";
import { PostCard } from "@/components/PostCard";
import { apiGet } from "@/lib/server-api";
import { readAccessToken } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const token = await readAccessToken();
  const feed = await apiGet<Page<Post>>("/v1/feed?limit=20", token);

  return (
    <div className="feed">
      <header className="page-head">
        <div>
          <p className="page-kicker">Latest</p>
          <h1 className="page-title">Your feed</h1>
        </div>
        {token ? (
          <Link className="btn" href="/upload">
            Share a moment
          </Link>
        ) : (
          <Link className="btn" href="/register">
            Join Lume
          </Link>
        )}
      </header>

      {!feed.ok ? (
        <div className="notice" data-tone="danger">
          {feed.message}
        </div>
      ) : feed.data.items.length === 0 ? (
        <div className="notice">Nothing here yet. Be the first to post.</div>
      ) : (
        feed.data.items.map((post, index) => (
          <PostCard key={post.id} post={post} signedIn={Boolean(token)} priority={index === 0} />
        ))
      )}
    </div>
  );
}

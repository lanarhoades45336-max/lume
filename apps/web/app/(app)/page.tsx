import type { Page, Post } from "@lume/shared";
import { LinkButton } from "@lume/ui";
import { FeedList } from "@/components/feed/FeedList";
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
          <LinkButton href="/upload" className="btn">
            Share a moment
          </LinkButton>
        ) : (
          <LinkButton href="/register" className="btn">
            Join Lume
          </LinkButton>
        )}
      </header>

      {!feed.ok ? (
        <div className="notice" data-tone="danger">
          {feed.message}
        </div>
      ) : feed.data.items.length === 0 ? (
        <div className="notice">Nothing here yet. Be the first to post.</div>
      ) : (
        <FeedList initialPage={feed.data} signedIn={Boolean(token)} />
      )}
    </div>
  );
}

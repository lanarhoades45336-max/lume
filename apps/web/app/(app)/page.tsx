import type { Page, Post } from "@lume/shared";
import { LinkButton } from "@lume/ui";
import { CaptureGestures } from "@/components/feed/CaptureGestures";
import { FeedList } from "@/components/feed/FeedList";
import { ThemeToggle } from "@/components/ThemeToggle";
import { apiGet } from "@/lib/server-api";
import { readAccessToken } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const token = await readAccessToken();
  const feed = await apiGet<Page<Post>>("/v1/feed?limit=20", token);

  return (
    <div className="feed feed-page">
      <header className="page-head">
        <div>
          <p className="page-kicker">Latest</p>
          <h1 className="page-title">Your feed</h1>
        </div>
        <div className="page-actions">
          <ThemeToggle />
          {token ? (
            <LinkButton href="/upload" className="btn">
              Share a moment
            </LinkButton>
          ) : (
            <LinkButton href="/welcome" className="btn">
              Join Lume
            </LinkButton>
          )}
        </div>
      </header>

      {!feed.ok ? (
        <div className="notice" data-tone="danger">
          {feed.message}
        </div>
      ) : feed.data.items.length === 0 ? (
        <div className="notice">Nothing here yet. Be the first to post.</div>
      ) : (
        <CaptureGestures>
          <FeedList initialPage={feed.data} signedIn={Boolean(token)} />
        </CaptureGestures>
      )}
    </div>
  );
}

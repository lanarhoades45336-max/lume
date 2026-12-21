import type { Page, Post, UserSummary } from "@lume/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { SearchBox } from "@/components/SearchBox";
import { ThemeToggle } from "@/components/ThemeToggle";
import { compact } from "@/lib/format";
import { apiGet } from "@/lib/server-api";
import { readAccessToken } from "@/lib/session";

export const metadata: Metadata = { title: "Explore" };
export const dynamic = "force-dynamic";

type SearchResponse = { posts: Post[]; users: UserSummary[] };

function tiles(posts: Post[]) {
  return (
    <div className="grid">
      {posts.map((post) => {
        const media = post.media[0];
        return (
          <Link
            key={post.id}
            href={`/p/${post.id}`}
            className="tile"
            aria-label={post.caption.slice(0, 60)}
          >
            {media?.posterUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={media.posterUrl} alt={post.caption.slice(0, 80)} loading="lazy" />
            ) : (
              <span className="notice" style={{ margin: 10 }}>
                {media?.status === "processing" ? "Processing…" : "No preview"}
              </span>
            )}
            {media?.kind === "video" ? <span className="tile-badge">Video</span> : null}
          </Link>
        );
      })}
    </div>
  );
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const token = await readAccessToken();
  const term = q?.trim() ?? "";

  if (term) {
    const result = await apiGet<SearchResponse>(
      `/v1/search?q=${encodeURIComponent(term)}&limit=24`,
      token,
    );
    return (
      <div>
        <header className="page-head">
          <div>
            <p className="page-kicker">Search</p>
            <h1 className="page-title">“{term}”</h1>
          </div>
        </header>
        <SearchBox initial={term} />
        {!result.ok ? (
          <div className="notice" data-tone="danger" style={{ marginTop: 20 }}>
            {result.message}
          </div>
        ) : (
          <>
            {result.data.users.length > 0 ? (
              <section>
                <h2 className="section-title">People</h2>
                <div className="row">
                  {result.data.users.map((user) => (
                    <Link key={user.id} href={`/u/${user.handle}`} className="chip">
                      <Avatar user={user} />
                      <span>
                        {user.displayName} <span className="muted">@{user.handle}</span>
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}
            <section>
              <h2 className="section-title">Posts</h2>
              {result.data.posts.length === 0 ? (
                <div className="notice">No posts matched.</div>
              ) : (
                tiles(result.data.posts)
              )}
            </section>
          </>
        )}
      </div>
    );
  }

  const feed = await apiGet<Page<Post>>("/v1/feed?limit=30", token);
  return (
    <div>
      <header className="page-head">
        <div>
          <p className="page-kicker">Discover</p>
          <h1 className="page-title">Explore</h1>
        </div>
        <div className="page-actions">
          <span className="muted" style={{ fontSize: 13 }}>
            {feed.ok ? `${compact(feed.data.items.length)} recent posts` : null}
          </span>
          <ThemeToggle />
        </div>
      </header>
      <SearchBox />
      <div style={{ marginTop: 20 }}>
        {!feed.ok ? (
          <div className="notice" data-tone="danger">
            {feed.message}
          </div>
        ) : feed.data.items.length === 0 ? (
          <div className="notice">Nothing to explore yet.</div>
        ) : (
          tiles(feed.data.items)
        )}
      </div>
    </div>
  );
}

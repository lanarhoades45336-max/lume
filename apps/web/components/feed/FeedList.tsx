"use client";

import type { Page, Post } from "@lume/shared";
import { Button, Notice, Spinner } from "@lume/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { PostCard } from "@/components/PostCard";
import { api } from "@/lib/client";
import { mergePosts, takePendingPosts } from "@/lib/feed-store";
import { PostSkeleton } from "./PostSkeleton";
import { PullToRefresh } from "./PullToRefresh";
import { Sentinel } from "./Sentinel";

type Props = { initialPage: Page<Post>; signedIn: boolean };

export function FeedList({ initialPage, signedIn }: Props) {
  const [posts, setPosts] = useState<Post[]>(() =>
    mergePosts(takePendingPosts(), initialPage.items),
  );
  const [cursor, setCursor] = useState(initialPage.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadingRef = useRef(false);
  const prefetched = useRef(false);

  const loadMore = useCallback(async (): Promise<void> => {
    if (!cursor || loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const page = await api<Page<Post>>(`/v1/feed?limit=20&cursor=${encodeURIComponent(cursor)}`);
      setPosts((current) => mergePosts(current, page.items));
      setCursor(page.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load more posts");
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [cursor]);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const page = await api<Page<Post>>("/v1/feed?limit=20");
      setPosts(page.items);
      setCursor(page.nextCursor);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not refresh the feed");
    }
  }, []);

  // The first page is prefetched so the scroll stays ahead of the sentinel; later pages follow the cursor.
  useEffect(() => {
    if (prefetched.current || !initialPage.nextCursor) return;
    prefetched.current = true;
    void loadMore();
  }, [initialPage.nextCursor, loadMore]);

  return (
    <PullToRefresh onRefresh={refresh}>
      <div className="feed" data-feed-count={posts.length} data-grid="adaptive">
        {posts.map((post, index) => (
          <div className="feed-item" key={post.id}>
            <PostCard post={post} signedIn={signedIn} priority={index === 0} />
          </div>
        ))}
        {loading ? (
          <>
            <PostSkeleton count={2} />
            <Spinner label="Loading more posts" />
          </>
        ) : null}
        {error ? (
          <Notice
            tone="danger"
            title="The feed paused"
            action={
              <Button size="sm" variant="ghost" onClick={() => void loadMore()}>
                Try again
              </Button>
            }
          >
            {error}
          </Notice>
        ) : null}
        {!loading && !cursor ? <p className="muted feed-end">You are all caught up.</p> : null}
        <Sentinel onReach={() => void loadMore()} disabled={!cursor || loading} />
      </div>
    </PullToRefresh>
  );
}

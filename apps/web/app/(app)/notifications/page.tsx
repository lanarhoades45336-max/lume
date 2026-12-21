import type { Notification, Page } from "@lume/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { MarkRead } from "@/components/MarkRead";
import { timeAgo } from "@/lib/format";
import { apiGet } from "@/lib/server-api";
import { readAccessToken } from "@/lib/session";

export const metadata: Metadata = { title: "Activity" };
export const dynamic = "force-dynamic";

const COPY: Record<Notification["kind"], string> = {
  like: "liked your post",
  comment: "commented on your post",
  follow: "started following you",
};

export default async function NotificationsPage() {
  const token = await readAccessToken();
  if (!token) redirect("/login");
  const feed = await apiGet<Page<Notification>>("/v1/notifications?limit=30", token);

  return (
    <div className="feed">
      <header className="page-head">
        <div>
          <p className="page-kicker">Activity</p>
          <h1 className="page-title">Notifications</h1>
        </div>
        <MarkRead />
      </header>
      {!feed.ok ? (
        <div className="notice" data-tone="danger">
          {feed.message}
        </div>
      ) : feed.data.items.length === 0 ? (
        <div className="notice">No activity yet.</div>
      ) : (
        <div className="card" style={{ padding: 8 }}>
          {feed.data.items.map((item) => (
            <Link
              key={item.id}
              href={item.postId ? `/p/${item.postId}` : `/u/${item.actor.handle}`}
              className="row"
              style={{
                padding: "10px 12px",
                borderRadius: 10,
                background: item.readAt ? "transparent" : "var(--lume-color-accent-soft)",
              }}
            >
              <Avatar user={item.actor} />
              <span style={{ flex: 1 }}>
                <strong>{item.actor.displayName}</strong>{" "}
                <span className="muted">{COPY[item.kind]}</span>
                <span className="post-time" style={{ display: "block" }}>
                  <span suppressHydrationWarning>{timeAgo(item.createdAt)}</span>
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

import type { Page, Post, Profile } from "@lume/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { FollowButton } from "@/components/FollowButton";
import { compact } from "@/lib/format";
import { apiGet } from "@/lib/server-api";
import { currentUser, readAccessToken } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ handle: string }>;
}): Promise<Metadata> {
  const { handle } = await params;
  return { title: `@${handle}` };
}

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const token = await readAccessToken();
  const [profile, posts] = await Promise.all([
    apiGet<Profile>(`/v1/users/${encodeURIComponent(handle)}`, token),
    apiGet<Page<Post>>(`/v1/users/${encodeURIComponent(handle)}/posts?limit=30`, token),
  ]);

  if (!profile.ok && profile.status === 404) notFound();
  if (!profile.ok)
    return (
      <div className="notice" data-tone="danger">
        {profile.message}
      </div>
    );

  const me = await currentUser();
  const isMe = me?.handle === profile.data.handle;

  return (
    <div>
      <header className="card profile-head">
        <Avatar user={profile.data} size="lg" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="spread">
            <div>
              <h1 style={{ fontSize: 26 }}>{profile.data.displayName}</h1>
              <span className="muted">@{profile.data.handle}</span>
            </div>
            {isMe ? (
              <Link className="btn" data-variant="ghost" href="/settings">
                Edit profile
              </Link>
            ) : (
              <FollowButton
                handle={profile.data.handle}
                initialFollowing={profile.data.followedByMe}
                signedIn={Boolean(token)}
              />
            )}
          </div>
          {profile.data.bio ? <p className="bio">{profile.data.bio}</p> : null}
          <div className="profile-stats">
            <span>
              <strong>{compact(profile.data.postCount)}</strong> posts
            </span>
            <span>
              <strong>{compact(profile.data.followerCount)}</strong> followers
            </span>
            <span>
              <strong>{compact(profile.data.followingCount)}</strong> following
            </span>
          </div>
        </div>
      </header>

      <h2 className="section-title">Work</h2>
      {!posts.ok ? (
        <div className="notice" data-tone="danger">
          {posts.message}
        </div>
      ) : posts.data.items.length === 0 ? (
        <div className="notice">No posts yet.</div>
      ) : (
        <div className="grid">
          {posts.data.items.map((post) => {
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
                    Processing…
                  </span>
                )}
                {media?.kind === "video" ? <span className="tile-badge">Video</span> : null}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

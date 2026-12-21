import type { Post } from "@lume/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CommentSection } from "@/components/CommentSection";
import { PostCard } from "@/components/PostCard";
import { apiGet } from "@/lib/server-api";
import { readAccessToken } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const token = await readAccessToken();
  const post = await apiGet<Post>(`/v1/posts/${id}`, token);
  if (!post.ok) return { title: "Post" };
  return {
    title: post.data.caption.slice(0, 60) || "Post",
    description: post.data.caption.slice(0, 150),
  };
}

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = await readAccessToken();
  const post = await apiGet<Post>(`/v1/posts/${id}`, token);
  if (!post.ok && post.status === 404) notFound();

  return (
    <div className="feed">
      {!post.ok ? (
        <div className="notice" data-tone="danger">
          {post.message}
        </div>
      ) : (
        <>
          <PostCard post={post.data} signedIn={Boolean(token)} priority />
          <div className="card" style={{ padding: 18 }}>
            <CommentSection postId={post.data.id} signedIn={Boolean(token)} />
          </div>
        </>
      )}
    </div>
  );
}

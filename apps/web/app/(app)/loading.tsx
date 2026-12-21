import { PostSkeleton } from "@/components/feed/PostSkeleton";

export default function Loading() {
  return (
    <div className="feed" aria-busy="true" aria-live="polite">
      <PostSkeleton count={3} />
      <span className="visually-hidden">Loading your feed…</span>
    </div>
  );
}

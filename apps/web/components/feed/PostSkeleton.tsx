"use client";

import { Skeleton } from "@lume/ui";

export function PostSkeleton({ count = 1 }: { count?: number }) {
  return (
    <div className="feed-skeleton" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="card post skeleton" style={{ animationDuration: "1.6s" }}>
          <div className="skeleton-head">
            <Skeleton width={36} height={36} radius="full" />
            <Skeleton width={132} height={12} />
          </div>
          <Skeleton className="skeleton-media" height="auto" radius="md" />
          <div className="skeleton-body">
            <Skeleton width="38%" height={12} />
            <Skeleton width="82%" height={12} />
          </div>
        </div>
      ))}
    </div>
  );
}

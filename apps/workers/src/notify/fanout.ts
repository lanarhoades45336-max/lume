import type { Redis } from "ioredis";
import { prisma } from "../prisma";

/**
 * New posts are pushed to followers' live feeds over Redis pub/sub. The web
 * client subscribes through the API's SSE stream, so nothing is stored here.
 */
export async function fanoutPost(redis: Redis, postId: string): Promise<number> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: {
      id: true,
      authorId: true,
      state: true,
      createdAt: true,
      author: { select: { handle: true } },
    },
  });
  if (post?.state !== "ready") return 0;

  const followers = await prisma.follow.findMany({
    where: { followingId: post.authorId },
    select: { followerId: true },
  });

  const payload = JSON.stringify({
    type: "post.ready",
    postId: post.id,
    authorHandle: post.author.handle,
    createdAt: post.createdAt.toISOString(),
  });

  if (followers.length > 0) {
    await redis.publish(
      "feed:fanout",
      JSON.stringify({ recipients: followers.map((f) => f.followerId), payload }),
    );
  }
  return followers.length;
}

import type { PostState } from "./domain/post";

export type UserSummary = {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
};

export type MediaVariant = {
  name: string;
  width: number;
  height: number;
  bitrateKbps: number;
  playlistUrl: string;
};

export type ComposeSpec = {
  aspect: "1:1" | "4:5" | "9:16" | "16:9";
  offsetX: number;
  offsetY: number;
  lut: "neutral" | "ember" | "halo" | "fade" | "mono" | "dusk";
  adjustments: {
    exposure: number;
    contrast: number;
    saturation: number;
    vignette: number;
  };
  text: {
    text: string;
    x: number;
    y: number;
    size: number;
    color: string;
  } | null;
  music: "first-light" | "low-tide" | "night-walk" | null;
};

export type MediaAsset = {
  id: string;
  kind: "image" | "video";
  status: "uploading" | "uploaded" | "processing" | "ready" | "failed";
  width: number | null;
  height: number | null;
  durationMs: number | null;
  posterUrl: string | null;
  thumbhash: string | null;
  dominantColor: string | null;
  hlsUrl: string | null;
  variants: MediaVariant[];
  compose: ComposeSpec | null;
};

export type Post = {
  id: string;
  state: PostState;
  caption: string;
  createdAt: string;
  author: UserSummary;
  media: MediaAsset[];
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  hashtags: string[];
};

export type Comment = {
  id: string;
  postId: string;
  body: string;
  createdAt: string;
  author: UserSummary;
};

export type Profile = UserSummary & {
  bio: string;
  coverUrl: string | null;
  postCount: number;
  followerCount: number;
  followingCount: number;
  followedByMe: boolean;
};

export type Page<T> = {
  items: T[];
  nextCursor: string | null;
};

export type Notification = {
  id: string;
  kind: "like" | "comment" | "follow";
  createdAt: string;
  readAt: string | null;
  actor: UserSummary;
  postId: string | null;
};

export type ApiError = {
  code: string;
  message: string;
  details?: Record<string, unknown>;
};

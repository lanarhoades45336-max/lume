import type { Comment, Page, Post, Profile, UserSummary } from "@lume/shared";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type ClientOptions = {
  baseUrl: string;
  fetch?: FetchLike;
  getToken?: () => string | null | undefined;
};

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export type AuthSession = { accessToken: string; refreshToken: string; user: UserSummary };

export function createClient({ baseUrl, fetch = globalThis.fetch, getToken }: ClientOptions) {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    const token = getToken?.();
    if (token) headers.set("authorization", `Bearer ${token}`);
    if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
    const response = await fetch(`${baseUrl}${path}`, { ...init, headers });
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    const body = text ? (JSON.parse(text) as unknown) : null;
    if (!response.ok) {
      const payload = (body ?? {}) as { code?: string; message?: string; details?: unknown };
      throw new ApiClientError(
        response.status,
        payload.code ?? "error",
        payload.message ?? response.statusText,
        payload.details,
      );
    }
    return body as T;
  }

  return {
    auth: {
      login: (email: string, password: string) =>
        request<AuthSession>("/v1/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }),
      register: (input: { email: string; password: string; handle: string; displayName: string }) =>
        request<AuthSession>("/v1/auth/register", { method: "POST", body: JSON.stringify(input) }),
      refresh: (refreshToken: string) =>
        request<AuthSession>("/v1/auth/refresh", {
          method: "POST",
          body: JSON.stringify({ refreshToken }),
        }),
    },
    users: {
      me: () => request<Profile>("/v1/users/me"),
      profile: (handle: string) => request<Profile>(`/v1/users/${encodeURIComponent(handle)}`),
      posts: (handle: string, cursor?: string) =>
        request<Page<Post>>(
          `/v1/users/${encodeURIComponent(handle)}/posts?limit=30${cursor ? `&cursor=${cursor}` : ""}`,
        ),
      follow: (handle: string, following: boolean) =>
        request<Profile>(`/v1/users/${encodeURIComponent(handle)}/follow`, {
          method: following ? "POST" : "DELETE",
        }),
    },
    posts: {
      feed: (cursor?: string) =>
        request<Page<Post>>(`/v1/feed?limit=20${cursor ? `&cursor=${cursor}` : ""}`),
      get: (id: string) => request<Post>(`/v1/posts/${id}`),
      create: (caption: string, mediaIds: string[]) =>
        request<Post>("/v1/posts", { method: "POST", body: JSON.stringify({ caption, mediaIds }) }),
      like: (id: string, liked: boolean) =>
        request<{ likeCount: number; liked: boolean }>(`/v1/posts/${id}/like`, {
          method: liked ? "POST" : "DELETE",
        }),
      comments: (id: string) => request<Page<Comment>>(`/v1/posts/${id}/comments?limit=30`),
      comment: (id: string, body: string) =>
        request<Comment>(`/v1/posts/${id}/comments`, {
          method: "POST",
          body: JSON.stringify({ body }),
        }),
    },
  };
}

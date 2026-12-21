import type { UserSummary } from "@lume/shared";
import { cookies } from "next/headers";
import { API_INTERNAL_URL } from "./server-api";

export const ACCESS_COOKIE = "lume_at";
export const REFRESH_COOKIE = "lume_rt";
export const ACCESS_MAX_AGE = 60 * 15;
export const REFRESH_MAX_AGE = 60 * 60 * 24 * 30;

export async function readAccessToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(ACCESS_COOKIE)?.value ?? null;
}

export async function currentUser(): Promise<UserSummary | null> {
  const token = await readAccessToken();
  if (!token) return null;
  const response = await fetch(`${API_INTERNAL_URL}/v1/users/me`, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
  }).catch(() => null);
  if (!response?.ok) return null;
  const profile = (await response.json()) as {
    id: string;
    handle: string;
    displayName: string;
    avatarUrl: string | null;
  };
  return {
    id: profile.id,
    handle: profile.handle,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
  };
}

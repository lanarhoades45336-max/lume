export const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:12002";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string };

export async function apiGet<T>(path: string, token?: string | null): Promise<ApiResult<T>> {
  try {
    const response = await fetch(`${API_INTERNAL_URL}${path}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      return { ok: false, status: response.status, message: body?.message ?? response.statusText };
    }
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return {
      ok: false,
      status: 0,
      message: "The API is unreachable. Start it with scripts/dev.sh.",
    };
  }
}

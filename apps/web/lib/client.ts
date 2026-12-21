export class ClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

async function parse(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

let refreshing: Promise<boolean> | null = null;

async function refresh(): Promise<boolean> {
  refreshing ??= fetch("/api/auth/refresh", { method: "POST" })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Calls the API through the same-origin proxy, refreshing once on 401. */
export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(`/api/proxy${path}`, { ...init, headers });
  if (response.status === 401 && retry && (await refresh())) {
    return api<T>(path, init, false);
  }
  const body = await parse(response);
  if (!response.ok) {
    const payload = (body ?? {}) as { code?: string; message?: string; details?: unknown };
    throw new ClientError(
      response.status,
      payload.code ?? "error",
      payload.message ?? "Request failed",
      payload.details,
    );
  }
  return body as T;
}

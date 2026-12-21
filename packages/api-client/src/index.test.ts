import { describe, expect, it, vi } from "vitest";
import { ApiClientError, createClient } from "./index";

function respond(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("api client", () => {
  it("sends the bearer token and returns typed data", async () => {
    const fetch = vi.fn(async () => respond({ items: [], nextCursor: null }));
    const client = createClient({ baseUrl: "http://api", fetch, getToken: () => "token-1" });
    const page = await client.posts.feed();
    expect(page.items).toEqual([]);
    const init = fetch.mock.calls[0]?.[1] as RequestInit;
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer token-1");
  });

  it("maps error envelopes to ApiClientError", async () => {
    const fetch = vi.fn(async () => respond({ code: "not_found", message: "Missing." }, 404));
    const client = createClient({ baseUrl: "http://api", fetch });
    await expect(client.posts.get("x")).rejects.toBeInstanceOf(ApiClientError);
    await expect(client.posts.get("x")).rejects.toMatchObject({ status: 404, code: "not_found" });
  });

  it("handles 204 responses", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const client = createClient({ baseUrl: "http://api", fetch });
    await expect(client.users.follow("ada", false)).resolves.toBeUndefined();
  });
});

import { type NextRequest, NextResponse } from "next/server";
import { API_INTERNAL_URL } from "@/lib/server-api";
import { ACCESS_COOKIE } from "@/lib/session";

const DROP_REQUEST = new Set(["host", "connection", "content-length", "accept-encoding", "cookie"]);
const DROP_RESPONSE = new Set([
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
]);

async function handle(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const { path } = await context.params;
  const method = request.method.toUpperCase();
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  const isRead = method === "GET" || method === "HEAD";
  if (!token && !isRead)
    return NextResponse.json({ code: "unauthorized", message: "Sign in first" }, { status: 401 });

  const target = `${API_INTERNAL_URL}/${path.join("/")}${request.nextUrl.search}`;
  const headers = new Headers();
  request.headers.forEach((value, key) => {
    if (!DROP_REQUEST.has(key.toLowerCase())) headers.set(key, value);
  });
  if (token) headers.set("authorization", `Bearer ${token}`);

  const body =
    method === "GET" || method === "HEAD" ? undefined : Buffer.from(await request.arrayBuffer());
  const upstream = await fetch(target, { method, headers, body, redirect: "manual" }).catch(
    () => null,
  );
  if (!upstream) {
    return NextResponse.json(
      { code: "upstream_down", message: "The API is unreachable" },
      { status: 502 },
    );
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!DROP_RESPONSE.has(key.toLowerCase())) responseHeaders.set(key, value);
  });
  return new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };

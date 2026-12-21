import { type NextRequest, NextResponse } from "next/server";
import { type AuthPayload, applyAuthCookies, clearAuthCookies } from "@/lib/cookies";
import { API_INTERNAL_URL } from "@/lib/server-api";
import { REFRESH_COOKIE } from "@/lib/session";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return NextResponse.json({ code: "unauthorized" }, { status: 401 });

  const response = await fetch(`${API_INTERNAL_URL}/v1/auth/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  const payload = (await response.json().catch(() => ({}))) as Partial<AuthPayload>;
  if (!response.ok || !payload.accessToken || !payload.refreshToken) {
    const result = NextResponse.json({ code: "unauthorized" }, { status: 401 });
    clearAuthCookies(result);
    return result;
  }
  const result = NextResponse.json({ user: payload.user });
  applyAuthCookies(result, payload as AuthPayload);
  return result;
}

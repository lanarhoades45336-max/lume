import { type NextRequest, NextResponse } from "next/server";
import { clearAuthCookies } from "@/lib/cookies";
import { API_INTERNAL_URL } from "@/lib/server-api";
import { REFRESH_COOKIE } from "@/lib/session";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    await fetch(`${API_INTERNAL_URL}/v1/auth/logout`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    }).catch(() => null);
  }
  const result = NextResponse.json({ ok: true });
  clearAuthCookies(result);
  return result;
}

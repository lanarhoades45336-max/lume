import { type NextRequest, NextResponse } from "next/server";
import { type AuthPayload, applyAuthCookies } from "@/lib/cookies";
import { API_INTERNAL_URL } from "@/lib/server-api";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = await request.text();
  const response = await fetch(`${API_INTERNAL_URL}/v1/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  });
  const payload = (await response.json().catch(() => ({}))) as Partial<AuthPayload> & {
    message?: string;
  };
  if (!response.ok || !payload.accessToken || !payload.refreshToken) {
    return NextResponse.json(payload, { status: response.status });
  }
  const result = NextResponse.json({ user: payload.user });
  applyAuthCookies(result, payload as AuthPayload);
  return result;
}

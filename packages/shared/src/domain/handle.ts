export const HANDLE_MIN = 3;
export const HANDLE_MAX = 24;
export const HANDLE_PATTERN = /^[a-z0-9_]+$/;

/** Handles that would shadow a route or read as official. */
export const RESERVED_HANDLES = new Set([
  "admin",
  "api",
  "about",
  "compose",
  "docs",
  "explore",
  "help",
  "login",
  "lume",
  "me",
  "notifications",
  "post",
  "privacy",
  "search",
  "settings",
  "signup",
  "support",
  "terms",
  "user",
  "users",
]);

export type HandleProblem =
  "too_short" | "too_long" | "invalid_characters" | "reserved" | "leading_underscore";

export type HandleCheck = { ok: true; handle: string } | { ok: false; problem: HandleProblem };

export function normalizeHandle(input: string): string {
  return input.trim().replace(/^@+/, "").toLowerCase();
}

export function checkHandle(input: string): HandleCheck {
  const handle = normalizeHandle(input);
  if (handle.length < HANDLE_MIN) return { ok: false, problem: "too_short" };
  if (handle.length > HANDLE_MAX) return { ok: false, problem: "too_long" };
  if (!HANDLE_PATTERN.test(handle)) return { ok: false, problem: "invalid_characters" };
  if (handle.startsWith("_")) return { ok: false, problem: "leading_underscore" };
  if (RESERVED_HANDLES.has(handle)) return { ok: false, problem: "reserved" };
  return { ok: true, handle };
}

export const HANDLE_PROBLEM_MESSAGES: Record<HandleProblem, string> = {
  too_short: "Use at least 3 characters.",
  too_long: "Use at most 24 characters.",
  invalid_characters: "Use letters, numbers and underscores only.",
  reserved: "That handle is taken by Lume.",
  leading_underscore: "Start with a letter or number.",
};

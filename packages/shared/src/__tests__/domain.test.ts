import { describe, expect, it } from "vitest";
import { captionLength, cleanCaption, parseCaption, searchNormalize } from "../domain/caption";
import { compactCount, pluralize, shortAgo } from "../domain/counters";
import { decodeCursor, encodeCursor, isAfter, nextCursor } from "../domain/cursor";
import { checkHandle, HANDLE_PROBLEM_MESSAGES, normalizeHandle } from "../domain/handle";
import {
  checkMedia,
  closestPreset,
  missingParts,
  partCount,
  partRange,
  planParts,
} from "../domain/media";
import { canTransition, isPending, isVisible, publishTarget } from "../domain/post";
import { classifyReport, requiresHumanReview } from "../domain/report";
import { createPostSchema, passwordSchema, registerSchema, searchQuerySchema } from "../schemas";

describe("handle", () => {
  it("normalises case, spaces and a leading @", () => {
    expect(normalizeHandle("  @Lume_User ")).toBe("lume_user");
  });

  it("accepts valid handles", () => {
    expect(checkHandle("light_maker")).toEqual({ ok: true, handle: "light_maker" });
  });

  it.each([
    ["ab", "too_short"],
    ["a".repeat(25), "too_long"],
    ["bad-handle", "invalid_characters"],
    ["admin", "reserved"],
    ["_hidden", "leading_underscore"],
  ])("rejects %s with %s", (input, problem) => {
    const result = checkHandle(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problem).toBe(problem);
  });

  it("has a human message for every problem", () => {
    expect(Object.keys(HANDLE_PROBLEM_MESSAGES)).toHaveLength(5);
  });
});

describe("caption", () => {
  it("strips control characters and collapses whitespace", () => {
    expect(cleanCaption("  hello\u0000   world \r\n")).toBe("hello world");
  });

  it("counts length without breaking emoji", () => {
    expect(captionLength("luz 🌅")).toBe(5);
  });

  it("extracts hashtags and mentions once each, in order", () => {
    const parsed = parseCaption("first #Luz with @ada and #luz again");
    expect(parsed.hashtags).toEqual(["luz"]);
    expect(parsed.mentions).toEqual(["ada"]);
    expect(parsed.entities.map((e) => e.kind)).toEqual(["hashtag", "mention", "hashtag"]);
  });

  it("normalises search text", () => {
    expect(searchNormalize("Luz Ação #Noite")).toBe("luz acao #noite");
  });
});

describe("keyset cursor", () => {
  const row = { createdAt: "2026-01-02T03:04:05.000Z", id: "018f-abc" };

  it("round-trips", () => {
    expect(decodeCursor(encodeCursor(row))).toEqual(row);
  });

  it("rejects garbage", () => {
    expect(decodeCursor("not-base64!")).toBeNull();
    expect(decodeCursor("")).toBeNull();
    expect(decodeCursor(Buffer.from("nope").toString("base64url"))).toBeNull();
  });

  it("orders rows strictly after the cursor", () => {
    const cursor = { createdAt: "2026-01-02T03:04:05.000Z", id: "b" };
    expect(isAfter(cursor, { createdAt: "2026-01-02T03:04:05.000Z", id: "a" })).toBe(true);
    expect(isAfter(cursor, { createdAt: "2026-01-02T03:04:05.000Z", id: "c" })).toBe(false);
    expect(isAfter(cursor, { createdAt: "2026-01-02T03:04:04.000Z", id: "z" })).toBe(true);
    expect(isAfter(cursor, { createdAt: "2026-01-02T03:04:06.000Z", id: "a" })).toBe(false);
  });

  it("builds a cursor from the last row", () => {
    expect(nextCursor([])).toBeNull();
    expect(nextCursor([row])).toEqual(row);
  });
});

describe("media", () => {
  it("accepts a 60s video and rejects 61s", () => {
    expect(checkMedia({ kind: "video", mime: "video/mp4", bytes: 10, durationMs: 60_000 }).ok).toBe(
      true,
    );
    expect(checkMedia({ kind: "video", mime: "video/mp4", bytes: 10, durationMs: 60_001 })).toEqual(
      {
        ok: false,
        problem: "too_long",
      },
    );
  });

  it("reports every failure mode", () => {
    expect(checkMedia({ kind: "image", mime: "image/gif", bytes: 10 })).toEqual({
      ok: false,
      problem: "unsupported_type",
    });
    expect(checkMedia({ kind: "image", mime: "image/jpeg", bytes: 0 })).toEqual({
      ok: false,
      problem: "empty",
    });
    expect(checkMedia({ kind: "video", mime: "video/mp4", bytes: 10 })).toEqual({
      ok: false,
      problem: "duration_required",
    });
    expect(checkMedia({ kind: "video", mime: "video/mp4", bytes: 10, durationMs: 0 })).toEqual({
      ok: false,
      problem: "duration_unknown",
    });
    expect(checkMedia({ kind: "image", mime: "image/jpeg", bytes: 21 * 1024 * 1024 })).toEqual({
      ok: false,
      problem: "too_large",
    });
  });

  it("plans multipart uploads above the 5MB minimum", () => {
    const plan = planParts(120 * 1024 * 1024);
    expect(plan.count).toBeGreaterThan(1);
    expect(partCount(120 * 1024 * 1024, plan.partSize)).toBe(plan.count);
    expect(planParts(0).count).toBe(0);
    expect(partCount(10, 1024)).toBe(1);
  });

  it("computes byte ranges per part", () => {
    expect(partRange(11, 5, 1)).toEqual({ start: 0, end: 4 });
    expect(partRange(11, 5, 3)).toEqual({ start: 10, end: 10 });
    expect(() => partRange(11, 5, 4)).toThrow(RangeError);
  });

  it("finds missing parts", () => {
    expect(missingParts([1, 3], 3)).toEqual([2]);
  });

  it("picks the closest crop preset", () => {
    expect(closestPreset(1080, 1350)).toBe("4:5");
    expect(closestPreset(1920, 1080)).toBe("16:9");
    expect(closestPreset(1000, 1000)).toBe("1:1");
  });
});

describe("post state machine", () => {
  it("allows the happy path only", () => {
    expect(canTransition("draft", "uploading")).toBe(true);
    expect(canTransition("uploading", "ready")).toBe(false);
    expect(canTransition("deleted", "ready")).toBe(false);
  });

  it("classifies visibility", () => {
    expect(isVisible("ready")).toBe(true);
    expect(isPending("processing")).toBe(true);
    expect(isPending("ready")).toBe(false);
  });

  it("publishes images immediately and videos after processing", () => {
    expect(publishTarget("image", false)).toBe("ready");
    expect(publishTarget("video", false)).toBe("processing");
    expect(publishTarget("video", true)).toBe("ready");
  });
});

describe("counters", () => {
  it("compacts numbers", () => {
    expect(compactCount(999)).toBe("999");
    expect(compactCount(1250)).toBe("1.3k");
    expect(compactCount(12_400)).toBe("12k");
    expect(compactCount(1_200_000)).toBe("1.2M");
    expect(compactCount(-1)).toBe("0");
  });

  it("pluralises", () => {
    expect(pluralize(1, "frame")).toBe("1 frame");
    expect(pluralize(2, "frame")).toBe("2 frames");
  });

  it("formats relative time", () => {
    const now = Date.parse("2026-01-10T12:00:00.000Z");
    expect(shortAgo("2026-01-10T11:59:40.000Z", now)).toBe("now");
    expect(shortAgo("2026-01-10T11:30:00.000Z", now)).toBe("30m");
    expect(shortAgo("2026-01-10T09:00:00.000Z", now)).toBe("3h");
    expect(shortAgo("2026-01-08T12:00:00.000Z", now)).toBe("2d");
    expect(shortAgo("2025-12-20T12:00:00.000Z", now)).toBe("3w");
    expect(shortAgo("2025-01-01T12:00:00.000Z", now)).toBe("2025-01-01");
  });
});

describe("report classification", () => {
  it("flags self-harm as high severity", () => {
    const result = classifyReport("this post tells people to kill themselves");
    expect(result.reason).toBe("self_harm");
    expect(result.severity).toBe("high");
    expect(requiresHumanReview(result)).toBe(true);
  });

  it("recognises Portuguese harassment terms", () => {
    const result = classifyReport("está fazendo ameaça e bullying");
    expect(result.reason).toBe("harassment");
  });

  it("falls back to other with low confidence", () => {
    const result = classifyReport("this is just a sunset");
    expect(result).toMatchObject({ reason: "other", severity: "low" });
    expect(requiresHumanReview(result)).toBe(false);
  });

  it("does not require review for plain spam", () => {
    expect(requiresHumanReview(classifyReport("spam"))).toBe(false);
  });
});

describe("schemas", () => {
  it("rejects weak passwords", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("onlyletters").success).toBe(false);
    expect(passwordSchema.safeParse("lume2026light").success).toBe(true);
  });

  it("normalises email casing", () => {
    const parsed = registerSchema.parse({
      email: "  ADA@LUME.APP ",
      password: "lume2026light",
      handle: "ada",
      displayName: "Ada",
    });
    expect(parsed.email).toBe("ada@lume.app");
  });

  it("coerces search limits and rejects oversized pages", () => {
    expect(searchQuerySchema.parse({ q: "luz" }).limit).toBe(12);
    expect(searchQuerySchema.safeParse({ q: "luz", limit: 99 }).success).toBe(false);
  });

  it("requires at least one media id per post", () => {
    const base = { caption: "hello", mediaIds: [] };
    expect(createPostSchema.safeParse(base).success).toBe(false);
    expect(createPostSchema.safeParse({ ...base, mediaIds: [crypto.randomUUID()] }).success).toBe(
      true,
    );
  });
});

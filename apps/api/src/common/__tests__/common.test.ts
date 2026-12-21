import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiError } from "../errors";
import { storageUrl } from "../urls";
import { parseBody } from "../zod";

describe("storageUrl", () => {
  it("prefixes a storage key", () => {
    expect(storageUrl("media/1/poster.jpg")).toMatch(/^\/storage\/media\/1\/poster\.jpg$/);
  });

  it("returns null for missing keys", () => {
    expect(storageUrl(null)).toBeNull();
    expect(storageUrl(undefined)).toBeNull();
    expect(storageUrl("")).toBeNull();
  });
});

describe("ApiError", () => {
  it("carries a stable code and status", () => {
    const error = ApiError.notFound("Post");
    expect(error).toMatchObject({ code: "not_found", status: 404 });
    expect(error.message).toBe("Post not found");
  });

  it("maps Zod issues to validation_error with field details", () => {
    const error = ApiError.fromZod(
      new z.ZodError([{ code: "custom", path: ["caption"], message: "Required" }]),
    );
    expect(error.code).toBe("validation_error");
    expect(error.status).toBe(400);
    expect(error.details).toMatchObject({ caption: expect.any(String) });
  });
});

describe("parseBody", () => {
  it("returns parsed data", () => {
    const schema = z.object({ limit: z.coerce.number().max(30) });
    expect(parseBody(schema, { limit: "12" })).toEqual({ limit: 12 });
  });

  it("throws a validation_error for invalid input", () => {
    const schema = z.object({ limit: z.coerce.number().max(30) });
    expect(() => parseBody(schema, { limit: 36 })).toThrowError(
      /check the fields|too big|less than/i,
    );
  });
});

import type { ZodTypeAny, z } from "zod";
import { ApiError } from "./errors";

export function parseBody<T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) throw ApiError.fromZod(result.error);
  return result.data;
}

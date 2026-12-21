import { config } from "../config";

export function storageUrl(key: string | null | undefined): string | null {
  if (!key) return null;
  return `${config().STORAGE_PUBLIC_PREFIX}/${key}`;
}

import { createStorage, type StoragePort } from "@lume/storage";
import { config } from "./config";

let storage: StoragePort | null = null;

export function getStorage(): StoragePort {
  if (storage) return storage;
  const cfg = config();
  storage = createStorage({
    driver: cfg.STORAGE_DRIVER,
    root: cfg.STORAGE_ROOT,
    publicPrefix: cfg.STORAGE_PUBLIC_PREFIX,
    publicOrigin: cfg.PUBLIC_ORIGIN,
    s3:
      cfg.STORAGE_DRIVER === "s3" &&
      cfg.S3_BUCKET &&
      cfg.S3_ACCESS_KEY_ID &&
      cfg.S3_SECRET_ACCESS_KEY
        ? {
            bucket: cfg.S3_BUCKET,
            region: cfg.S3_REGION,
            endpoint: cfg.S3_ENDPOINT,
            accessKeyId: cfg.S3_ACCESS_KEY_ID,
            secretAccessKey: cfg.S3_SECRET_ACCESS_KEY,
            publicBaseUrl: `${cfg.PUBLIC_ORIGIN}${cfg.STORAGE_PUBLIC_PREFIX}`,
          }
        : undefined,
  });
  return storage;
}

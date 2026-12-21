import { createStorage, type StoragePort } from "@lume/storage";
import { Global, Module } from "@nestjs/common";
import { config } from "../config";

export const STORAGE = Symbol("STORAGE");

export function storageFromConfig(): StoragePort {
  const cfg = config();
  return createStorage({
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
}

@Global()
@Module({
  providers: [{ provide: STORAGE, useFactory: storageFromConfig }],
  exports: [STORAGE],
})
export class StorageModule {}

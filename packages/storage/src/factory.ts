import { FsStorage } from "./fs.storage";
import { S3Storage } from "./s3.storage";
import type { StoragePort } from "./storage.port";

export type StorageOptions = {
  driver: "fs" | "s3";
  root: string;
  publicPrefix: string;
  publicOrigin: string;
  s3?: {
    bucket: string;
    region: string;
    endpoint?: string;
    accessKeyId: string;
    secretAccessKey: string;
    publicBaseUrl?: string;
  };
};

export function createStorage(options: StorageOptions): StoragePort {
  if (options.driver === "s3") {
    if (!options.s3) throw new Error("s3 storage requires bucket credentials");
    return new S3Storage(options.s3);
  }
  return new FsStorage(options.root, options.publicPrefix, options.publicOrigin);
}

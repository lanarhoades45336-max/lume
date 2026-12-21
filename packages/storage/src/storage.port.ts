import type { Readable } from "node:stream";

export type MultipartPart = { partNumber: number; etag: string };

export type MultipartSession = {
  uploadId: string;
  partUrls: string[];
};

export type StoredObject = {
  stream: Readable;
  size: number;
  total: number;
  contentType: string;
};

export interface StoragePort {
  beginMultipart(
    key: string,
    contentType: string,
    partCount: number,
    sessionId: string,
  ): Promise<MultipartSession>;
  writePart(uploadId: string, partNumber: number, body: Buffer): Promise<MultipartPart>;
  listParts(key: string, uploadId: string): Promise<MultipartPart[]>;
  completeMultipart(key: string, uploadId: string, parts: MultipartPart[]): Promise<void>;
  abortMultipart(key: string, uploadId: string): Promise<void>;

  putObject(key: string, body: Buffer, contentType?: string): Promise<void>;
  getObject(key: string, range?: { start: number; end: number }): Promise<StoredObject | null>;
  stat(key: string): Promise<number | null>;
  remove(key: string): Promise<void>;

  publicUrl(key: string): string;
  /** Filesystem path for local tooling (FFmpeg). Null for remote drivers. */
  localPath(key: string): string | null;
}

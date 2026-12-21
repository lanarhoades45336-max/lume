import type { Readable } from "node:stream";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListPartsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { contentTypeFor } from "./fs.storage";
import type { MultipartPart, MultipartSession, StoragePort, StoredObject } from "./storage.port";

export type S3Options = {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
};

/** Production driver: real S3/R2 multipart with presigned part URLs. */
export class S3Storage implements StoragePort {
  private readonly client: S3Client;

  constructor(private readonly options: S3Options) {
    this.client = new S3Client({
      region: options.region,
      endpoint: options.endpoint,
      forcePathStyle: Boolean(options.endpoint),
      credentials: { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey },
    });
  }

  async beginMultipart(
    key: string,
    contentType: string,
    partCount: number,
    _sessionId: string,
  ): Promise<MultipartSession> {
    const created = await this.client.send(
      new CreateMultipartUploadCommand({
        Bucket: this.options.bucket,
        Key: key,
        ContentType: contentType,
      }),
    );
    if (!created.UploadId) throw new Error("S3 did not return an upload id");
    const partUrls = await Promise.all(
      Array.from({ length: partCount }, (_, index) =>
        getSignedUrl(
          this.client,
          new UploadPartCommand({
            Bucket: this.options.bucket,
            Key: key,
            UploadId: created.UploadId,
            PartNumber: index + 1,
          }),
          { expiresIn: 3600 },
        ),
      ),
    );
    return { uploadId: created.UploadId, partUrls };
  }

  async listParts(key: string, uploadId: string): Promise<MultipartPart[]> {
    const result = await this.client.send(
      new ListPartsCommand({ Bucket: this.options.bucket, Key: key, UploadId: uploadId }),
    );
    return (result.Parts ?? []).map((part) => ({
      partNumber: part.PartNumber ?? 0,
      etag: part.ETag ?? "",
    }));
  }

  async writePart(): Promise<MultipartPart> {
    throw new Error("s3 driver uploads parts directly against presigned URLs");
  }

  async completeMultipart(key: string, uploadId: string, parts: MultipartPart[]): Promise<void> {
    await this.client.send(
      new CompleteMultipartUploadCommand({
        Bucket: this.options.bucket,
        Key: key,
        UploadId: uploadId,
        MultipartUpload: {
          Parts: parts.map((part) => ({ PartNumber: part.partNumber, ETag: part.etag })),
        },
      }),
    );
  }

  async abortMultipart(key: string, uploadId: string): Promise<void> {
    await this.client.send(
      new AbortMultipartUploadCommand({
        Bucket: this.options.bucket,
        Key: key,
        UploadId: uploadId,
      }),
    );
  }

  async putObject(key: string, body: Buffer, contentType?: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.options.bucket,
        Key: key,
        Body: body,
        ContentType: contentType ?? contentTypeFor(key),
      }),
    );
  }

  async getObject(
    key: string,
    range?: { start: number; end: number },
  ): Promise<StoredObject | null> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: this.options.bucket, Key: key }),
      );
      const object = await this.client.send(
        new GetObjectCommand({
          Bucket: this.options.bucket,
          Key: key,
          Range: range ? `bytes=${range.start}-${range.end}` : undefined,
        }),
      );
      if (!object.Body) return null;
      const total = head.ContentLength ?? 0;
      return {
        stream: object.Body as Readable,
        size: object.ContentLength ?? total,
        total,
        contentType: head.ContentType ?? contentTypeFor(key),
      };
    } catch {
      return null;
    }
  }

  async stat(key: string): Promise<number | null> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: this.options.bucket, Key: key }),
      );
      return head.ContentLength ?? null;
    } catch {
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.options.bucket, Key: key }));
  }

  publicUrl(key: string): string {
    if (this.options.publicBaseUrl)
      return `${this.options.publicBaseUrl.replace(/\/$/, "")}/${key}`;
    if (this.options.endpoint)
      return `${this.options.endpoint.replace(/\/$/, "")}/${this.options.bucket}/${key}`;
    return `https://${this.options.bucket}.s3.${this.options.region}.amazonaws.com/${key}`;
  }

  localPath(): string | null {
    return null;
  }
}

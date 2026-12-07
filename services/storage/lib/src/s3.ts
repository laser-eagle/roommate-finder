import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { objectKey, sameObject, StorageError, withStagedObject, type ObjectStore } from './object-store.js';

export class S3Store implements ObjectStore {
  private static writes = new Map<string, Promise<void>>();
  constructor(
    private client: S3Client,
    private bucket: string,
    private prefix = 'objects/',
  ) {}
  private target(key: string) {
    return { Bucket: this.bucket, Key: this.prefix + objectKey(key) };
  }
  private async write<T>(key: string, work: () => Promise<T>) {
    const name = this.bucket + '/' + this.prefix + objectKey(key);
    const previous = S3Store.writes.get(name);
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    S3Store.writes.set(name, current);
    if (previous) await previous;
    try {
      return await work();
    } finally {
      release();
      if (S3Store.writes.get(name) === current) S3Store.writes.delete(name);
    }
  }
  async put(key: string, source: Readable) {
    return withStagedObject(key, source, async (path, info) =>
      this.write(key, async () => {
        try {
          return sameObject(info, await this.stat(key));
        } catch (err) {
          if (!(err instanceof StorageError) || err.status !== 404) throw err;
        }
        if (info.size > 64 * 1024 * 1024) {
          await this.multipart(key, path, info.size, info.sha256);
          return info;
        }
        const body = createReadStream(path);
        try {
          await this.client.send(
            new PutObjectCommand({
              ...this.target(key),
              IfNoneMatch: '*',
              Body: body,
              ContentLength: info.size,
              Metadata: { sha256: info.sha256 },
            }),
          );
          return info;
        } catch (err) {
          if ((err as S3Error).$metadata?.httpStatusCode === 412)
            return sameObject(info, await this.stat(key));
          throw err;
        } finally {
          body.destroy();
        }
      }),
    );
  }
  private async multipart(key: string, path: string, size: number, sha256: string) {
    const target = this.target(key);
    const created = await this.client.send(
      new CreateMultipartUploadCommand({ ...target, Metadata: { sha256 } }),
    );
    const upload = { ...target, UploadId: created.UploadId };
    const parts: { PartNumber: number; ETag?: string }[] = [];
    const partSize = Math.max(16 * 1024 * 1024, Math.ceil(size / 10000));
    try {
      for (let start = 0; start < size; start += partSize) {
        const length = Math.min(partSize, size - start),
          PartNumber = parts.length + 1;
        const body = createReadStream(path, { start, end: start + length - 1 });
        try {
          const { ETag } = await this.client.send(
            new UploadPartCommand({ ...upload, PartNumber, ContentLength: length, Body: body }),
          );
          parts.push({ PartNumber, ETag });
        } finally {
          body.destroy();
        }
      }
      await this.client.send(
        new CompleteMultipartUploadCommand({
          ...upload,
          IfNoneMatch: '*',
          MultipartUpload: { Parts: parts },
        }),
      );
    } catch (err) {
      await this.client.send(new AbortMultipartUploadCommand(upload)).catch(() => {});
      throw err;
    }
  }
  async get(key: string) {
    try {
      const result = await this.client.send(new GetObjectCommand(this.target(key)));
      if (!(result.Body instanceof Readable)) throw new Error('S3 response missing stream');
      return result.Body;
    } catch (err) {
      throw translate(err);
    }
  }
  async stat(key: string) {
    try {
      const head = await this.client.send(new HeadObjectCommand(this.target(key)));
      if (!/^[a-f0-9]{64}$/.test(head.Metadata?.sha256 ?? '') || head.ContentLength === undefined)
        throw new Error('S3 object has incomplete integrity metadata');
      return { key, size: head.ContentLength, sha256: head.Metadata!.sha256 };
    } catch (err) {
      throw translate(err);
    }
  }
  async delete(key: string) {
    await this.write(key, () => this.client.send(new DeleteObjectCommand(this.target(key))));
  }
  async *keys() {
    let cursor: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({ Bucket: this.bucket, Prefix: this.prefix, ContinuationToken: cursor }),
      );
      for (const item of page.Contents ?? [])
        if (item.Key) yield objectKey(item.Key.slice(this.prefix.length));
      cursor = page.NextContinuationToken;
    } while (cursor);
  }
}
interface S3Error {
  $metadata?: { httpStatusCode?: number };
}
function translate(err: unknown) {
  return (err as S3Error).$metadata?.httpStatusCode === 404 ? new StorageError(404, 'Object missing') : err;
}

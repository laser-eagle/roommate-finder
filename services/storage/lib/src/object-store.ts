import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export interface ObjectInfo {
  key: string;
  size: number;
  sha256: string;
}
export interface ObjectStore {
  put(key: string, source: Readable): Promise<ObjectInfo>;
  get(key: string): Promise<Readable>;
  stat(key: string): Promise<ObjectInfo>;
  delete(key: string): Promise<void>;
  keys(): AsyncIterable<string>;
}
export class StorageError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export function objectKey(value: string) {
  if (!/^[a-z0-9][a-z0-9_-]{0,119}$/.test(value)) throw new StorageError(400, 'Invalid object key');
  return value;
}
export function matchesSecret(value: string, expected: string) {
  const hash = (s: string) => createHash('sha256').update(s).digest();
  return expected.length >= 32 && timingSafeEqual(hash(value), hash(expected));
}
export function required(env: NodeJS.ProcessEnv, key: string) {
  const value = env[key];
  if (!value) throw new Error('Missing configuration ' + key);
  return value;
}
export function secret(env: NodeJS.ProcessEnv, key: string) {
  const value = required(env, key);
  if (value.length < 32) throw new Error(key + ' must contain at least 32 characters');
  return value;
}
export async function measure(key: string, stream: Readable): Promise<ObjectInfo> {
  const digest = createHash('sha256');
  let size = 0;
  for await (const chunk of stream) {
    digest.update(chunk);
    size += Buffer.byteLength(chunk);
  }
  return { key, size, sha256: digest.digest('hex') };
}
export async function withStagedObject<T>(
  key: string,
  source: Readable,
  work: (path: string, info: ObjectInfo) => Promise<T>,
  directory = tmpdir(),
) {
  objectKey(key);
  const stage = await mkdtemp(join(directory, '.upload-'));
  const path = join(stage, 'body');
  try {
    await pipeline(source, createWriteStream(path, { flags: 'wx', mode: 0o600, flush: true }));
    return await work(path, await measure(key, createReadStream(path)));
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
}
export async function verifiedCopy(from: ObjectStore, to: ObjectStore, key: string, destination = key) {
  const expected = await from.stat(key);
  const written = await to.put(destination, await from.get(key));
  const verified = await measure(destination, await to.get(destination));
  if (
    verified.sha256 !== expected.sha256 ||
    written.sha256 !== expected.sha256 ||
    verified.size !== expected.size
  )
    throw new Error('Copy verification failed for ' + key);
  return verified;
}
export function sameObject(expected: ObjectInfo, actual: ObjectInfo) {
  if (expected.sha256 !== actual.sha256 || expected.size !== actual.size)
    throw new StorageError(409, 'Object key already contains different bytes');
  return actual;
}

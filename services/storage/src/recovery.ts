import { createReadStream } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify, parseEnv } from 'node:util';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import {
  FileStore,
  measure,
  objectKey,
  sameObject,
  verifiedCopy,
  type ObjectInfo,
  type ObjectStore,
} from '@roommate/storage';

interface Manifest {
  format: 1;
  created: string;
  files: ObjectInfo[];
  documents?: ObjectInfo;
}
type Metadata = (
  operation: 'export' | 'validate' | 'restore',
  path: string,
  env: NodeJS.ProcessEnv,
) => Promise<void>;
export const documentsMetadata: Metadata = async (op, path, env) => {
  const helper = fileURLToPath(new URL('../../documents/tools/storage-recovery.mjs', import.meta.url));
  const connections = env.DOCUMENTS_RECOVERY_ENV
    ? parseEnv(await readFile(env.DOCUMENTS_RECOVERY_ENV, 'utf8'))
    : env;
  await promisify(execFile)(process.execPath, [helper, op, path], {
    windowsHide: true,
    timeout: 30 * 60_000,
    env: {
      ...process.env,
      POSTGRES_RUNTIME_URL: connections.POSTGRES_RUNTIME_URL,
      MONGODB_RUNTIME_URL: connections.MONGODB_RUNTIME_URL,
    },
  });
};
async function temporary<T>(work: (root: string) => Promise<T>) {
  const root = await mkdtemp(join(tmpdir(), 'roommate-recovery-'));
  try {
    return await work(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
export class Recovery {
  constructor(
    readonly vault: ObjectStore,
    readonly env: NodeJS.ProcessEnv,
    private metadata: Metadata = documentsMetadata,
  ) {}
  private async manifest(key: string) {
    if (!/^snap-\d{13}-[0-9a-f-]{36}$/.test(key)) throw new Error('Invalid recovery point');
    const m = JSON.parse(await text(await this.vault.get(key))) as Manifest;
    if (m.format !== 1 || !Array.isArray(m.files)) throw new Error('Invalid recovery manifest');
    return m;
  }
  async snapshots() {
    const snapshots: string[] = [];
    for await (const key of this.vault.keys()) if (key.startsWith('snap-')) snapshots.push(key);
    return snapshots.sort().reverse();
  }
  async snapshot(source: ObjectStore, captured = () => {}, progress = (_count: number) => {}) {
    return temporary(async (root) => {
      const m: Manifest = { format: 1, created: new Date().toISOString(), files: [] };
      const path = join(root, 'documents.json');
      if (this.env.STORAGE_STANDALONE !== 'true') {
        await this.metadata('export', path, this.env);
        const info = await measure('metadata', createReadStream(path));
        m.documents = await this.vault.put('meta-' + info.sha256, createReadStream(path));
        sameObject(info, await measure(m.documents.key, await this.vault.get(m.documents.key)));
      }
      const keys: string[] = [];
      for await (const key of source.keys()) keys.push(key);
      captured();
      for (const key of keys) {
        const info = await source.stat(key);
        await verifiedCopy(source, this.vault, key, 'blob-' + info.sha256);
        m.files.push(info);
        progress(m.files.length);
      }
      if (m.documents) await verifyReferences(path, m.files);
      const key = 'snap-' + Date.now() + '-' + randomUUID();
      await this.vault.put(key, Readable.from([JSON.stringify(m)]));
      return key;
    });
  }
  async restore(key: string, target: ObjectStore, path: string) {
    const m = await this.manifest(key);
    for (const info of m.files) {
      objectKey(info.key);
      const verified = await verifiedCopy(this.vault, target, 'blob-' + info.sha256, info.key);
      sameObject(info, verified);
    }
    if (m.documents) {
      await pipeline(
        await this.vault.get(m.documents.key),
        createWriteStream(path, { flags: 'wx', mode: 0o600 }),
      );
      sameObject(m.documents, await measure(m.documents.key, createReadStream(path)));
      await this.metadata('validate', path, this.env);
      await verifyReferences(path, m.files);
    }
    return Boolean(m.documents);
  }
  async drill(key: string) {
    await temporary(async (root) => {
      await this.restore(key, new FileStore(join(root, 'objects')), join(root, 'documents.json'));
    });
  }
  async prune(keep = 30) {
    const points = await this.snapshots();
    const retained = new Set<string>();
    const days = new Set<string>();
    const expired: string[] = [];
    for (const point of points) {
      const day = new Date(Number(point.split('-')[1])).toISOString().slice(0, 10);
      if (!days.has(day) && days.size >= keep) {
        expired.push(point);
        continue;
      }
      days.add(day);
      const manifest = await this.manifest(point);
      for (const f of manifest.files) retained.add('blob-' + f.sha256);
      if (manifest.documents) retained.add(manifest.documents.key);
    }
    for (const point of expired) await this.vault.delete(point);
    for await (const key of this.vault.keys())
      if ((key.startsWith('blob-') || key.startsWith('meta-')) && !retained.has(key))
        await this.vault.delete(key);
  }
}
async function verifyReferences(path: string, files: ObjectInfo[]) {
  const data = JSON.parse(await readFile(path, 'utf8'));
  const lookup = new Map(files.map((f) => [f.key, f]));
  for (const v of data.versions) {
    if (v.upload_status !== 'complete' && v.upload_status !== 'completed') continue;
    const info = lookup.get(v.storage_key);
    const size =
      v.size_bytes?.$numberInt ?? v.size_bytes?.$numberLong ?? v.size_bytes?.$numberDouble ?? v.size_bytes;
    if (!info || info.sha256 !== v.content_hash || info.size !== Number(size))
      throw new Error('Snapshot missing committed file version ' + v._id);
  }
}

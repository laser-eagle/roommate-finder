import { link, mkdir, open, opendir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Readable } from 'node:stream';
import {
  measure,
  objectKey,
  sameObject,
  StorageError,
  withStagedObject,
  type ObjectStore,
} from './object-store.js';

export class FileStore implements ObjectStore {
  readonly root: string;
  constructor(root: string) {
    this.root = resolve(root);
  }
  private path(key: string) {
    return join(this.root, 'obj-' + objectKey(key));
  }
  async put(key: string, source: Readable) {
    const dest = this.path(key);
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    return withStagedObject(
      key,
      source,
      async (path, info) => {
        try {
          await link(path, dest);
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
          return sameObject(info, await this.stat(key));
        }
        return info;
      },
      this.root,
    );
  }
  async get(key: string) {
    try {
      return (await open(this.path(key), 'r')).createReadStream();
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw new StorageError(404, 'Object missing');
      throw err;
    }
  }
  async stat(key: string) {
    return measure(key, await this.get(key));
  }
  async delete(key: string) {
    await rm(this.path(key), { force: true });
  }
  async *keys() {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    for await (const item of await opendir(this.root))
      if (item.isFile() && item.name.startsWith('obj-')) yield objectKey(item.name.slice(4));
  }
}

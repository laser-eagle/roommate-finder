import { createStore, FileStore, HttpStore, required, type ObjectStore } from '@roommate/storage';
import { existsSync } from 'node:fs';
import { Devices } from './devices.js';
import { Profiles } from './profiles.js';
import { StorageNetwork } from './network.js';
import { mkdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Recovery, documentsMetadata } from './recovery.js';
const args = process.argv.slice(2);
const selected = args[0] === '--vault' ? args.splice(0, 2)[1] : undefined;
const [key, directory] = args;
function vault(): ObjectStore {
  if (process.env.STORAGE_STATE && existsSync(process.env.STORAGE_STATE)) {
    const devices = new Devices(process.env.STORAGE_STATE);
    try {
      const profiles = new Profiles(devices.db, process.env);
      const active = devices.db.prepare("SELECT value FROM settings WHERE name='vault'").get()?.value;
      const config = profiles.values(selected || String(active || 'BACKUP_'));
      if (config.BACKEND !== 'agent') return createStore(config, '');
      const d = devices.find(config.DEVICE_ID);
      const network = new StorageNetwork(process.env);
      return new HttpStore('http://' + network.address(d) + ':3910', network.adapterToken(d));
    } finally { devices.db.close(); }
  }
  if (selected && selected !== 'BACKUP_') throw new Error('Managed vault restoration requires the coordinator registry');
  return createStore(process.env, 'BACKUP_');
}
const recovery = new Recovery(vault(), process.env);
if (key === 'list') {
  for (const point of await recovery.snapshots()) console.log(point);
  process.exit(0);
}
if (!key || !directory) throw new Error('Usage: restore SNAPSHOT EMPTY_DIRECTORY');
const target = resolve(directory);
await mkdir(target, { recursive: true, mode: 0o700 });
if ((await readdir(target)).length) throw new Error('Restore target must be empty');
const path = join(target, 'documents.json');
const hasMetadata = await recovery.restore(key, new FileStore(join(target, 'objects')), path);
if (hasMetadata && process.env.RESTORE_DOCUMENTS === 'true') {
  required(process.env, 'DOCUMENTS_RECOVERY_ENV');
  await documentsMetadata('restore', path, process.env);
}
console.log('Verified restored files in', target);

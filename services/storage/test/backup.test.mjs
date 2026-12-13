import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { FileStore } from '@roommate/storage';
import { Coordinator } from '../dist/coordinator.js';
import { Recovery } from '../dist/recovery.js';

test('backup admits new uploads once it captures the file list and protects captured bytes from deletion', async () => {
  const root = await mkdtemp(join(tmpdir(), 'roommate-snapshot-'));
  const previous = { ...process.env };
  const settings = {
    STORAGE_BACKEND: 'filesystem', STORAGE_ROOT: join(root, 'live'), STORAGE_STATE: join(root, 'registry.db'),
    STORAGE_ADMIN_TOKEN: randomBytes(32).toString('hex'), STORAGE_SERVICE_TOKEN: randomBytes(32).toString('hex'),
    STORAGE_STANDALONE: 'true', BACKUP_BACKEND: 'filesystem', BACKUP_ROOT: join(root, 'offsite'),
  };
  Object.assign(process.env, settings);
  const service = new Coordinator();
  const reading = Promise.withResolvers();
  const release = Promise.withResolvers();
  let backup;
  try {
    await service.store.put('lease', Readable.from(['original']));
    const get = service.store.get.bind(service.store);
    service.store.get = async key => { reading.resolve(); await release.promise; return get(key); };
    backup = service.backup();
    await Promise.race([reading.promise, backup]);
    await service.mutation('PUT', () => service.store.put('later', Readable.from(['new'])));
    await assert.rejects(service.mutation('DELETE', () => service.store.delete('lease')), { status: 503 });
    release.resolve();
    const snapshot = await backup;
    const recovery = new Recovery(new FileStore(settings.BACKUP_ROOT), settings);
    const target = new FileStore(join(root, 'restore'));
    await recovery.restore(snapshot, target, join(root, 'metadata.json'));
    assert.deepEqual(await Array.fromAsync(target.keys()), ['lease']);
  } finally {
    release.resolve();
    await backup?.catch(() => {});
    await service.onApplicationShutdown();
    for (const key of Object.keys(settings)) {
      if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
    }
    await rm(root, { recursive: true, force: true });
  }
});

test('manual snapshots from one day cannot displace the previous daily recovery point', async () => {
  const root = await mkdtemp(join(tmpdir(), 'roommate-retention-'));
  try {
    const store = new FileStore(root), recovery = new Recovery(store, {});
    const points = [];
    for (const offset of [0, 86400000, 2 * 86400000, 2 * 86400000 + 5000]) {
      const key = 'snap-' + (Date.UTC(2025, 0, 1) + offset) + '-' + randomUUID();
      await store.put(key, Readable.from([JSON.stringify({ format: 1, files: [] })]));
      points.push(key);
    }
    await recovery.prune(2);
    assert.deepEqual(await recovery.snapshots(), points.slice(1).reverse());
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('a migration waiting for an upload is immediately visible and retries reuse its job', async () => {
  const root = await mkdtemp(join(tmpdir(), 'roommate-panel-job-'));
  const before = { ...process.env };
  const settings = { STORAGE_BACKEND:'filesystem', STORAGE_ROOT:join(root,'live'), STORAGE_STATE:join(root,'db'),
    STORAGE_ADMIN_TOKEN:randomBytes(32).toString('hex'), STORAGE_SERVICE_TOKEN:randomBytes(32).toString('hex'),
    NEXT_BACKEND:'filesystem', NEXT_ROOT:join(root,'next') };
  Object.assign(process.env, settings);
  const core = new Coordinator(), release = Promise.withResolvers(), id = randomUUID();
  try {
    const writer = core.mutation('PUT', () => release.promise);
    const start = () => core.startJob('migrate','STORAGE_','NEXT_',id);
    assert.equal(start().id,id);
    assert.equal(core.recentJobs()[0].status,'running');
    assert.equal(start().id,id);
    release.resolve(); await writer;
    for (let i=0; i<100 && core.recentJobs()[0].status === 'running'; i++)
      await new Promise(done => setTimeout(done,10));
    assert.equal(core.recentJobs()[0].status,'completed');
    assert.equal(start().id,id);
    assert.equal(core.recentJobs().length,1);
  } finally {
    release.resolve(); await core.onApplicationShutdown();
    for (const key of Object.keys(settings)) {
      if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key];
    }
    await rm(root,{recursive:true,force:true});
  }
});

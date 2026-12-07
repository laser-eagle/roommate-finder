import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { once } from 'node:events';
import { FileStore, HttpStore, serveObjects, httpError } from '@roommate/storage';
import { Devices } from '../dist/devices.js';
import { Recovery } from '../dist/recovery.js';
import { volumeFree } from '../agent/src/host.mjs';
const input = (s) => Readable.from([s]);
async function workspace(t) {
  const path = await mkdtemp(join(tmpdir(), 'storage-test-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}
test('streamed immutable keys survive concurrent writes, conflicts and interrupted uploads', async (t) => {
  const store = new FileStore(await workspace(t));
  const secret = randomBytes(32).toString('hex');
  const server = createServer((req, res) =>
    serveObjects(store, secret, req, res).catch((e) => httpError(res, e)),
  );
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const endpoint = 'http://127.0.0.1:' + server.address().port;
  const client = new HttpStore(endpoint, secret);
  const rows = await Promise.all([client.put('file', input('hello')), client.put('file', input('hello'))]);
  assert.deepEqual(rows[0], rows[1]);
  await assert.rejects(client.put('file', input('other')), { status: 409 });
  assert.equal(await text(await client.get('file')), 'hello');
  assert.deepEqual(await Array.fromAsync(client.keys()), ['file']);
  await assert.rejects(new HttpStore(endpoint, 'bad').get('file'), { status: 401 });
  await assert.rejects(
    store.put(
      'incomplete',
      Readable.from(
        (async function* () {
          yield 'partial';
          throw Error('disconnected');
        })(),
      ),
    ),
  );
  await assert.rejects(store.stat('incomplete'), { status: 404 });
  await assert.rejects(store.put('../escape', input('x')), { status: 400 });
  await client.delete('file');
  await client.delete('file');
  await assert.rejects(client.get('file'), { status: 404 });
});
test('one invitation persists one device through retries and restarts', async (t) => {
  const path = join(await workspace(t), 'devices.db');
  let d = new Devices(path);
  const invite = d.invite('garage', 'office', 1024);
  const publicKey = randomBytes(32).toString('base64');
  const credential = randomBytes(32).toString('base64url');
  const node = d.enroll(invite, publicKey, credential);
  assert.equal(d.enroll(invite, publicKey, credential).slot, node.slot);
  assert.throws(() => d.enroll(invite, randomBytes(32).toString('base64'), credential));
  d.heartbeat(node, 512, undefined, 'a'.repeat(64));
  d.db.close();
  d = new Devices(path);
  assert.equal(d.find(node.id).nodeId, 'a'.repeat(64));
  d.db.prepare('UPDATE device SET lastSeen=0').run();
  assert.equal(d.view(d.find(node.id)).online, false);
  assert.throws(() => d.heartbeat(d.find(node.id), 500, undefined, 'b'.repeat(64)));
  d.phase(node.id, 'draining');
  d.phase(node.id, 'active');
  assert.equal(d.find(node.id).phase, 'draining');
  d.phase(node.id, 'retired');
  assert.throws(() => d.authenticate(node.id, credential));
  d.db.close();
});
test('Garage joins retain one allocation per identity and reject changed or retired identities', t => {
  const db = new Devices(':memory:');
  t.after(() => db.db.close());
  const publicKey = randomBytes(32).toString('base64'), credential = randomBytes(32).toString('base64url');
  const original = db.joinGarage(publicKey, credential, 'office', 1024);
  assert.equal(original.role, 'garage');
  assert.equal(db.joinGarage(publicKey, credential, 'office', 1024).id, original.id);
  assert.throws(() => db.joinGarage(publicKey, credential, 'invalid zone', 1024), { status: 400 });
  assert.throws(() => db.joinGarage(publicKey, credential, 'office', 0), { status: 400 });
  assert.throws(() => db.joinGarage(publicKey, credential, 'office', 2048), { status: 403 });
  assert.throws(() => db.joinGarage(publicKey, randomBytes(32).toString('base64url'), 'office', 1024), { status: 403 });
  db.phase(original.id, 'draining');
  db.phase(original.id, 'retired');
  assert.throws(() => db.joinGarage(publicKey, credential, 'office', 1024), { status: 403 });
  assert.equal(db.list().length, 1);
});
test('a missing or substituted volume cannot be initialized by a heartbeat', async (t) => {
  const root = await workspace(t);
  const old = process.env.STORAGE_AGENT_VOLUME;
  process.env.STORAGE_AGENT_VOLUME = root;
  t.after(() => {
    if (old) process.env.STORAGE_AGENT_VOLUME = old;
    else delete process.env.STORAGE_AGENT_VOLUME;
  });
  await volumeFree('original', true);
  assert.ok((await volumeFree('original')) > 0);
  await assert.rejects(volumeFree('another'));
  await rm(join(root, '.roommate-storage-volume'));
  await assert.rejects(volumeFree('original'), { code: 'ENOENT' });
});
test('retained recovery points restore deletions and grants and detect damaged backup data', async (t) => {
  const root = await workspace(t),
    live = new FileStore(join(root, 'live')),
    vault = new FileStore(join(root, 'vault'));
  const info = await live.put('lease', input('lease text'));
  const metadata = {
    format: 1,
    versions: [
      {
        _id: 'v',
        storage_key: info.key,
        upload_status: 'complete',
        size_bytes: info.size,
        content_hash: info.sha256,
      },
    ],
    grants: [{ recipient: 'r' }],
  };
  const recovery = new Recovery(vault, {}, async (op, path) => {
    if (op === 'export') await writeFile(path, JSON.stringify(metadata));
    else assert.deepEqual(JSON.parse(await readFile(path, 'utf8')).grants, metadata.grants);
  });
  const point = await recovery.snapshot(live);
  await live.delete('lease');
  const restored = new FileStore(join(root, 'restore'));
  await recovery.restore(point, restored, join(root, 'grants.json'));
  assert.equal(await text(await restored.get('lease')), 'lease text');
  await recovery.drill(point);
  await assert.rejects(recovery.snapshot(live), /missing committed/);
  assert.deepEqual(await recovery.snapshots(), [point]);
  await writeFile(join(vault.root, 'obj-blob-' + info.sha256), 'corruption');
  await assert.rejects(recovery.drill(point));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { setTimeout as sleep } from 'node:timers/promises';
import { createStore } from '@roommate/storage';
import { Garage } from '../dist/garage.js';
import { Coordinator } from '../dist/coordinator.js';
const exec = promisify(execFile);
const docker = async (...args) =>
  (await exec('docker', args, { timeout: 30000, windowsHide: true })).stdout.trim();
async function eventually(work, ms = 55000) {
  const end = Date.now() + ms;
  while (true) {
    try {
      return await work();
    } catch (err) {
      if (Date.now() >= end) throw err;
      await sleep(550);
    }
  }
}
test(
  'Garage places replicas, adds and drains a device, and serves bytes with one node offline',
  { timeout: 210000 },
  async (t) => {
    const net = 'rf-storage-test-' + randomBytes(5).toString('hex');
    const root = await mkdtemp(join(tmpdir(), 'garage-cluster-'));
    const rpc = randomBytes(32).toString('hex'),
      admin = randomBytes(32).toString('hex');
    const containers = [],
      devices = [],
      ips = new Map();
    await docker('network', 'create', net);
    t.after(async () => {
      for (const name of containers) await docker('rm', '-f', name);
      await docker('network', 'rm', net);
      await rm(root, { recursive: true, force: true });
    });
    for (let i = 0; i < 4; i++) {
      const name = net + '-' + i;
      const path = join(root, 'node' + i + '.toml');
      await writeFile(
        path,
        [
          'metadata_dir="/data/meta"',
          'data_dir="/data/blocks"',
          'db_engine="lmdb"',
          'replication_factor=3',
          'rpc_bind_addr="0.0.0.0:3901"',
          'rpc_public_addr="' + name + ':3901"',
          'rpc_secret="' + rpc + '"',
          '[s3_api]',
          's3_region="garage"',
          'api_bind_addr="0.0.0.0:3900"',
          '[admin]',
          'api_bind_addr="0.0.0.0:3903"',
          'admin_token="' + admin + '"',
        ].join('\n'),
      );
      await docker(
        'create',
        '--name',
        name,
        '--network',
        net,
        '-p',
        '127.0.0.1::3900',
        '-p',
        '127.0.0.1::3903',
        'dxflrs/garage:v2.6.0',
        '/garage',
        'server',
      );
      containers.push(name);
      await docker('cp', path, name + ':/etc/garage.toml');
      await docker('start', name);
      const output = await eventually(() => docker('exec', name, '/garage', 'node', 'id', '-q'));
      const nodeId = output.match(/[a-f0-9]{64}/)?.[0];
      assert.ok(nodeId);
      const ip = await docker(
        'inspect',
        '-f',
        '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',
        name,
      );
      ips.set(name, ip);
      devices.push({
        id: name,
        nodeId,
        zone: 'zone-' + i,
        capacity: 1000000000,
        role: 'garage',
        phase: 'enrolled',
        lastSeen: Date.now(),
      });
    }
    const port = async (n) => 'http://' + (await docker('port', containers[0], n + '/tcp'));
    const g = new Garage({ STORAGE_GARAGE_ADMIN_URL: await port(3903), STORAGE_GARAGE_ADMIN_TOKEN: admin });
    const registry = {
        phase(id, p) {
          devices.find((d) => d.id === id).phase = p;
        },
      },
      network = { address: (d) => ips.get(d.id), configure: async () => {} };
    const reconcile = async (group) => {
      for (const device of group) device.lastSeen = Date.now();
      await g.reconcile(registry, network, group);
    };
    await eventually(async () => {
      await reconcile(devices.slice(0, 3));
      assert.ok(devices.slice(0, 3).every((d) => d.phase === 'active'));
    });
    const cli = (...args) => docker('exec', containers[0], '/garage', ...args);
    const key = 'GK' + randomBytes(12).toString('hex'),
      secret = randomBytes(32).toString('hex');
    await cli('key', 'import', '-n', 'test', key, secret, '--yes');
    await cli('bucket', 'create', 'roommate-test');
    await cli('bucket', 'allow', 'roommate-test', '--read', '--write', '--owner', '--key', 'test');
    const store = createStore({
      STORAGE_BACKEND: 's3',
      STORAGE_ENDPOINT: await port(3900),
      STORAGE_REGION: 'garage',
      STORAGE_BUCKET: 'roommate-test',
      STORAGE_ACCESS_KEY_ID: key,
      STORAGE_SECRET_ACCESS_KEY: secret,
    });
    Object.assign(process.env, {
      STORAGE_BACKEND: 'filesystem',
      STORAGE_ROOT: join(root, 'source'),
      STORAGE_STATE: join(root, 'registry.db'),
      STORAGE_ADMIN_TOKEN: admin,
      STORAGE_SERVICE_TOKEN: randomBytes(32).toString('hex'),
      NEXT_BACKEND: 's3',
      NEXT_ENDPOINT: await port(3900),
      NEXT_BUCKET: 'roommate-test',
      NEXT_REGION: 'garage',
      NEXT_ACCESS_KEY_ID: key,
      NEXT_SECRET_ACCESS_KEY: secret,
    });
    const coordinator = new Coordinator();
    try {
      await coordinator.store.put('lease', Readable.from(['first']));
      assert.deepEqual(await coordinator.migrate(), { objects: 1, primary: 'NEXT_' });
    } finally {
      await coordinator.onApplicationShutdown();
    }
    const restarted = new Coordinator();
    try {
      assert.equal(await text(await restarted.store.get('lease')), 'first');
    } finally {
      await restarted.onApplicationShutdown();
    }
    await assert.rejects(store.put('lease', Readable.from(['other'])), { status: 409 });
    await eventually(async () => {
      await reconcile(devices);
      assert.equal(devices[3].phase, 'active');
    });
    await docker('stop', containers[2]);
    assert.equal(await text(await store.get('lease')), 'first');
    await store.put('second', Readable.from(['after failure']));
    await docker('start', containers[2]);
    await eventually(async () => assert.equal((await g.health()).status, 'healthy'));
    devices[3].phase = 'draining';
    await eventually(async () => {
      await reconcile(devices);
      assert.equal(devices[3].phase, 'retired');
    }, 80000);
    assert.deepEqual((await Array.fromAsync(store.keys())).sort(), ['lease', 'second']);
  },
);

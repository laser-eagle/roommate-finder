import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, copyFile, mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { docker, until, startHub } from './hub.mjs';

test('a Compose node joins over WireGuard, stores a file and keeps its identity after recreation',
  { timeout: 200000 }, async t => {
    const joinKey = randomBytes(32).toString('hex'), rpc = randomBytes(32).toString('hex');
    const admin = randomBytes(32).toString('hex');
    const { name, hub, inHub, root, repo, containers, control } = await startHub(t, {
      STORAGE_GARAGE_JOIN_KEY: joinKey, STORAGE_GARAGE_RPC_SECRET: rpc, STORAGE_REPLICAS: '1',
      STORAGE_GARAGE_ADMIN_URL: 'http://127.0.0.1:3903', STORAGE_GARAGE_ADMIN_TOKEN: admin,
    });
    const seed = name + '-seed';
    await writeFile(join(root, 'seed.toml'), [
      'metadata_dir="/seed/meta"', 'data_dir="/seed/data"', 'db_engine="lmdb"', 'replication_factor=1',
      'rpc_bind_addr="10.78.0.1:3901"', 'rpc_public_addr="10.78.0.1:3901"', 'rpc_secret="' + rpc + '"',
      '[admin]', 'api_bind_addr="127.0.0.1:3903"', 'admin_token="' + admin + '"',
      '[s3_api]', 'api_bind_addr="127.0.0.1:3900"', 's3_region="garage"',
    ].join('\n'));
    await docker('create', '--name', seed, '--network', 'container:' + hub, 'dxflrs/garage:v2.6.0', '/garage', 'server');
    containers.push(seed);
    await docker('cp', join(root, 'seed.toml'), seed + ':/etc/garage.toml');
    await docker('start', seed);
    await copyFile(join(repo, 'services/storage/agent/compose.yaml'), join(root, 'compose.yaml'));
    await writeFile(join(root, '.env'), 'STORAGE_DASHBOARD_PORT=0\n');
    await mkdir(join(root, 'config'));
    await writeFile(join(root, 'test.yaml'), [
      'services:', '  garage:', '    environment:', '      NODE_EXTRA_CA_CERTS: /ca.crt',
      '    volumes:', '      - ./ca.crt:/ca.crt:ro',
      'networks:', '  default:', '    external: true', '    name: ' + name,
    ].join('\n'));
    const project = (projectName, ...args) => docker('compose', '-p', projectName, '--project-directory', root,
      '-f', join(root, 'compose.yaml'), '-f', join(root, 'test.yaml'), ...args);
    const compose = (...args) => project(name, ...args);
    const status = () => control('status');
    const cli = (...args) => docker('exec', seed, '/garage', ...args);
    try {
      await compose('up', '-d');
      const origin = 'http://' + await compose('port', 'garage', '3911');
      const browser = await chromium.launch({ channel: process.env.PANEL_BROWSER_CHANNEL || undefined });
      try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        await page.goto(origin);
        await page.getByRole('heading', { name: 'Connect this host' }).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.equal((await fetch(origin + '/api/setup', { method: 'POST' })).status, 403);
        await page.getByLabel('Coordinator URL').fill('https://hub:8443');
        await page.getByLabel('Garage join key').fill('incorrect'.repeat(5));
        await page.getByLabel('Failure zone').fill('laptop');
        await page.getByLabel('Allocation (GiB)').fill('1');
        await page.getByRole('button', { name: 'Connect node' }).click();
        await page.getByText('The coordinator rejected the join key.').waitFor();
        assert.equal((await status()).devices.length, 0);
        await page.getByLabel('Garage join key').fill(joinKey);
        await page.getByRole('button', { name: 'Connect node' }).click();
        await page.getByRole('heading', { name: 'Node status' }).waitFor();
        await page.getByText('Connected', { exact: true }).waitFor({ timeout: 45000 });
        await page.reload();
        await page.getByRole('heading', { name: 'Node status' }).waitFor();
        assert.equal(await page.getByLabel('Garage join key').isVisible(), false);
        assert.ok(!(await (await fetch(origin + '/api/status')).text()).includes(joinKey));
      } finally { await browser.close(); }
      const device = await until(async () => {
        const s = await status();
        assert.equal(s.garageJoinEnabled, true);
        assert.equal(s.devices.length, 1);
        const [d] = s.devices;
        assert.equal(d.zone, 'laptop');
        assert.equal(d.capacity, 1024 ** 3);
        assert.equal(d.phase, 'active');
        assert.equal(d.online, true);
        assert.equal(d.fault, null);
        return d;
      }, 110000);
      const seedId = (await cli('node', 'id', '-q')).split('@')[0];
      await cli('layout', 'assign', seedId, '--gateway', '--zone', 'hub');
      await cli('layout', 'apply', '--version', '2');
      const accessKey = 'GK' + randomBytes(12).toString('hex'), secretKey = randomBytes(32).toString('hex');
      await cli('key', 'import', '-n', 'test', accessKey, secretKey, '--yes');
      await cli('bucket', 'create', 'compose-test');
      await cli('bucket', 'allow', 'compose-test', '--read', '--write', '--owner', '--key', 'test');
      const store = `const {createStore}=await import('@roommate/storage');const store=createStore({
        STORAGE_BACKEND:'s3',STORAGE_ENDPOINT:'http://127.0.0.1:3900',STORAGE_REGION:'garage',
        STORAGE_BUCKET:'compose-test',STORAGE_ACCESS_KEY_ID:process.argv[1],STORAGE_SECRET_ACCESS_KEY:process.argv[2]});`;
      const s3 = code => inHub('node', '--input-type=module', '-e', store + code, accessKey, secretKey);
      await until(() => s3("await store.put('sample',(await import('node:stream')).Readable.from(['across the tunnel']));"), 15000);
      const previous = await compose('ps', '-q', 'garage');
      await compose('up', '-d', '--force-recreate');
      assert.notEqual(await compose('ps', '-q', 'garage'), previous);
      await until(async () => {
        const { devices } = await status();
        assert.equal(devices.length, 1);
        assert.equal(devices[0].id, device.id);
        assert.equal(devices[0].nodeId, device.nodeId);
        assert.ok(devices[0].lastSeen > device.lastSeen);
        assert.equal(devices[0].fault, null);
        assert.equal(await s3("console.log(await (await import('node:stream/consumers')).text(await store.get('sample')));"),
          'across the tunnel');
      });
      await writeFile(join(root, '.env'), 'STORAGE_DASHBOARD_PORT=0\nSTORAGE_COORDINATOR_URL=https://hub:8443\nSTORAGE_ZONE=office\nSTORAGE_CAPACITY_GIB=1\n');
      await writeFile(join(root, 'config', 'garage-join-key.txt'), joinKey);
      const second = (...args) => project(name + '-auto', ...args);
      try {
        await second('up', '-d');
        const auto = 'http://' + await second('port', 'garage', '3911');
        await until(async () => {
          const d = await (await fetch(auto + '/api/status')).json();
          assert.equal(d.setupAllowed, false);
          assert.equal(d.state, 'connected');
          assert.equal(d.zone, 'office');
          assert.notEqual(d.id, device.id);
        });
      } finally { await second('down', '--volumes'); }
    } finally {
      await compose('down', '--volumes');
    }
  });

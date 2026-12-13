import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { setTimeout as delay } from 'node:timers/promises';
import { HttpStore } from '@roommate/storage';
import { enroll, run } from '../agent/src/main.mjs';
test(
  'enrolled adapter phones home, serves private bytes and reconnects after a restart',
  { timeout: 10000 },
  async () => {
    const root = await mkdtemp(join(tmpdir(), 'storage-agent-'));
    const state = join(root, 'state'),
      volume = join(root, 'volume');
    await mkdir(state);
    await mkdir(volume);
    const keys = {
      id: randomUUID(),
      publicKey: randomBytes(32).toString('base64'),
      credential: randomBytes(32).toString('base64url'),
    };
    await writeFile(join(state, 'identity.json'), JSON.stringify(keys));
    const original = { ...process.env };
    Object.assign(process.env, {
      STORAGE_AGENT_VOLUME: volume,
      STORAGE_AGENT_STATE: state,
      STORAGE_BACKEND: 'filesystem',
    });
    const profile = {
      role: 'adapter',
      id: randomUUID(),
      address: '127.0.0.2',
      adapterToken: randomBytes(32).toString('hex'),
    };
    let enrollments = 0,
      beats = 0,
      reports = [];
    const hub = createServer(async (req, res) => {
      const body = JSON.parse(await text(req));
      if (req.url === '/devices/enroll') {
        assert.equal(body.invitation, 'test-invite');
        assert.equal(body.publicKey, keys.publicKey);
        enrollments++;
        return res.end(JSON.stringify(profile));
      }
      assert.equal(req.url, '/devices/' + profile.id + '/heartbeat');
      assert.equal(req.headers.authorization, 'Bearer ' + keys.credential);
      reports.push(body);
      beats++;
      res.end('{}');
    });
    hub.listen(0, '127.0.0.1');
    await once(hub, 'listening');
    profile.coordinator = 'http://127.0.0.1:' + hub.address().port;
    const client = new HttpStore('http://' + profile.address + ':3910', profile.adapterToken);
    let controller, agent;
    const start = () => {
      controller = new AbortController();
      agent = run({ connect: async () => {}, signal: controller.signal, interval: 20 });
    };
    const stop = async () => {
      controller?.abort();
      await agent;
    };
    const until = async (condition) => {
      for (let i = 0; i < 180; i++) {
        if (condition()) return;
        await delay(20);
      }
      throw Error('Agent timed out');
    };
    try {
      await enroll({ STORAGE_ENROLL_URL: profile.coordinator, STORAGE_INVITATION: 'test-invite' });
      start();
      await until(() => beats > 0);
      await client.put('test', Readable.from(['device bytes']));
      await stop();
      const previous = beats;
      await enroll({});
      start();
      await until(() => beats > previous);
      assert.equal(await text(await client.get('test')), 'device bytes');
      await rm(join(volume, '.roommate-storage-volume'));
      await until(() => reports.some((r) => r.fault));
      await assert.rejects(client.get('test'));
      assert.equal(enrollments, 1);
    } finally {
      await stop();
      await new Promise((res) => hub.close(res));
      for (const key of ['STORAGE_AGENT_VOLUME', 'STORAGE_AGENT_STATE', 'STORAGE_BACKEND'])
        if (original[key] === undefined) delete process.env[key];
        else process.env[key] = original[key];
      await rm(root, { recursive: true, force: true });
    }
  },
);

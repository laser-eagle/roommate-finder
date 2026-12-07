import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { identity, load, save, tunnel, volumeFree, volume } from './host.mjs';
import { GarageProcess } from './garage.mjs';

async function post(base, path, body, credential) {
  const response = await fetch(new URL(path, base), {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      'content-type': 'application/json',
      ...(credential ? { authorization: 'Bearer ' + credential } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    throw Object.assign(new Error('Coordinator returned ' + response.status), { status: response.status });
  return response.json();
}
export async function enroll(env = process.env, expectedRole) {
  const key = await identity();
  try {
    const existing = await load('profile.json');
    await volumeFree(key.id);
    return existing;
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    if (err.path && !err.path.endsWith('profile.json')) throw err;
  }
  const base = new URL(env.STORAGE_COORDINATOR_URL || env.STORAGE_ENROLL_URL);
  if (expectedRole && (base.username || base.password || base.search || base.hash || base.pathname !== '/'))
    throw new Error('Use the coordinator origin without a path, credentials, or query string');
  if (base.protocol !== 'https:' &&
    !(base.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)))
    throw new Error('Remote enrollment requires HTTPS');
  let joinKey, allocation;
  if (env.STORAGE_JOIN_KEY_FILE || env.STORAGE_JOIN_KEY) {
    joinKey = env.STORAGE_JOIN_KEY_FILE ? (await readFile(env.STORAGE_JOIN_KEY_FILE, 'utf8')).trim() : env.STORAGE_JOIN_KEY;
    if (!/^[\x21-\x7e]{32,1024}$/.test(joinKey || '')) throw new Error('Set a Garage join key of 32 to 1024 printable characters');
    const capacity = Number(env.STORAGE_CAPACITY_GIB) * 1024 ** 3;
    if (!Number.isSafeInteger(capacity) || capacity < 1 || !/^[a-z0-9-]{1,40}$/.test(env.STORAGE_ZONE || ''))
      throw new Error('Set STORAGE_ZONE and a positive STORAGE_CAPACITY_GIB');
    allocation = { zone: env.STORAGE_ZONE, capacity };
  } else if (!env.STORAGE_INVITATION) throw new Error('Configure a Garage join key or an agent invitation');
  await volumeFree(key.id, true);
  const profile = await post(base, '/devices/enroll', {
    ...(allocation || { invitation: env.STORAGE_INVITATION }),
    publicKey: key.publicKey,
    credential: key.credential,
  }, joinKey);
  if (expectedRole && profile.role !== expectedRole) throw new Error('The coordinator returned an incompatible node profile');
  await save('profile.json', JSON.stringify(profile));
  return profile;
}
export async function run({ connect = tunnel, signal, interval = 20000, garageClass = GarageProcess, report = () => {} } = {}) {
  const key = await identity(),
    p = await load('profile.json');
  const garage = p.role === 'garage' ? new garageClass(p) : undefined;
  const abort = new AbortController();
  const shutdown = () => abort.abort();
  if (signal?.aborted) return;
  signal?.addEventListener('abort', shutdown, { once: true });
  for (const event of ['SIGINT', 'SIGTERM']) process.once(event, shutdown);
  let server, refreshEndpoint = false;
  async function stop() {
    if (server) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      server = undefined;
    }
    if (garage) await garage.stop();
  }
  try {
    while (!abort.signal.aborted) {
      let free = 0,
        nodeId,
        fault;
      try {
        try {
          free = await volumeFree(key.id);
        } catch (err) {
          await stop();
          throw err;
        }
        await connect(p, key, refreshEndpoint);
        if (garage) nodeId = await garage.start();
        else if (!server) {
          const env = {
            ...process.env,
            STORAGE_ROOT: join(volume(), 'objects'),
            STORAGE_BACKEND: process.env.STORAGE_BACKEND || 'filesystem',
          };
          if (!['s3', 'filesystem'].includes(env.STORAGE_BACKEND)) throw new Error('Invalid device adapter');
          const { createStore, serveObjects, httpError } = await import('@roommate/storage');
          const store = createStore(env);
          const instance = createServer((req, res) => {
            void volumeFree(key.id)
              .then(() => serveObjects(store, p.adapterToken, req, res))
              .catch((err) => httpError(res, err));
          });
          instance.listen(3910, p.address);
          await once(instance, 'listening');
          server = instance;
        }
      } catch (err) {
        fault = 'Storage unavailable: ' + (err.code ?? err.name);
        console.error(fault);
      }
      try {
        const { phase } = await post(p.coordinator, '/devices/' + p.id + '/heartbeat', { free, fault, nodeId }, key.credential);
        refreshEndpoint = false;
        report({ state: fault ? 'degraded' : 'connected', phase, free, fault, nodeId, lastHeartbeat: Date.now() });
      } catch (err) {
        console.error(err.message);
        refreshEndpoint = true;
        report({ state: [403, 404].includes(err.status) ? 'denied' : 'disconnected', free, nodeId,
          fault: fault || 'Could not send the heartbeat to the coordinator (' + (err.status || 'connection failed') + ')' });
        if ([403, 404].includes(err.status)) {
          await stop();
          break;
        }
      }
      await delay(interval, undefined, { signal: abort.signal }).catch(() => {});
    }
  } finally {
    for (const event of ['SIGINT', 'SIGTERM']) process.off(event, shutdown);
    signal?.removeEventListener('abort', shutdown);
    await stop();
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2] === 'enroll') await enroll();
  else await run();
}

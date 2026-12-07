import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { link, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';

const service = fileURLToPath(new URL('../', import.meta.url));
const state = join(service, 'state/development');
const overlay = join(state, 'hub.env');
const seeds = join(state, 'hub-secrets.env');
const compose = ['compose', '-p', 'roommate-storage-dev', '--env-file', seeds,
  '-f', join(service, 'deploy/development/compose.yaml')];
const nodeImage = 'roommate-garage-node:2.6.0';
const publicURL = 'https://storage-hub:8443';
const credentialNames = ['STORAGE_GARAGE_ADMIN_TOKEN', 'STORAGE_GARAGE_RPC_SECRET', 'STORAGE_GARAGE_JOIN_KEY'];

function docker(args, env = process.env, timeout = 30000) {
  return execFileSync('docker', args, { env, encoding: 'utf8', timeout, windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'] }).trim();
}
async function publish(path, value, exclusive = false) {
  const tmp = path + '.' + randomUUID() + '.tmp';
  await writeFile(tmp, value, { mode: 0o600, flag: 'wx' });
  try {
    if (exclusive) await link(tmp, path);
    else await rename(tmp, path);
  } catch (err) { if (!exclusive || err.code !== 'EEXIST') throw err; }
  finally { await rm(tmp, { force: true }); }
}
function localEngine() {
  const endpoint = process.env.DOCKER_CONTEXT ? undefined : process.env.DOCKER_HOST;
  const url = new URL(endpoint || docker(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']));
  if (!['npipe:', 'unix:'].includes(url.protocol) && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    throw new Error('Select a local Docker engine for the development storage hub.');
  const [type, os] = docker(['info', '--format', '{{.OSType}}|{{.OperatingSystem}}']).split('|');
  if (type !== 'linux') throw new Error('Select Linux containers for the development storage hub.');
  return /docker desktop/i.test(os);
}
async function initSeed(admin, seedId) {
  const api = async (route, body) => {
    const response = await fetch('http://127.0.0.1:13903/v2/' + route, {
      method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + admin, 'content-type': 'application/json' },
      body: body && JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error('Development Garage ' + route + ' returned ' + response.status);
    return response.json();
  };
  let layout;
  for (let i = 0; ; i++) {
    try { layout = await api('GetClusterLayout'); break; }
    catch (err) { if (i === 10) throw err; await delay(400); }
  }
  if (layout.version !== 0) return;
  const role = { id: seedId, zone: 'dev-seed', capacity: 1024 ** 3, tags: ['development'] };
  if (layout.stagedParameters || layout.stagedRoleChanges.some(r =>
    r.id !== role.id || r.zone !== role.zone || r.capacity !== role.capacity || String(r.tags) !== 'development'))
    throw new Error('The development seed already has pending layout changes. Review them before starting.');
  await api('UpdateClusterLayout', { roles: [role] });
  await api('ApplyClusterLayout', { version: 1 });
}
async function prepareNodeDownload() {
  const agent = join(service, 'agent');
  const rendered = docker(['compose', '-f', join(agent, 'compose.yaml'), '-f', join(service, 'deploy/development/node.override.yaml'),
    'config', '--no-normalize', '--no-path-resolution', '--no-interpolate']);
  await publish(join(state, 'node-compose.yaml'), rendered + '\n');
  docker(['build', '-q', '-t', nodeImage, agent], process.env, 120000);
  const id = docker(['image', 'inspect', nodeImage, '--format', '{{.Id}}']);
  const archive = join(agent, 'dist/roommate-garage-node.tar');
  const stamp = join(state, 'node-image-id');
  if (existsSync(archive) && existsSync(stamp) && await readFile(stamp, 'utf8') === id) return;
  await mkdir(join(agent, 'dist'), { recursive: true });
  const tmp = archive + '.' + randomUUID() + '.tmp';
  try { docker(['save', '-o', tmp, nodeImage], process.env, 90000); await rename(tmp, archive); }
  finally { await rm(tmp, { force: true }); }
  await publish(stamp, id);
}
export async function manageDevelopmentHub(action) {
  if (action === 'stop') {
    if (existsSync(seeds)) { localEngine(); docker([...compose, 'stop']); }
    return;
  }
  const storage = { ...parseEnv(await readFile(join(service, '.env'), 'utf8')), ...process.env };
  const external = ['STORAGE_WG_ENDPOINT', 'STORAGE_WG_PUBLIC_KEY', 'STORAGE_WG_INTERFACE', 'STORAGE_WG_SUBNET',
    'STORAGE_PRIVATE_URL', 'STORAGE_GARAGE_ADMIN_URL', 'STORAGE_GARAGE_ADMIN_TOKEN', 'STORAGE_GARAGE_RPC_SECRET',
    'STORAGE_REPLICAS'].some(k => storage[k]);
  if (storage.STORAGE_LOCAL_HUB === 'false' || external) {
    if (existsSync(overlay)) {
      await manageDevelopmentHub('stop');
      await rm(overlay);
    }
    return;
  }
  const desktop = localEngine();
  await mkdir(join(state, 'relay'), { recursive: true, mode: 0o700 });
  if (!existsSync(seeds)) {
    await publish(seeds, credentialNames.map(k => k + '=' + randomBytes(32).toString('hex')).join('\n') + '\n', true);
  }
  const credentials = parseEnv(await readFile(seeds, 'utf8'));
  for (const key of credentialNames) {
    if (!/^[a-f0-9]{64}$/.test(credentials[key] || '')) throw new Error('Invalid generated development credential in ' + key);
  }
  const env = { ...process.env, ...credentials, COORDINATOR_PORT: storage.PORT || '3024',
    COORDINATOR_SOCKET: desktop ? '' : '1' };
  if (!['127.0.0.1', 'localhost', '0.0.0.0'].includes(storage.HOST || '127.0.0.1'))
    throw new Error('Set STORAGE_LOCAL_HUB=false to use a coordinator bound to a custom interface.');
  docker([...compose, 'up', '-d', '--build', '--wait', '--wait-timeout', '45'], env, 150000);
  const hub = docker([...compose, 'ps', '-q', 'hub'], env);
  const wgKey = docker(['exec', hub, 'wg', 'show', 'rf-storage', 'public-key']);
  const seedId = docker([...compose, 'exec', '-T', 'seed', '/garage', 'node', 'id', '-q'], env).split('@')[0];
  await initSeed(credentials.STORAGE_GARAGE_ADMIN_TOKEN, seedId);
  await prepareNodeDownload();
  const values = { ...credentials, STORAGE_DEV_HUB_CONTAINER: docker(['inspect', '--format', '{{.Name}}', hub]).slice(1),
    STORAGE_DEV_HUB_SOCKET: desktop ? '' : './state/development/relay/coordinator.sock',
    STORAGE_DEV_JOIN_URL: publicURL, STORAGE_PRIVATE_URL: 'http://10.78.0.1:3024',
    STORAGE_WG_PUBLIC_KEY: wgKey, STORAGE_WG_ENDPOINT: 'storage-hub:51821', STORAGE_REPLICAS: '1',
    STORAGE_GARAGE_ADMIN_URL: 'http://127.0.0.1:13903' };
  await publish(overlay, Object.entries(values).map(([k, v]) => k + '=' + v).join('\n') + '\n');
  console.log('Local storage hub ready. Open Storage → Devices for the coordinator URL and join key.');
}

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdir } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { enroll, run } from './main.mjs';
import { garageConfig, garageNodeId } from './garage.mjs';
import { dir, exec, load, save, volume } from './host.mjs';
import { nodeDashboard } from './dashboard.mjs';

class ContainerGarage {
  constructor(profile) {
    this.profile = profile;
    this.config = join(dir(), 'garage.toml');
  }
  async start() {
    if (!this.child) {
      const data = join(volume(), 'garage');
      await mkdir(data, { recursive: true, mode: 0o700 });
      await save('garage.toml', garageConfig(this.profile, data, this.profile.address));
      const child = spawn('garage', ['-c', this.config, 'server'], {
        stdio: ['ignore', 'inherit', 'inherit'], env: { PATH: process.env.PATH },
      });
      this.child = child;
      this.closed = new Promise(resolve => child.once('close', () => { this.child = undefined; resolve(); }));
      await once(child, 'spawn');
    }
    const { stdout } = await exec('garage', ['-c', this.config, 'node', 'id', '-q'], { timeout: 5000 });
    return garageNodeId(stdout);
  }
  async stop() {
    const child = this.child;
    if (!child) return;
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 10000);
    try { await this.closed; } finally { clearTimeout(timer); }
  }
}

const stop = new AbortController();
const state = { state: 'starting', setupAllowed: false };
let worker, retry;

function resume(profile) {
  if (profile.role !== 'garage') throw new Error('This image requires a Garage node profile');
  clearTimeout(retry);
  Object.assign(state, { state: 'connecting', setupAllowed: false, fault: null, id: profile.id,
    address: profile.address, zone: profile.zone, capacity: profile.capacity });
  console.info('Starting Garage node ' + profile.id + ' on ' + profile.address);
  worker = run({ garageClass: ContainerGarage, signal: stop.signal, report: update => Object.assign(state, update) })
    .catch(() => Object.assign(state, { state: 'degraded', fault: 'Check the node identity and data volumes, then restart the container.' }));
}

async function setup(config) {
  if (!state.setupAllowed) throw Object.assign(new Error(), { status: 409, publicMessage: 'Setup is already in progress or complete.' });
  Object.assign(state, { state: 'joining', setupAllowed: false, fault: null });
  try {
    resume(await enroll(config, 'garage'));
  } catch (err) {
    const message = err.status === 403 ? 'The coordinator rejected the join key.' :
      err.status ? 'The coordinator returned HTTP ' + err.status + '. Check its Garage configuration.' :
      err.code === 'ERR_INVALID_URL' ? 'Enter a valid coordinator HTTPS URL.' :
      err.message === 'fetch failed' || err.name === 'TimeoutError' ? 'Could not reach the coordinator. Check its URL and TLS certificate.' :
      /^(Set a Garage join key|Set STORAGE_ZONE|Use the coordinator origin|Remote enrollment requires HTTPS|Configure a Garage join key)/.test(err.message)
        ? err.message : 'Check the node configuration, identity volume, and data volume.';
    Object.assign(state, { state: 'setup', setupAllowed: true, fault: message });
    throw Object.assign(new Error(), { status: 400, publicMessage: message,
      transient: err.status >= 500 || err.message === 'fetch failed' || err.name === 'TimeoutError' });
  }
}

async function configureFromEnvironment() {
  const config = { ...process.env };
  if (!config.STORAGE_JOIN_KEY_FILE && !config.STORAGE_JOIN_KEY) {
    const keyPath = '/run/roommate-config/garage-join-key.txt';
    try { await access(keyPath); config.STORAGE_JOIN_KEY_FILE = keyPath; }
    catch (err) { if (err.code !== 'ENOENT') throw err; }
  }
  if (!config.STORAGE_COORDINATOR_URL && !config.STORAGE_ENROLL_URL) return;
  try { await setup(config); } catch (err) {
    if (err.transient && !stop.signal.aborted)
      retry = setTimeout(() => { if (state.setupAllowed) void configureFromEnvironment(); }, 30000);
  }
}

const dashboard = nodeDashboard(() => state, setup);
const closed = once(dashboard, 'close');
// Docker forwards the published loopback port to eth0. Keep the dashboard off the WireGuard interface.
const address = networkInterfaces().eth0?.find(item => item.family === 'IPv4')?.address || '127.0.0.1';
dashboard.listen(3911, address);
for (const event of ['SIGINT', 'SIGTERM']) process.once(event, () => {
  stop.abort();
  clearTimeout(retry);
  dashboard.close();
});

try {
  let profile;
  try { profile = await load('profile.json'); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  if (profile) resume(profile);
  else {
    Object.assign(state, { state: 'setup', setupAllowed: true });
    await configureFromEnvironment();
  }
} catch {
  Object.assign(state, { state: 'degraded', setupAllowed: false, fault: 'Check the saved profile and the node volume permissions.' });
}
await closed;
await worker;

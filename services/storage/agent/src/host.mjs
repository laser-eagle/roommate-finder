import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { mkdir, readFile, writeFile, rename, statfs } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';

export const exec = promisify(execFile);
const wg = process.platform === 'win32' ? join(process.env.ProgramFiles, 'WireGuard', 'wg.exe') : 'wg';
export const dir = () => resolve(process.env.STORAGE_AGENT_STATE || './agent-state');
export const volume = () => resolve(process.env.STORAGE_AGENT_VOLUME || './storage-volume');
export async function save(name, data) {
  const path = join(dir(), name);
  const temporary = path + '.' + randomUUID();
  await writeFile(temporary, data, { mode: 0o600, flag: 'wx' });
  await rename(temporary, path);
}
export async function load(name) {
  return JSON.parse(await readFile(join(dir(), name), 'utf8'));
}
export async function identity() {
  await mkdir(dir(), { recursive: true, mode: 0o700 });
  try {
    return await load('identity.json');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const { stdout } = await exec(wg, ['genkey'], { windowsHide: true });
  const key = stdout.trim();
  const pub = spawn(wg, ['pubkey'], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
  const parts = [];
  pub.stdout.on('data', (chunk) => parts.push(chunk));
  const done = new Promise((resolve, reject) => {
    pub.once('error', reject);
    pub.once('exit', (code) => (code === 0 ? resolve() : reject(new Error('wg pubkey failed'))));
  });
  pub.stdin.end(key + '\n');
  await done;
  const value = {
    id: randomUUID(),
    key,
    publicKey: Buffer.concat(parts).toString().trim(),
    credential: randomBytes(32).toString('base64url'),
  };
  // Publish once. A concurrent setup can never replace an enrolled identity.
  const path = join(dir(), 'identity.json');
  const temp = 'identity-' + randomUUID();
  await save(temp, JSON.stringify(value));
  const { link, unlink } = await import('node:fs/promises');
  try {
    await link(join(dir(), temp), path);
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
  } finally {
    await unlink(join(dir(), temp));
  }
  return load('identity.json');
}
export async function volumeFree(id, initialize = false) {
  const root = volume();
  const sentinel = join(root, '.roommate-storage-volume');
  if (initialize) {
    // An explicit enrollment is the only operation that may claim an existing volume.
    try {
      await writeFile(sentinel, id, { flag: 'wx', mode: 0o600 });
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  }
  if ((await readFile(sentinel, 'utf8')) !== id) throw new Error('Storage volume identity mismatch');
  const fs = await statfs(root);
  return fs.bavail * fs.bsize;
}
export async function tunnel(profile, keys, refreshEndpoint = false) {
  const config = [
    '[Interface]',
    'PrivateKey = ' + keys.key,
    'Address = ' + profile.address + '/32',
    '[Peer]',
    'PublicKey = ' + profile.hubKey,
    'Endpoint = ' + profile.hubEndpoint,
    'AllowedIPs = ' + profile.subnet,
    'PersistentKeepalive = 25',
    '',
  ].join('\n');
  // Profiles originate at the coordinator; reject line breaks before writing wg-quick configuration.
  if (
    [profile.address, profile.hubKey, profile.hubEndpoint, profile.subnet].some(
      (v) => typeof v !== 'string' || /[\r\n]/.test(v),
    )
  )
    throw new Error('Invalid tunnel profile');
  const { stdout } = await exec(wg, ['show', 'all', 'public-key'], { windowsHide: true });
  const interfaces = stdout
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/));
  const active = interfaces.find(([, key]) => key === keys.publicKey);
  if (active) {
    // Docker can assign a new IP to the hub after a development restart.
    if (refreshEndpoint)
      await exec(wg, ['set', active[0], 'peer', profile.hubKey, 'endpoint', profile.hubEndpoint],
        { windowsHide: true, timeout: 5000 });
    return;
  }
  if (interfaces.some(([name]) => name === 'rf-storage'))
    throw new Error('A different storage tunnel is already active');
  await save('rf-storage.conf', config);
  const path = join(dir(), 'rf-storage.conf');
  if (process.platform === 'win32')
    await exec(
      join(process.env.ProgramFiles, 'WireGuard', 'wireguard.exe'),
      ['/installtunnelservice', path],
      { timeout: 20000, windowsHide: true },
    );
  else await exec('wg-quick', ['up', path], { timeout: 20000 });
}

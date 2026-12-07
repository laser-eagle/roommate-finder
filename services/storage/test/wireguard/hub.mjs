import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import { mkdtemp, writeFile, rm, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
const execute = promisify(execFile);
export const docker = async (...args) =>
  (await execute('docker', args, { timeout: 45000, windowsHide: true })).stdout.trim();
export async function until(work, timeout = 55000) {
  const end = Date.now() + timeout;
  for (;;) {
    try {
      return await work();
    } catch (err) {
      if (Date.now() > end) throw err;
      await delay(500);
    }
  }
}

export async function startHub(t, extraEnv = {}) {
  const repo = fileURLToPath(new URL('../../../../', import.meta.url));
  const service = resolve(
    process.env.STORAGE_TEST_HUB_BUNDLE || join(repo, '.temp/storage-hub-test-release'),
  );
  await access(join(service, 'dist/main.js'));
  const name = 'rf-storage-wg-' + randomBytes(5).toString('hex'),
    hub = name + '-hub';
  const admin = randomBytes(32).toString('hex'),
    token = randomBytes(32).toString('hex');
  const root = await mkdtemp(join(tmpdir(), name)),
    containers = [];
  await docker('network', 'create', name);
  t.after(async () => {
    for (const c of containers.reverse()) await docker('rm', '-fv', c);
    await docker('network', 'rm', name);
    await rm(root, { recursive: true, force: true });
  });
  const inHub = (...args) => docker('exec', hub, ...args);
  await docker(
    'create',
    '--name',
    hub,
    '--network',
    name,
    '--network-alias',
    'hub',
    '--cap-add',
    'NET_ADMIN',
    '-p',
    '127.0.0.1::3024',
    '-e',
    'STORAGE_ADMIN_TOKEN=' + admin,
    '-e',
    'STORAGE_SERVICE_TOKEN=' + token,
    '-e',
    'STORAGE_STATE=/control/control.db',
    '-e',
    'STORAGE_BACKEND=filesystem',
    '-e',
    'STORAGE_ROOT=/files',
    '-e',
    'HOST=0.0.0.0',
    '-e',
    'STORAGE_WG_ENDPOINT=hub:51821',
    '-e',
    'STORAGE_PRIVATE_URL=http://10.78.0.1:3024',
    ...Object.entries(extraEnv).flatMap(([key, value]) => ['-e', key + '=' + value]),
    'rf-storage-wg-test',
    'sleep',
    'infinity',
  );
  containers.push(hub);
  await docker('start', hub);
  await inHub(
    'sh',
    '-ec',
    'umask 077; wg genkey > /tmp/wg.key; ip link add rf-storage type wireguard; ip addr add 10.78.0.1/24 dev rf-storage; wg set rf-storage listen-port 51821 private-key /tmp/wg.key; ip link set rf-storage up',
  );
  const hubKey = await inHub('wg', 'show', 'rf-storage', 'public-key');
  await inHub(
    'openssl',
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-days',
    '1',
    '-keyout',
    '/tmp/tls.key',
    '-out',
    '/tmp/ca.crt',
    '-subj',
    '/CN=hub',
    '-addext',
    'subjectAltName=DNS:hub',
  );
  await docker('cp', hub + ':/tmp/ca.crt', join(root, 'ca.crt'));
  await docker('cp', join(service, '.') + '/.', hub + ':/app');
  // Use the current workspace build with the packaged runtime dependencies.
  await docker('cp', join(repo, 'services/storage/dist') + '/.', hub + ':/app/dist');
  const proxy = join(root, 'enroll.mjs');
  await writeFile(
    proxy,
    `import https from 'node:https';import fs from 'node:fs';import http from 'node:http';
  https.createServer({key:fs.readFileSync('/tmp/tls.key'),cert:fs.readFileSync('/tmp/ca.crt')},(req,res)=>{
    if(req.url!=='/devices/enroll'){res.writeHead(404).end();return;}
    const upstream=http.request('http://127.0.0.1:3024/devices/enroll',{method:'POST',headers:req.headers},reply=>{
      res.writeHead(reply.statusCode,reply.headers);reply.pipe(res);});req.pipe(upstream);}).listen(8443);`,
  );
  await docker('cp', proxy, hub + ':/app/enroll.mjs');
  await docker('exec', '-d', hub, 'node', 'enroll.mjs');
  await docker('exec', '-d', '-e', 'STORAGE_WG_PUBLIC_KEY=' + hubKey, hub, 'node', 'dist/main.js');
  const base = 'http://' + (await docker('port', hub, '3024/tcp'));
  const win = process.platform === 'win32';
  const python = execFileSync(win ? 'python -c "import sys; print(sys.executable)"' : 'python3',
    win ? [] : ['-c','import sys; print(sys.executable)'], { shell: win, encoding: 'utf8', windowsHide: true }).trim();
  const panel = spawn(python, ['-u','-c',"import sys; sys.path.insert(0,'admin/developer'); import server; " +
    "http=server.ThreadingHTTPServer(('127.0.0.1',0),server.Handler); print(http.server_port); http.serve_forever()"],
    { cwd: repo, env: { ...process.env, STORAGE_PANEL_URL: base, STORAGE_ADMIN_TOKEN: admin },
      windowsHide: true, stdio: ['ignore','pipe','pipe'] });
  t.after(async () => {
    if (panel.exitCode === null && panel.signalCode === null) { const end = once(panel,'exit'); panel.kill(); await end; }
  });
  const [port] = await once(createInterface({input:panel.stdout}), 'line', { signal: AbortSignal.timeout(10000) });
  const origin = 'http://127.0.0.1:' + port;
  const control = async (path, body) => {
    const res = await fetch(origin + '/api/storage/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { origin, 'x-requested-with': 'RoommateAdmin', 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.ok(res.ok, await res.clone().text());
    return res.json();
  };
  return { name, hub, inHub, root, repo, containers, control, base, origin };
}

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify, parseEnv } from 'node:util';
import pm2 from 'pm2';
import { ensureDeveloperHttps } from './configure-developer-https.mjs';
import { syncDeveloperCertificate } from './sync-developer-certificate.mjs';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const pm2Home = resolve(process.env.PM2_HOME || join(homedir(), '.pm2'));

function docker(args, env, timeout = 15000, stdio = 'pipe') {
  return execFileSync('docker', args, {
    cwd: repository, env, timeout, stdio, encoding: 'utf8', windowsHide: true,
  });
}

async function removeLegacyPanel() {
  const pidFile = join(pm2Home, 'pm2.pid');
  if (!existsSync(pidFile)) return;
  const pid = Number(readFileSync(pidFile, 'utf8').trim());
  if (!Number.isSafeInteger(pid) || pid <= 0) return;
  try { process.kill(pid, 0); } catch (error) {
    if (error.code === 'ESRCH') return;
    throw error;
  }
  try {
    await promisify(pm2.connect.bind(pm2))();
    const apps = await promisify(pm2.list.bind(pm2))();
    for (const app of apps) {
      if (app.name === 'developer-panel' && resolve(app.pm2_env.pm_cwd) === resolve(repository)) {
        await promisify(pm2.delete.bind(pm2))(app.pm_id);
        console.log('Removed the previous PM2 developer panel. Docker now manages it.');
      }
    }
  } finally { pm2.disconnect(); }
}

export async function manageDeveloperPanel(action) {
  if (!['start', 'stop'].includes(action)) throw new Error('Select start or stop.');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('COMPOSE_')));
  env.COMPOSE_IGNORE_ORPHANS = 'true';
  env.DEVELOPER_PANEL_LOG_DIR = resolve(process.env.DEVELOPER_PANEL_LOG_DIR || join(pm2Home, 'logs'));
  env.DEVELOPER_PANEL_UID = String(process.getuid?.() || 1000);
  env.DEVELOPER_PANEL_GID = String(process.getgid?.() || 1000);
  const endpoint = env.DOCKER_CONTEXT ? undefined : env.DOCKER_HOST;
  const address = URL.parse(endpoint || docker(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], env).trim());
  if (!address || !(['unix:', 'npipe:'].includes(address.protocol) ||
      ['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname))) {
    throw new Error('Use a local Docker engine for the Developer panel.');
  }
  const [type, operatingSystem] = docker(['info', '--format', '{{.OSType}}|{{.OperatingSystem}}'], env).trim().split('|');
  if (type !== 'linux') throw new Error('Switch Docker to Linux containers for the Developer panel.');
  const desktop = /docker desktop/i.test(operatingSystem);
  const config = desktop ? 'compose.yaml' : 'compose.linux.yaml';
  const args = ['compose', '--project-name', 'roommate_finder', '--env-file',
    join(repository, 'infrastructure/Development/compose.local.env'),
    '-f', join(repository, 'admin/developer', config)];
  if (action === 'start') {
    const credentialsPath = join(repository, 'infrastructure/Development/MongoDB/.env');
    const storagePath = join(repository, 'services/storage/.env');
    const storage = existsSync(storagePath) ? parseEnv(readFileSync(storagePath, 'utf8')) : {};
    env.STORAGE_ADMIN_TOKEN ||= storage.STORAGE_ADMIN_TOKEN || '';
    env.STORAGE_PANEL_TOKEN ||= storage.STORAGE_PANEL_TOKEN || '';
    env.STORAGE_PANEL_URL ||= 'http://' + (desktop ? 'host.docker.internal' : '127.0.0.1') + ':' + (storage.PORT || 3024);
    const credentials = existsSync(credentialsPath) ? parseEnv(readFileSync(credentialsPath, 'utf8')) : {};
    env.MONGO_GATEWAY_USERNAME = credentials.MONGODB_ADMIN_USERNAME || 'admin';
    env.MONGO_GATEWAY_PASSWORD = credentials.MONGODB_ADMIN_PASSWORD || '';
    const postgresPath = join(repository, 'infrastructure/Development/PostGreSQL/.env');
    const postgres = existsSync(postgresPath) ? parseEnv(readFileSync(postgresPath, 'utf8')) : {};
    env.ADMINER_GATEWAY_USERNAME = postgres.POSTGRES_USER || 'roommate';
    env.ADMINER_GATEWAY_PASSWORD = postgres.POSTGRES_PASSWORD || '';
    env.ADMINER_GATEWAY_DATABASE = postgres.POSTGRES_DB || 'roommate_finder';
    const neo4jPath = join(repository, 'infrastructure/Development/Neo4J/.env');
    const neo4j = existsSync(neo4jPath) ? parseEnv(readFileSync(neo4jPath, 'utf8')) : {};
    env.DEVELOPER_NEO4J_HTTP_PORT = neo4j.NEO4J_HTTP_PORT || '7474';
    env.DEVELOPER_NEO4J_BOLT_PORT = neo4j.NEO4J_BOLT_PORT || '7687';
    ensureDeveloperHttps();
    mkdirSync(env.DEVELOPER_PANEL_LOG_DIR, { recursive: true });
    docker([...args, 'config', '--quiet'], env);
    // Build successfully before removing the old process that owns the panel port.
    docker([...args, 'build', 'developer-panel', 'docs-portal'], env, 180000, 'inherit');
    syncDeveloperCertificate(env);
    await removeLegacyPanel();
    // Certificate changes are outside the image; recreate so the listener loads them.
    docker([...args, 'up', '--detach', '--force-recreate', '--wait', '--wait-timeout', '30', 'developer-panel', 'docs-portal'], env, 45000, 'inherit');
    console.log('Developer panel: https://admin.roommatefinder.local/');
    console.log('Documentation: https://docs.roommatefinder.local/');
  } else {
    docker([...args, 'stop', '--timeout', '10', 'developer-panel', 'docs-portal'], env, 20000, 'inherit');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { await manageDeveloperPanel(process.argv[2] || 'start'); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}

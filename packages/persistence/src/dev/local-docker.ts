import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { repository } from './workspace.js';

interface DatabaseProject {
  folder: string;
  secrets: string[];
}

export interface LocalDatabase {
  environment: Record<string, string>;
  ports: { host_ip: string; published: string; target: number }[];
}

export const developmentDirectory = join(repository, 'infrastructure', 'Development');
export const localProject = 'roommate_finder';
export const localComposeArgs = ['compose', '--project-name', localProject, '-f', join(developmentDirectory, 'compose.yaml')];

// Compose must use this project's configuration files in place of shell overrides.
const dockerEnvironment = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
  !/^(COMPOSE_|POSTGRES_|MONGODB_|NEO4J_)/i.test(key)));

export function dockerOutput(args: string[], timeout = 15_000): string {
  return execFileSync('docker', args, { env: dockerEnvironment, encoding: 'utf8', timeout });
}

export function composeUp(args: string[], ...services: string[]): void {
  execFileSync('docker', [...args, 'up', '--wait', '--wait-timeout', '120', ...services], {
    env: dockerEnvironment,
    stdio: 'inherit',
    timeout: 300_000,
  });
}

export function requireLocalDocker(): void {
  const hostOverride = dockerEnvironment.DOCKER_CONTEXT ? undefined : dockerEnvironment.DOCKER_HOST;
  const endpoint = hostOverride || dockerOutput(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']).trim();
  const address = URL.parse(endpoint);
  if (address && (
    ['unix:', 'npipe:'].includes(address.protocol) ||
    ['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname)
  )) {
    // Database URLs use local DNS aliases before schema or runtime connections open.
    execFileSync(process.execPath, [join(developmentDirectory, 'configure-developer-host.mjs')],
      { timeout: 60_000, stdio: 'inherit', windowsHide: true });
    return;
  }
  throw new Error('Use a local Docker engine for local database commands.');
}

export async function prepareDatabase(project: DatabaseProject): Promise<void> {
  const directory = join(developmentDirectory, project.folder);
  const envFile = join(directory, '.env');
  try {
    await readFile(envFile);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;

    const template = await readFile(join(directory, '.env.example'), 'utf8');
    const contents = project.secrets.reduce((config, key) =>
      config.replace(new RegExp(`^${key}=`, 'm'), `${key}=${randomBytes(32).toString('hex')}`), template);
    try {
      await writeFile(envFile, contents, { flag: 'wx', mode: 0o600 });
      console.log(`Created local configuration for ${project.folder}.`);
    } catch (writeError) {
      if ((writeError as NodeJS.ErrnoException).code !== 'EEXIST') throw writeError;
    }
  }
}

export function localAddress(database: LocalDatabase, port: number): string {
  const binding = database.ports.find(entry => entry.target === port && entry.host_ip === '127.0.0.1');
  if (!binding?.published) throw new Error(`Expected a published loopback port for database port ${port}.`);
  const hostname = port === 5432 ? 'postgres.db.local' : port === 27017 ? 'mongo.db.local'
    : port === 7687 ? 'neo4j.db.local' : '127.0.0.1';
  return `${hostname}:${binding.published}`;
}

export function userInfo(username: string, password: string): string {
  return `${encodeURIComponent(username)}:${encodeURIComponent(password)}`;
}

export function postgresAdminUrl(database: LocalDatabase): string {
  const { POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB } = database.environment;
  return `postgresql://${userInfo(POSTGRES_USER, POSTGRES_PASSWORD)}@${localAddress(database, 5432)}/${encodeURIComponent(POSTGRES_DB)}`;
}

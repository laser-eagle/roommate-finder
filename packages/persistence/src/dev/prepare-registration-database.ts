import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { prepareGraphRuntime } from './graph-runtime.js';
import { postgresNamespace } from '../schema/catalog.js';
import { applySchemaPlans, reportSchemaError } from '../schema/cli.js';
import { createPostgresSource } from '../schema/postgresql.js';
import {
  composeUp, developmentDirectory, dockerOutput, localAddress, localProject, postgresAdminUrl,
  prepareDatabase, requireLocalDocker, type LocalDatabase,
} from './local-docker.js';
import { loadService, repository } from './workspace.js';

const owners = ['authentication', 'profiles', 'accounts'] as const;
const secretsDirectory = join(repository, '.secrets');
const runtimeFile = join(secretsDirectory, 'registration-database.env');

async function readRuntimeUrls(): Promise<NodeJS.Dict<string>> {
  try {
    return parseEnv(await readFile(runtimeFile, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return {};
  }
}

async function writeRuntimeUrls(contents: string): Promise<void> {
  await mkdir(secretsDirectory, { recursive: true, mode: 0o700 });
  const temporaryFile = `${runtimeFile}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryFile, contents, { flag: 'wx', mode: 0o600 });
    await rename(temporaryFile, runtimeFile);
  } finally {
    await rm(temporaryFile, { force: true });
  }
}

async function prepareRuntime(adminUrl: string): Promise<void> {
  const env = { POSTGRES_URL: adminUrl };
  const plans = (await Promise.all(owners.map(owner => loadService(owner))))
    .flatMap(owner => owner.plans).filter(plan => plan.store === 'postgresql');
  const source = await createPostgresSource(plans[0], adminUrl);
  await source.initialize();

  try {
    await source.transaction(async manager => {
      // Serialize schema grants and credential writes across concurrent local starts.
      await manager.query("SET LOCAL lock_timeout = '30s'");
      await manager.query("SELECT pg_advisory_xact_lock(hashtext('roommate-local-registration'))");
      await applySchemaPlans(plans, 'ensure', env);
      await applySchemaPlans(plans, 'grant-runtime', env);

      const previous = await readRuntimeUrls();
      const entries = [];
      for (const owner of owners) {
        const key = `REGISTRATION_${owner.toUpperCase()}_DATABASE_URL`;
        const namespace = postgresNamespace(owner);
        const login = `roommate_local_registration_${namespace}`;
        const savedPassword = URL.parse(previous[key] ?? previous[`REGISTRATION_${namespace.toUpperCase()}_DATABASE_URL`] ?? '')?.password;
        const password = savedPassword && /^[a-f0-9]{64}$/.test(savedPassword)
          ? savedPassword : randomBytes(32).toString('hex');
        const [row] = await manager.query<{ present: boolean }[]>(
          'SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS present', [login],
        );
        // Role names come from the fixed owners above. Passwords are validated hex.
        const action = row.present ? 'ALTER' : 'CREATE';
        await manager.query(`${action} ROLE ${login} WITH LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${password}'`);
        await manager.query(`GRANT roommate_${namespace}_runtime TO ${login}`);
        const url = new URL(adminUrl);
        url.username = login;
        url.password = password;
        entries.push(`${key}=${url.href}`);
      }
      await writeRuntimeUrls(`${entries.join('\n')}\n`);
    });
  } finally {
    await source.destroy();
  }
}

try {
  requireLocalDocker();
  await prepareDatabase({ folder: 'PostGreSQL', secrets: ['POSTGRES_PASSWORD'] });
  const postgresDirectory = join(developmentDirectory, 'PostGreSQL');
  const projectArgs = ['compose', '--project-name', localProject];
  const localEnv = ['--env-file', join(developmentDirectory, 'compose.local.env')];
  const postgresArgs = [
    ...projectArgs, '--env-file', join(postgresDirectory, '.env'), ...localEnv,
    '-f', join(postgresDirectory, 'compose.yaml'),
  ];
  const config = JSON.parse(dockerOutput([...postgresArgs, 'config', '--format', 'json'])) as {
    services: { postgresql: LocalDatabase };
  };
  composeUp(postgresArgs, 'postgresql', 'adminer');
  const postgres = postgresAdminUrl(config.services.postgresql);
  await prepareRuntime(postgres);
  await prepareDatabase({ folder: 'Neo4J', secrets: [] });
  const neoDirectory = join(developmentDirectory, 'Neo4J');
  const neoArgs = [...projectArgs, '--env-file', join(neoDirectory, '.env'), ...localEnv, '-f', join(neoDirectory, 'compose.yaml')];
  const neoConfig = JSON.parse(dockerOutput([...neoArgs, 'config', '--format', 'json']));
  composeUp(neoArgs, 'neo4j');
  const graphEnv = { POSTGRES_URL: postgres, NEO4J_URL: 'bolt://' + localAddress(neoConfig.services.neo4j, 7687), NEO4J_AUTH: 'none' };
  const { plans } = await loadService('graph');
  await applySchemaPlans(plans, 'ensure', graphEnv);
  const sql = plans.filter(plan => plan.store === 'postgresql');
  await applySchemaPlans(sql, 'grant-runtime', graphEnv);
  await prepareGraphRuntime(sql[0], graphEnv);
  composeUp([...projectArgs, ...localEnv, '-f', join(developmentDirectory, 'registration-e2e', 'compose.yaml')], 'mailpit');
} catch (error) {
  reportSchemaError(error);
}

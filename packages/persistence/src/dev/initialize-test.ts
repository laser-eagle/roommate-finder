import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs, parseEnv } from 'node:util';
import { applySchemaPlans, reportSchemaError, schemaConnectionVariables } from '../schema/cli.js';
import type { Store } from '../schema/types.js';
import { loadWorkspaceSchemaPlans, repository } from './workspace.js';

try {
  const { values } = parseArgs({ options: { config: { type: 'string' } } });
  const envFile = resolve(repository, values.config ?? '.env.test');
  const contents = await readFile(envFile, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') throw new Error(`Test database configuration file not found: ${envFile}`);
    throw error;
  });
  const env = parseEnv(contents);
  const stores = (Object.keys(schemaConnectionVariables) as Store[]).filter(store =>
    schemaConnectionVariables[store].some(variable => env[variable] !== undefined));
  if (!stores.length) throw new Error('Set at least one database connection in the test environment file.');

  if (stores.includes('postgresql')) {
    const url = URL.parse(env.POSTGRES_URL ?? '');
    if (!url || !['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2) {
      throw new Error('Set POSTGRES_URL to a PostgreSQL URL that names the test database.');
    }
  }
  if (stores.includes('neo4j') && !env.NEO4J_DATABASE) {
    throw new Error('Set NEO4J_DATABASE to the name of the test database.');
  }

  const plans = (await loadWorkspaceSchemaPlans()).filter(plan => stores.includes(plan.store));
  await applySchemaPlans(plans, 'init', env);
} catch (error) {
  reportSchemaError(error);
}

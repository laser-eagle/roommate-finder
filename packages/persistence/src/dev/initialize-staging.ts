import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { reportSchemaError } from '../schema/cli.js';
import { rebuildStagingPostgres } from './rebuild-staging.js';
import { loadWorkspaceSchemaPlans, repository } from './workspace.js';

try {
  const env = parseEnv(await readFile(resolve(repository, '.env.test'), 'utf8').catch(error => {
    if (error.code === 'ENOENT') throw new Error('Staging database configuration file .env.test is missing.');
    throw error;
  }));
  const plans = (await loadWorkspaceSchemaPlans()).filter(plan => plan.store === 'postgresql');
  await rebuildStagingPostgres(plans, env.POSTGRES_URL);
} catch (error) {
  reportSchemaError(error);
}

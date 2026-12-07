import { applySchemaPlans } from '../schema/cli.js';
import { loadService } from './workspace.js';

const postgresUrl = process.env.REGISTRATION_TEST_DATABASE_URL;
const graphUrl = process.env.REGISTRATION_TEST_NEO4J_URL;
if (!postgresUrl || !graphUrl) {
  throw new Error('The registration fixture requires both disposable database URLs.');
}

for (const name of ['authentication', 'profiles', 'accounts', 'graph']) {
  const { plans } = await loadService(name);
  await applySchemaPlans(plans, 'init', {
    POSTGRES_URL: postgresUrl, NEO4J_URL: graphUrl, NEO4J_AUTH: 'none',
  });
}

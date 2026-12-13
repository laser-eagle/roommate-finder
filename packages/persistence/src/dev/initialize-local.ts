import { parseArgs } from 'node:util';
import { applySchemaPlans, reportSchemaError } from '../schema/cli.js';
import {
  composeUp, dockerOutput, localAddress, localComposeArgs, localProject, postgresAdminUrl,
  prepareDatabase, requireLocalDocker, userInfo, type LocalDatabase,
} from './local-docker.js';
import { rebuildLocalDatabases, type ComposeVolume } from './rebuild-local.js';
import { loadWorkspaceSchemaPlans } from './workspace.js';
import { prepareGraphRuntime } from './graph-runtime.js';

try {
  const { values } = parseArgs({ options: { rebuild: { type: 'boolean' } } });
  requireLocalDocker();
  await prepareDatabase({
    folder: 'PostGreSQL', secrets: ['POSTGRES_PASSWORD'],
  });
  await prepareDatabase({
    folder: 'MongoDB',
    secrets: ['MONGODB_PASSWORD', 'MONGODB_ADMIN_PASSWORD', 'MONGODB_ADMIN_COOKIE_SECRET', 'MONGODB_ADMIN_SESSION_SECRET'],
  });
  await prepareDatabase({
    folder: 'Neo4J', secrets: [],
  });

  const config = JSON.parse(dockerOutput([...localComposeArgs, 'config', '--format', 'json'])) as {
    services: Record<string, LocalDatabase>;
    volumes: Record<string, ComposeVolume>;
  };
  const { postgresql, mongodb, neo4j } = config.services;

  const { MONGO_INITDB_ROOT_USERNAME, MONGO_INITDB_ROOT_PASSWORD } = mongodb.environment;
  const env = {
    POSTGRES_URL: postgresAdminUrl(postgresql),
    MONGODB_URL: `mongodb://${userInfo(MONGO_INITDB_ROOT_USERNAME, MONGO_INITDB_ROOT_PASSWORD)}@${localAddress(mongodb, 27017)}/?authSource=admin&directConnection=true`,
    NEO4J_URL: `bolt://${localAddress(neo4j, 7687)}`,
    NEO4J_AUTH: 'none',
    NEO4J_DATABASE: 'neo4j',
  };

  const plans = await loadWorkspaceSchemaPlans();
  if (values.rebuild) {
    console.log('Rebuilding the local PostgreSQL, MongoDB, and Neo4j databases.');
    rebuildLocalDatabases(dockerOutput, localComposeArgs, localProject, config.volumes);
  }
  composeUp(localComposeArgs);
  await applySchemaPlans(plans, 'ensure', env);
  await prepareGraphRuntime(plans.find(plan => plan.service === 'graph' && plan.store === 'postgresql')!, env);
} catch (error) {
  reportSchemaError(error);
}

import { reportSchemaError } from '../schema/cli.js';
import { dockerOutput, localComposeArgs, requireLocalDocker } from './local-docker.js';

try {
  requireLocalDocker();
  dockerOutput([
    ...localComposeArgs, 'stop', '--timeout', '30',
    'postgresql', 'adminer', 'mongodb', 'mongo-express', 'neo4j', 'mailpit',
  ], 120_000);
  console.log('Local Docker services stopped. Containers and database volumes are retained.');
} catch (error) {
  reportSchemaError(error);
}

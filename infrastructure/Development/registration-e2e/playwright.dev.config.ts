import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { registrationConfig } from './playwright.config.js';

const runtimeFile = new URL('../../../.secrets/registration-database.env', import.meta.url);
const runtime = parseEnv(readFileSync(runtimeFile, 'utf8'));

function composeDatabaseUrl(service: string, value?: string): string {
  const url = URL.parse(value ?? runtime[`REGISTRATION_${service.toUpperCase()}_DATABASE_URL`] ?? (service === 'authentication' ? runtime.REGISTRATION_AUTH_DATABASE_URL : undefined) ?? '');
  if (!url || url.protocol !== 'postgresql:' || !url.username || !url.password || url.pathname.length < 2) {
    throw new Error(`Missing or invalid local registration database URL for ${service}.`);
  }
  // The provisioner writes host endpoints. Containers reach the same database over the Compose network.
  url.hostname = 'postgresql';
  url.port = '5432';
  return url.href;
}

const graph = parseEnv(readFileSync(new URL('../../../.secrets/graph-database.env', import.meta.url), 'utf8'));
export default registrationConfig({
  authentication: composeDatabaseUrl('authentication'),
  profiles: composeDatabaseUrl('profiles'),
  accounts: composeDatabaseUrl('accounts'),
}, 'developer', {
  POSTGRES_RUNTIME_URL: composeDatabaseUrl('graph', graph.POSTGRES_RUNTIME_URL),
  NEO4J_RUNTIME_URL: 'bolt://neo4j:7687', NEO4J_RUNTIME_AUTH: 'none',
}, { AUTHORIZATION_NEO4J_URL: 'bolt://neo4j:7687' });

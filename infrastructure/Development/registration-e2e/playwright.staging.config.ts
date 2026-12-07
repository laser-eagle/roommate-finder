import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { registrationConfig } from './playwright.config.js';

const envFile = new URL('../../../.env.test', import.meta.url);
const staging = parseEnv(readFileSync(envFile, 'utf8'));
const connectionString = process.env.REGISTRATION_E2E_POSTGRES_URL ??
  staging.POSTGRES_URL;
const databaseUrl = URL.parse(connectionString ?? '');

if (!databaseUrl || !['postgres:', 'postgresql:'].includes(databaseUrl.protocol) ||
    !databaseUrl.hostname || databaseUrl.pathname.length < 2) {
  throw new Error('Set POSTGRES_URL in .env.test or REGISTRATION_E2E_POSTGRES_URL to a PostgreSQL URL that names the staging database.');
}

const readerEnv = Object.fromEntries(['URL', 'USER', 'PASSWORD', 'DATABASE'].flatMap(field => {
  const key = 'AUTHORIZATION_NEO4J_' + field;
  const value = process.env[key] || staging[key];
  return value ? [[key, value]] : [];
}));
readerEnv.AUTHORIZATION_NEO4J_URL ||= staging.NEO4J_URL;
if (!readerEnv.AUTHORIZATION_NEO4J_URL) throw new Error('Configure the staging authorization graph URL.');

export default registrationConfig({ authentication: databaseUrl.href, profiles: databaseUrl.href, accounts: databaseUrl.href }, 'staging', undefined, readerEnv);

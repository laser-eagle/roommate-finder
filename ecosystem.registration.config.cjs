const { readFileSync } = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');

const host = '127.0.0.1';
const ports = { authorization: 3122, geoip: 3123, authentication: 3101, profiles: 3118, accounts: 3104, gateway: 3100, smtp: 31025, web: 5174 };
const origin = (service) => `http://${host}:${ports[service]}`;
const contextKeys = path.join(__dirname, '.secrets', 'request-context');
const database = parseEnv(readFileSync(path.join(__dirname, '.secrets', 'registration-database.env'), 'utf8'));
const graph = parseEnv(readFileSync(path.join(__dirname, '.secrets', 'graph-database.env'), 'utf8'));
const databaseEnv = (service) => ({ POSTGRES_RUNTIME_URL: database[`REGISTRATION_${service.toUpperCase()}_DATABASE_URL`] ?? (service === 'authentication' ? database.REGISTRATION_AUTH_DATABASE_URL : undefined) });
const publicOrigin = process.env.REGISTRATION_PUBLIC_ORIGIN || origin('web');

function service(name, env = {}) {
  const envFiles = [path.join(contextKeys, 'public-keys.env'), path.join(contextKeys, name + '.env')];
  if (name === 'accounts') envFiles.push(path.join(contextKeys, 'account-email-proof.env'));
  return {
    name,
    cwd: path.join(__dirname, 'services', name),
    script: 'dist/main.js',
    node_args: [...envFiles.map(file => `--env-file=${file}`), '--import', '../../tools/build-contracts.mjs'],
    env: { AUTHORIZATION_URL: origin('authorization'), ROOMMATE_PM2_WATCH_CONTRACTS: '1', HOST: host, PORT: String(ports[name]), ...env },
    // Watch the parent so a clean build can replace the entire dist directory.
    watch: ['.'],
    ignore_watch: ['!(dist)'],
    watch_delay: 2000,
    watch_options: { awaitWriteFinish: { stabilityThreshold: 500 } },
    restart_delay: 1000,
    min_uptime: '10s',
    max_restarts: 5,
  };
}

module.exports = {
  host,
  ports,
  apps: [
    {
      name: 'graph',
      cwd: path.join(__dirname, 'services', 'graph'),
      script: 'dist/main.js',
      node_args: ['--env-file=../../.secrets/graph-database.env', '--env-file=../../.secrets/request-context/public-keys.env', '--env-file=../../.secrets/request-context/graph.env'],
      env: { AUTHORIZATION_URL: `http://${host}:${ports.authorization}`, HOST: host, PORT: '3021' },
      restart_delay: 1000,
      watch: ['dist'],
      watch_delay: 2000,
    },
    service('authorization', { AUTHORIZATION_NEO4J_URL: process.env.AUTHORIZATION_NEO4J_URL || graph.NEO4J_RUNTIME_URL }),
    service('geoip'),
    service('authentication', databaseEnv('authentication')),
    service('profiles', databaseEnv('profiles')),
    service('accounts', {
      ...databaseEnv('accounts'),
      AUTHENTICATION_RPC_URL: origin('authentication'),
      PROFILES_RPC_URL: origin('profiles'),
      REGISTRATION_SMTP_URL: `smtp://${host}:${ports.smtp}`,
      REGISTRATION_EMAIL_FROM: 'Roommate Finder <registration@example.test>',
      REGISTRATION_PUBLIC_ORIGIN: publicOrigin,
    }),
    service('gateway', {
      PROFILES_RPC_URL: origin('profiles'), ACCOUNTS_HTTP_URL: origin('accounts'),
      AUTHENTICATION_RPC_URL: origin('authentication'), REGISTRATION_PUBLIC_ORIGIN: publicOrigin,
      GEOIP_RPC_URL: process.env.GEOIP_RPC_URL || origin('geoip'),
      GEOIP_TRUSTED_PROXIES: process.env.GEOIP_TRUSTED_PROXIES ?? 'loopback',
    }),
  ],
};

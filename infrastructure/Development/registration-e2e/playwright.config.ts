import { generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import { host, origin, ports } from './origins.js';
import { stopDisposableDatabases } from './disposable-databases.mjs';

const workspace = new URL('../../../', import.meta.url);

type DatabaseService = 'authentication' | 'profiles' | 'accounts';

export function registrationConfig(databaseUrls?: Record<DatabaseService, string>, target: 'developer' | 'staging' = 'developer', graphEnv?: Record<string, string>, readerEnv: Record<string, string> = {}) {
  const traceDirectory = fileURLToPath(new URL(`.temp/registration-traces/${target}/${randomUUID()}`, workspace));
  const disposableUrl = `postgresql://postgres:${randomBytes(24).toString('hex')}@${host}:${ports.database}/postgres`;
  const keys = new Map(['geoip','graph','authorization','gateway','accounts','profiles','authentication'].map(name => [
    name, generateKeyPairSync('ec', { namedCurve: 'P-256' }),
  ] as const));
  const publicKeys = Object.fromEntries([...keys].map(([name, pair]) => [
    name, pair.publicKey.export({ format: 'pem', type: 'spki' }).toString(),
  ]));

  function service(name: 'geoip' | 'graph' | 'authorization' | 'authentication' | 'profiles' | 'accounts' | 'gateway', env: Record<string, string>) {
    return {
      name,
      command: 'node --import ../../infrastructure/Development/registration-e2e/capture-traces.mjs dist/main.js',
      cwd: fileURLToPath(new URL(`services/${name}/`, workspace)),
      port: ports[name],
      env: {
        HOST: host,
        AUTHORIZATION_URL: origin('authorization'),
        PORT: String(ports[name]),
        REGISTRATION_TRACE_DIRECTORY: traceDirectory,
        SERVICE_CONTEXT_PUBLIC_KEYS: JSON.stringify(publicKeys),
        SERVICE_CONTEXT_PRIVATE_KEY: keys.get(name)!.privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
        ...env,
      },
    };
  }

  const bolt = 'bolt://' + host + ':' + ports.neo4j;
  if (!databaseUrls) {
    graphEnv = { POSTGRES_RUNTIME_URL: disposableUrl, NEO4J_RUNTIME_URL: bolt, NEO4J_RUNTIME_AUTH: 'none' };
    readerEnv = { AUTHORIZATION_NEO4J_URL: bolt };
    // Playwright skips global teardown when a web server fails to start.
    process.once('exit', () => stopDisposableDatabases(traceDirectory));
  }
  const localDatabase = {
    name: 'Registration databases',
    command: 'node disposable-databases.mjs',
    cwd: fileURLToPath(new URL('.', import.meta.url)),
    wait: { stdout: /Registration database schemas ready/ },
    timeout: 120000,
    env: { REGISTRATION_TRACE_DIRECTORY: traceDirectory, REGISTRATION_TEST_DATABASE_URL: disposableUrl, REGISTRATION_TEST_NEO4J_URL: bolt },
  };

  return defineConfig({
    testDir: '.',
    metadata: { traceDirectory, target },
    globalTeardown: './publish-traces.mjs',
    testMatch: 'registration.spec.ts',
    outputDir: fileURLToPath(new URL('.temp/registration-e2e/', workspace)),
    use: { baseURL: origin('web') },
    webServer: [
      {
        name: 'Mailpit',
        command: 'mailpit --disable-version-check',
        url: `${origin('mailpit')}/readyz`,
        reuseExistingServer: true,
        env: {
          MP_UI_BIND_ADDR: `${host}:${ports.mailpit}`,
          MP_SMTP_BIND_ADDR: `${host}:${ports.smtp}`,
          MP_DATABASE: '',
        },
      },
      ...(databaseUrls ? [] : [localDatabase]),
      service('authorization', readerEnv),
      ...(graphEnv ? [service('graph', graphEnv)] : []),
      service('geoip', {}),
      service('authentication', { POSTGRES_RUNTIME_URL: databaseUrls?.authentication ?? disposableUrl }),
      service('profiles', { POSTGRES_RUNTIME_URL: databaseUrls?.profiles ?? disposableUrl }),
      service('accounts', {
        ACCOUNT_EMAIL_PROOF_SECRET: randomBytes(32).toString('hex'),
        POSTGRES_RUNTIME_URL: databaseUrls?.accounts ?? disposableUrl,
        AUTHENTICATION_RPC_URL: origin('authentication'),
        PROFILES_RPC_URL: origin('profiles'),
        REGISTRATION_SMTP_URL: `smtp://${host}:${ports.smtp}`,
        REGISTRATION_EMAIL_FROM: 'Roommate Finder <registration@example.test>',
        REGISTRATION_PUBLIC_ORIGIN: origin('web'),
      }),
      service('gateway', {
        GEOIP_RPC_URL: origin('geoip'),
        PROFILES_RPC_URL: origin('profiles'),
        ACCOUNTS_HTTP_URL: origin('accounts'),
        AUTHENTICATION_RPC_URL: origin('authentication'),
        REGISTRATION_PUBLIC_ORIGIN: origin('web'),
        GOOGLE_SIGNUP_ENABLED: 'false',
      }),
      {
        name: 'Web',
        command: `node --import ../../tools/build-contracts.mjs node_modules/vite/bin/vite.js --host ${host} --port ${ports.web} --strictPort`,
        cwd: fileURLToPath(new URL('services/web/', workspace)),
        url: `${origin('web')}/signup`,
        env: { REGISTRATION_GATEWAY_URL: origin('gateway') },
      },
    ],
  });
}

export default registrationConfig();

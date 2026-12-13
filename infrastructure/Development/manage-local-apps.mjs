import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import pm2 from 'pm2';
import { manageDeveloperPanel } from './manage-developer-panel.mjs';
import { manageDevelopmentHub } from '../../services/storage/tools/development-hub.mjs';

const repository = fileURLToPath(new URL('../../', import.meta.url));
const persistence = 'packages/persistence/dist/dev';
const services = ['authorization', 'authentication', 'profiles', 'accounts', 'gateway', 'geoip', 'graph'];
const connect = promisify(pm2.connect.bind(pm2));
const list = promisify(pm2.list.bind(pm2));
const remove = promisify(pm2.delete.bind(pm2));
const start = promisify(pm2.start.bind(pm2));

function run(script) {
  execFileSync(process.execPath, [script], { cwd: repository, stdio: 'inherit', windowsHide: true });
}

async function removeApps(names) {
  for (const app of await list()) {
    if (names.includes(app.name)) await remove(app.pm_id);
  }
}

async function manage() {
  const { positionals: [action], values } = parseArgs({
    allowPositionals: true,
    options: { registration: { type: 'boolean' } },
  });
  const registrationOnly = values.registration;
  const backends = registrationOnly ? services : [...services, 'storage'];
  const apps = registrationOnly ? backends : [...backends, 'web', 'web-preview', 'developer-panel'];
  const legacyApps = [
    'auth', 'registration-auth',
    ...services.map(name => `registration-${name}`),
    ...(!registrationOnly ? ['roommate-finder-web'] : []),
  ];

  if (action === 'start') {
    const buildCommand = registrationOnly ? 'pnpm registration:build' : 'pnpm build';
    const required = [
      ...backends.map(name => `services/${name}/dist/main.js`),
      `${persistence}/prepare-registration-database.js`,
      ...(!registrationOnly ? [`${persistence}/initialize-local.js`, 'services/web/dist/index.html'] : []),
    ];
    const missing = required.find(file => !existsSync(join(repository, file)));
    if (missing) throw new Error(`Missing build output ${missing}. Run ${buildCommand} before starting.`);

    if (!registrationOnly) run(`${persistence}/initialize-local.js`);
    if (!registrationOnly) {
      run('services/storage/tools/prepare-development.mjs');
      await manageDevelopmentHub('start');
    }
    run('infrastructure/Development/prepare-registration.mjs');
  } else if (action !== 'stop') {
    throw new Error('Select start or stop.');
  }

  await connect();
  try {
    if (action === 'start') {
      // PM2 creates file watchers when it registers an app, not on an in-place restart.
      await removeApps([...backends, ...legacyApps]);
      const config = registrationOnly ? 'ecosystem.registration.config.cjs' : 'ecosystem.dev.config.cjs';
      await start(join(repository, config));
    } else {
      // Removing the entries also prevents pending file-watch events from restarting them.
      await removeApps([...apps, ...legacyApps]);
    }
  } finally {
    pm2.disconnect();
  }

  if (!registrationOnly) {
    await manageDeveloperPanel(action);
    if (action === 'start') console.log('Web app: https://roommatefinder.local/');
    if (action === 'stop') {
      await manageDevelopmentHub('stop');
      run(`${persistence}/stop-local.js`);
    }
  }
}

try {
  await manage();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

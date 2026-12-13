import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const composeFile = fileURLToPath(new URL('compose.disposable.yaml', import.meta.url));

function compose(directory, args, options) {
  const id = basename(directory);
  if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(id)) throw new Error('Invalid registration test run ID.');
  execFileSync('docker', ['compose', '-p', 'registration-test-' + id, '-f', composeFile, ...args], {
    stdio: 'inherit', windowsHide: true, ...options,
  });
}

export function stopDisposableDatabases(directory) {
  const marker = join(directory, '.disposable-databases');
  if (!existsSync(marker)) return;
  compose(directory, ['down', '--volumes', '--timeout', '2'], { timeout: 30000 });
  unlinkSync(marker);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const directory = process.env.REGISTRATION_TRACE_DIRECTORY;
  const sql = new URL(process.env.REGISTRATION_TEST_DATABASE_URL);
  const graph = new URL(process.env.REGISTRATION_TEST_NEO4J_URL);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, '.disposable-databases'), '', { flag: 'wx' });
  try {
    compose(directory, ['up', '--wait', '--wait-timeout', '75'], {
      timeout: 100000,
      env: { ...process.env, POSTGRES_PASSWORD: sql.password, REGISTRATION_TEST_SQL_PORT: sql.port, REGISTRATION_TEST_BOLT_PORT: graph.port },
    });
    await import('../../../packages/persistence/dist/dev/registration-postgres.js');
    console.log('Registration database schemas ready');
    process.stdin.resume();
  } catch (error) {
    stopDisposableDatabases(directory);
    throw error;
  }
}

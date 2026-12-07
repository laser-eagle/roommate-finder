import { mkdir, link, readFile, unlink, writeFile } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Existing operator configuration takes precedence. Prepare an isolated local namespace
// on the first full developer startup. Publish complete credentials atomically.
const root = new URL('../', import.meta.url);
const file = new URL('.env', root);
try { await readFile(file); }
catch (error) {
  if (error.code !== 'ENOENT') throw error;
  const dir = new URL('state/development/', root);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const temp = new URL(randomUUID() + '.tmp', dir);
  const token = () => randomBytes(32).toString('hex');
  const destinations = [];
  for (const name of ['replacement', 'alternate-backups']) {
    const path = fileURLToPath(new URL(name, dir));
    await mkdir(path, { recursive: true, mode: 0o700 });
    destinations.push({ BACKEND: 'filesystem', ROOT: path });
  }
  const config = ['HOST=127.0.0.1', 'PORT=3024', 'STORAGE_STATE=./state/development/control.db',
    'STORAGE_BACKEND=filesystem', 'STORAGE_ROOT=./state/development/objects',
    'BACKUP_BACKEND=filesystem', 'BACKUP_ROOT=./state/development/backups', 'STORAGE_STANDALONE=true',
    'STORAGE_APPROVED_DESTINATIONS=' + JSON.stringify(destinations),
    'STORAGE_ADMIN_TOKEN=' + token(), 'STORAGE_SERVICE_TOKEN=' + token(), 'STORAGE_PANEL_TOKEN=' + token(),
    'STORAGE_PROFILE_KEY=' + token(), ''].join('\n');
  await writeFile(temp, config, { flag: 'wx', mode: 0o600 });
  try { await link(temp, file); }
  catch (err) { if (err.code !== 'EEXIST') throw err; }
  finally { await unlink(temp); }
}

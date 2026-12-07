import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import { link, mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';

const directory = new URL('../../.secrets/request-context/', import.meta.url);
await mkdir(directory, { recursive: true, mode: 0o700 });

// Publish complete files. A second preparation process must reuse the first process's key.
async function persistent(file, generate) {
  try { return await readFile(file, 'utf8'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const temp = new URL(randomUUID() + '.tmp', directory);
  await writeFile(temp, await generate(), { mode: 0o600, flag: 'wx' });
  try { await link(temp, file); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  finally { await unlink(temp); }
  return readFile(file, 'utf8');
}

const services = new URL('../../services/', import.meta.url);
const publicKeys = {};
for (const entry of await readdir(services, { withFileTypes: true })) {
  if (!entry.isDirectory() || entry.name === 'web') continue;
  try { await readFile(new URL(entry.name + '/package.json', services), 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') continue; throw error; }
  const text = await persistent(new URL(entry.name + '.env', directory), async () => {
    if (entry.name === 'authentication') {
      try { return await readFile(new URL('auth.env', directory), 'utf8'); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
    return `SERVICE_CONTEXT_PRIVATE_KEY="${pem}"\n`;
  });
  const key = createPrivateKey(parseEnv(text).SERVICE_CONTEXT_PRIVATE_KEY);
  publicKeys[entry.name] = createPublicKey(key).export({ type: 'spki', format: 'pem' });
}
const temporary = new URL(randomUUID() + '.tmp', directory);
await writeFile(temporary, `SERVICE_CONTEXT_PUBLIC_KEYS='${JSON.stringify(publicKeys)}'\n`, { mode: 0o600, flag: 'wx' });
await rename(temporary, new URL('public-keys.env', directory));

// Preserve existing 24-hour email verification links on local upgrades. Only Accounts receives this file.
await persistent(new URL('account-email-proof.env', directory), async () => {
  let secret;
  try { secret = parseEnv(await readFile(new URL('../registration.env', directory), 'utf8')).INTERNAL_SERVICE_TOKEN; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  return `ACCOUNT_EMAIL_PROOF_SECRET=${secret || randomBytes(32).toString('hex')}\n`;
});

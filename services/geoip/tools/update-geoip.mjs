import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createGunzip } from 'node:zlib';

const [release, checksum] = process.argv.slice(2);
if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(release ?? '') || !/^[a-f0-9]{40}$/i.test(checksum ?? '')) {
  throw new Error('Supply the DB-IP City Lite release month (YYYY-MM) and the published MMDB SHA1SUM.');
}
const url = `https://download.db-ip.com/free/dbip-city-lite-${release}.mmdb.gz`;
const destination = process.env.GEOIP_DATABASE_PATH
  ? resolve(process.env.GEOIP_DATABASE_PATH)
  : fileURLToPath(new URL('../data/dbip-city.mmdb', import.meta.url));
const temporary = destination + '.' + randomUUID() + '.tmp';

await mkdir(dirname(destination), { recursive: true });
try {
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000), redirect: 'error' });
  if (!response.ok) throw new Error(`DB-IP download returned HTTP ${response.status}.`);
  const hash = createHash('sha1');
  const unzip = createGunzip();
  unzip.on('data', chunk => hash.update(chunk));
  await pipeline(response.body, unzip, createWriteStream(temporary, { flags: 'wx' }));
  if (hash.digest('hex') !== checksum.toLowerCase()) throw new Error('DB-IP database checksum mismatch.');
  await rename(temporary, destination);
  console.log(`Installed DB-IP City Lite ${release} at ${destination}.`);
} finally {
  await rm(temporary, { force: true });
}

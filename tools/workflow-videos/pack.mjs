import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { copyFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const testRequire = createRequire(require.resolve('@playwright/test/package.json'));
const playwrightRequire = createRequire(testRequire.resolve('playwright/package.json'));
const core = dirname(playwrightRequire.resolve('playwright-core/package.json'));
const destination = resolve(process.argv[2]);
const cache = process.env.PLAYWRIGHT_BROWSERS_PATH;
const ca = join(process.env.LOCALAPPDATA, 'RoommateFinder', 'developer-tls', 'certificate.pem');
const cert = new X509Certificate(readFileSync(ca));
if (!cert.ca || cert.subject !== 'CN=Roommate Finder Local Development CA') {
  throw new Error('Start the current local HTTPS stack before recording.');
}
const versions = JSON.parse(readFileSync(join(core, 'browsers.json'), 'utf8')).browsers;
const binaries = ['firefox','ffmpeg','winldd'].map(name => name + '-' + versions.find(b => b.name === name).revision);
copyFileSync(ca, join(destination, 'local-ca.pem'));
copyFileSync(join(here, 'run-guest.ps1'), join(destination, 'run-guest.ps1'));
execFileSync('tar.exe', ['-czf', join(destination, 'runtime.tar.gz'),
  '-C', dirname(process.execPath), basename(process.execPath),
  '-C', dirname(core), basename(core),
  '-C', cache, ...binaries,
  '-C', here, 'record.mjs', 'presentation.mjs', 'housing.mjs'], { stdio: 'inherit', windowsHide: true });

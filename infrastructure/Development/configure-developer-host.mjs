import { execFileSync } from 'node:child_process';
import { appendFileSync, constants, copyFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const developerHostname = 'admin.roommatefinder.local';
export const developerHostnames = [developerHostname, 'adminer.db.local', 'postgres.db.local',
  'mongo-express.db.local', 'mongo.db.local', 'neo4j.db.local', 'neo4j-browser.db.local', 'docs.roommatefinder.local',
  'roommatefinder.local'];
const hostsFile = process.platform === 'win32'
  ? join(process.env.SystemRoot || 'C:\\Windows', 'System32/drivers/etc/hosts') : '/etc/hosts';

export function needsDeveloperHost(contents, hostname = developerHostname) {
  const addresses = contents.split(/\r?\n/).flatMap(line => {
    const [address, ...names] = line.split('#', 1)[0].trim().split(/\s+/);
    return names.some(name => name.toLowerCase() === hostname) ? [address] : [];
  });
  if (addresses.some(address => address !== '127.0.0.1')) {
    throw new Error(`${hostname} already has a different hosts-file address. Update that entry to 127.0.0.1.`);
  }
  return addresses.length === 0;
}

export function missingDeveloperHosts(contents) {
  return developerHostnames.filter(hostname => needsDeveloperHost(contents, hostname));
}

function contents() {
  const data = readFileSync(hostsFile);
  if (data.includes(0)) throw new Error('The hosts file uses an unsupported encoding. Add the developer hostname manually.');
  return data.toString('utf8');
}

function writeHostname() {
  const original = contents();
  const missing = missingDeveloperHosts(original);
  if (!missing.length) return;
  copyFileSync(hostsFile, hostsFile + `.roommate-finder-${Date.now()}.bak`, constants.COPYFILE_EXCL);
  if (contents() !== original) throw new Error('The hosts file changed during setup. Run setup again.');
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  const entries = missing.map(hostname => `127.0.0.1 ${hostname} # Roommate Finder local services`).join(newline);
  appendFileSync(hostsFile, `${original.endsWith('\n') ? '' : newline}${entries}${newline}`);
  if (process.platform === 'win32') {
    execFileSync('ipconfig.exe', ['/flushdns'], { windowsHide: true, timeout: 10000, stdio: 'ignore' });
  }
}

export function ensureDeveloperHostname() {
  if (!missingDeveloperHosts(contents()).length) return;
  try { writeHostname(); }
  catch (error) {
    if (!['EACCES', 'EPERM'].includes(error.code)) throw error;
    console.log('Administrator access is needed once to map the local service hostnames to 127.0.0.1.');
    const script = fileURLToPath(import.meta.url);
    if (process.platform === 'win32') {
      const quote = value => "'" + value.replaceAll("'", "''") + "'";
      const command = `$ProgressPreference = 'SilentlyContinue'; $process = Start-Process -FilePath ${quote(process.execPath)} -ArgumentList @(${quote('"' + script + '"')}, '--write') -Verb RunAs -WindowStyle Hidden -Wait -PassThru; exit $process.ExitCode`;
      execFileSync('powershell.exe', ['-NoProfile', '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')],
        { timeout: 60000, windowsHide: true, stdio: 'inherit' });
    } else {
      execFileSync('sudo', [process.execPath, script, '--write'], { timeout: 60000, stdio: 'inherit' });
    }
    if (missingDeveloperHosts(contents()).length) throw new Error('Developer hostname setup did not complete.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    if (process.argv[2] === '--write') writeHostname();
    else ensureDeveloperHostname();
    console.log('Developer and database hostnames resolve locally through the hosts file.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}

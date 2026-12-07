import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const developerTlsPath = process.platform === 'win32'
  ? join(process.env.LOCALAPPDATA, 'RoommateFinder', 'developer-tls')
  : join(homedir(), '.local/share/RoommateFinder/developer-tls');

export function ensureDeveloperHttps() {
  const windows = process.platform === 'win32';
  const script = fileURLToPath(new URL(windows ? '../VPN/installers/Setup-DeveloperHttps.ps1'
    : '../VPN/installers/setup-developer-https.sh', import.meta.url));
  // Windows PowerShell must not inherit PowerShell 7's binary module paths.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'psmodulepath'));
  execFileSync(windows ? 'powershell.exe' : '/bin/bash', windows
    ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script] : [script],
  { timeout: 60000, stdio: 'inherit', windowsHide: true, env });
  return developerTlsPath;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { console.log('DEVELOPER_PANEL_TLS_PATH=' + ensureDeveloperHttps()); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}

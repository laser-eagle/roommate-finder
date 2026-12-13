import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { developerTlsPath } from './configure-developer-https.mjs';

// Transfer through stdin: Docker Desktop can retain stale Windows bind-mount files.
// Private-key bytes never appear in command arguments, environment variables or logs.
export function syncDeveloperCertificate(env) {
  const volume = 'roommate_finder_developer-panel-tls';
  const options = { env, timeout: 15000, windowsHide: true, stdio: 'pipe' };
  execFileSync('docker', ['volume', 'create', volume], options);
  const files = Object.fromEntries(['server.pfx', 'certificate.pem'].map(name =>
    [name, readFileSync(join(developerTlsPath, name)).toString('base64')]));
  const script = [
    'import base64,json,os,sys',
    'from pathlib import Path',
    'data=json.load(sys.stdin)',
    'for name in ("server.pfx", "certificate.pem"):',
    ' path=Path("/tls") / name',
    ' temporary=path.with_suffix(".new")',
    ' temporary.write_bytes(base64.b64decode(data["files"][name]))',
    ' os.chmod(temporary, 0o600 if name == "server.pfx" else 0o644)',
    ' os.chown(temporary, data["uid"], data["gid"])',
    ' temporary.replace(path)',
  ].join('\n');
  try {
    execFileSync('docker', ['run', '--rm', '-i', '--network', 'none', '--read-only',
      '--cap-drop', 'ALL', '--cap-add', 'CHOWN', '--user', '0:0',
      '--mount', `type=volume,source=${volume},target=/tls`, '--entrypoint', 'python',
      'roommate-finder-developer-panel:local', '-c', script], {
      ...options,
      input: JSON.stringify({ files, uid: Number(env.DEVELOPER_PANEL_UID), gid: Number(env.DEVELOPER_PANEL_GID) }),
    });
  } catch {
    throw new Error('Could not synchronize the local HTTPS certificate into Docker.');
  }
}

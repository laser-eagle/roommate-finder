"""Install the pinned, self-hosted Roundcube release on the existing mail server."""
from datetime import datetime, timezone
import hashlib
import os
from pathlib import Path
import pwd
import secrets
import shutil
import sqlite3
import subprocess
import sys
import tarfile
import urllib.request

VERSION = '1.7.6'
SHA256 = '0168085bf0bfeeb5d4eca3b9730effbe610dbdb380a68567d292fec51f09db36'
BASE = Path('/opt/roommate-webmail')
SOURCE = Path(__file__).resolve().parent
RELEASE = BASE / 'releases' / ('roundcubemail-' + VERSION)
DATA = Path('/var/lib/roommate-webmail')
CONF = Path('/etc/roommate-webmail')
LOG = Path('/var/log/roommate-webmail')
BACKUP = Path('/var/backups/roommate-webmail')


def run(*args, timeout=30):
    result = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
    if result.returncode:
        raise RuntimeError(f'{args[0]} failed: {result.stderr.strip()} {result.stdout.strip()}')
    return result.stdout.strip()


def write(path, content, mode=0o644, owner=None):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content)
    path.chmod(mode)
    if owner:
        os.chown(path, *owner)


def prepare():
    for path in (BASE, BASE / 'releases'):
        path.mkdir(parents=True, exist_ok=True)
        path.chmod(0o755)
    downloads = BASE / 'downloads'
    downloads.mkdir(exist_ok=True)
    downloads.chmod(0o700)
    archive = downloads / f'roundcubemail-{VERSION}-complete.tar.gz'
    if not archive.exists():
        url = f'https://github.com/roundcube/roundcubemail/releases/download/{VERSION}/{archive.name}'
        with urllib.request.urlopen(url, timeout=60) as response:
            archive.write_bytes(response.read())
    if hashlib.sha256(archive.read_bytes()).hexdigest() != SHA256:
        raise RuntimeError('Roundcube archive checksum mismatch')
    if not RELEASE.exists():
        with tarfile.open(archive) as bundle:
            bundle.extractall(BASE / 'releases', filter='data')
    for path in [RELEASE, *RELEASE.rglob('*')]:
        if path.is_symlink():
            raise RuntimeError(f'Unexpected symlink in release: {path}')
        os.chown(path, 0, 0)
        path.chmod(0o755 if path.is_dir() else 0o644)
    try:
        user = pwd.getpwnam('rfwebmail')
    except KeyError:
        run('useradd', '--system', '--user-group', '--home-dir', str(DATA),
            '--no-create-home', '--shell', '/usr/sbin/nologin', 'rfwebmail')
        user = pwd.getpwnam('rfwebmail')
    for path in (DATA, DATA / 'temp', DATA / 'sessions', LOG):
        path.mkdir(parents=True, exist_ok=True)
        path.chmod(0o700)
        os.chown(path, user.pw_uid, user.pw_gid)
    CONF.mkdir(exist_ok=True)
    CONF.chmod(0o750)
    os.chown(CONF, 0, user.pw_gid)
    secret = CONF / 'secret.inc.php'
    if not secret.exists():
        write(secret, "<?php\n$config['des_key'] = '" + secrets.token_hex(16) + "';\n",
              0o640, (0, user.pw_gid))
    write(RELEASE / 'config/config.inc.php', (SOURCE / 'roundcube.inc.php').read_text(),
          0o640, (0, user.pw_gid))
    branding = RELEASE / 'plugins/roommate_branding'
    branding.mkdir(exist_ok=True, mode=0o755)
    branding.chmod(0o755)
    for path in (SOURCE / 'branding').iterdir():
        write(branding / path.name, path.read_text())
    write(RELEASE / 'plugins/password/config.inc.php', (SOURCE / 'password.inc.php').read_text())
    write(RELEASE / 'plugins/password/drivers/roommate.php', (SOURCE / 'password-driver.php').read_text())
    for name in ('config/config.inc.php', 'plugins/roommate_branding/roommate_branding.php',
                 'plugins/password/config.inc.php', 'plugins/password/drivers/roommate.php'):
        run('php', '-l', str(RELEASE / name))
    BACKUP.mkdir(exist_ok=True)
    BACKUP.chmod(0o700)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    snapshot = BACKUP / stamp
    snapshot.mkdir(mode=0o700)
    database = DATA / 'roundcube.sqlite'
    if database.exists():
        with sqlite3.connect(database) as original, sqlite3.connect(snapshot / 'roundcube.sqlite') as target:
            original.backup(target)
    run('runuser', '-u', 'rfwebmail', '--', 'php', str(RELEASE / 'bin/initdb.sh'),
        '--dir', str(RELEASE / 'SQL'), '--update')
    database.chmod(0o600)
    return snapshot


def configure():
    if not Path('/etc/roommate-mail/active').exists():
        raise RuntimeError('Activate the existing mail service and trusted certificate first')
    if not Path('/opt/roommate-mail/account_store.py').exists():
        raise RuntimeError('Deploy the mail account lock module before enabling password changes')
    snapshot = prepare()
    write('/etc/systemd/system/roommate-mail-password.service', (SOURCE / 'password-service.conf').read_text())
    run('systemctl', 'daemon-reload')
    run('systemctl', 'enable', 'roommate-mail-password.service')
    run('systemctl', 'restart', 'roommate-mail-password.service')
    # Reuse the mail component's template so reprovisioning preserves webmail.
    sys.path.insert(0, '/opt/roommate-mail')
    from templates import NGINX
    if 'roommate-webmail-https' not in NGINX:
        raise RuntimeError('Deploy the updated infrastructure/Mail/templates.py first')
    configurations = {
        '/etc/php/8.3/fpm/pool.d/roommate-webmail.conf': (SOURCE / 'php-pool.conf').read_text(),
        '/etc/nginx/snippets/roommate-webmail-https-server.inc': (SOURCE / 'nginx.conf').read_text(),
        '/etc/nginx/snippets/roommate-webmail-http-redirect.inc':
            'return 301 https://mail.roommatefinder.eu$request_uri;\n',
        '/etc/nginx/sites-available/roommate-mail': NGINX,
    }
    previous = {}
    current = BASE / 'current'
    previous_release = current.readlink() if current.is_symlink() else None
    if current.exists() and not current.is_symlink():
        raise RuntimeError('Current release path must be a symlink')
    try:
        for filename, content in configurations.items():
            path = Path(filename)
            previous[path] = path.read_bytes() if path.exists() else None
            if path.exists():
                shutil.copy2(path, snapshot / path.name)
            write(path, content)
        candidate = BASE / 'current.next'
        candidate.unlink(missing_ok=True)
        candidate.symlink_to(RELEASE)
        candidate.replace(current)
        run('php-fpm8.3', '-t')
        run('nginx', '-t')
        run('systemctl', 'enable', 'php8.3-fpm')
        run('systemctl', 'reload', 'php8.3-fpm')
        run('systemctl', 'reload', 'nginx')
    except Exception:
        for path, content in previous.items():
            if content is None:
                path.unlink(missing_ok=True)
            else:
                path.write_bytes(content)
        current.unlink(missing_ok=True)
        if previous_release:
            current.symlink_to(previous_release)
        run('systemctl', 'reload', 'php8.3-fpm')
        run('nginx', '-t')
        run('systemctl', 'reload', 'nginx')
        raise
    housekeeping()
    write('/etc/letsencrypt/renewal-hooks/deploy/roommate-mail',
          '#!/bin/sh\nset -eu\npostfix check\ndoveconf -n >/dev/null\nnginx -t\n'
          'systemctl reload postfix dovecot nginx\n', 0o750)
    write(CONF / 'installed', VERSION + '\n', 0o600)
    print('Roommate Finder Mail deployed: https://mail.roommatefinder.eu')
    print('Release checksum verified; existing mailbox passwords preserved.')


def housekeeping():
    write('/etc/systemd/system/roommate-webmail-gc.service', '''[Unit]
Description=Remove expired Roundcube sessions and temporary files
[Service]
Type=oneshot
User=rfwebmail
Group=rfwebmail
ExecStart=/usr/bin/php /opt/roommate-webmail/current/bin/gc.sh
TimeoutStartSec=60
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/roommate-webmail /var/log/roommate-webmail
''')
    write('/etc/systemd/system/roommate-webmail-gc.timer', '''[Unit]
Description=Periodic Roundcube session and cache cleanup
[Timer]
OnBootSec=5min
OnUnitActiveSec=30min
[Install]
WantedBy=timers.target
''')
    write('/etc/logrotate.d/roommate-webmail', '''/var/log/roommate-webmail/*.log {
    weekly
    rotate 8
    compress
    missingok
    notifempty
    su rfwebmail rfwebmail
    create 0600 rfwebmail rfwebmail
}
''')
    if not (LOG / 'userlogins.log').exists():
        user = pwd.getpwnam('rfwebmail')
        write(LOG / 'userlogins.log', '', 0o600, (user.pw_uid, user.pw_gid))
    write('/etc/fail2ban/jail.d/roommate-webmail.local', '''[roundcube-auth]
enabled = true
backend = auto
port = 443
logpath = /var/log/roommate-webmail/userlogins.log
banaction = nftables-multiport
maxretry = 5
findtime = 10m
bantime = 1h
''')
    run('fail2ban-client', '-t')
    run('systemctl', 'reload', 'fail2ban')
    run('systemctl', 'daemon-reload')
    run('systemctl', 'enable', '--now', 'roommate-webmail-gc.timer')
    run('systemctl', 'start', 'roommate-webmail-gc.service')


if __name__ == '__main__':
    if os.geteuid() != 0:
        raise SystemExit('Run as root')
    os.umask(0o022)
    configure()

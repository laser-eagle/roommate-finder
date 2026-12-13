"""Add a virtual mailbox without changing existing passwords or account permissions."""
import argparse
from datetime import datetime, timezone
import grp
import json
import os
from pathlib import Path
import pwd
import re
import secrets
import shutil

from configure import DOMAIN, ROOT, configured_addresses, run, write
from account_store import account_lock


def add(address):
    with account_lock():
        _add(address)


def _add(address):
    address = address.strip().lower()
    local, separator, domain = address.partition('@')
    if (domain != DOMAIN or not separator or not re.fullmatch(r'[a-z0-9]+(?:[._-][a-z0-9]+)*', local)
            or len(local) > 64 or local in ('postmaster', 'abuse')):
        raise ValueError('Use an unused mailbox address in roommatefinder.eu')
    if address in configured_addresses():
        raise ValueError('Mailbox already exists; its password was not changed')
    credentials = ROOT / 'credentials.json'
    values = json.loads(credentials.read_text())
    if address in values['accounts']:
        raise ValueError('Credential entry already exists; inspect account state before retrying')
    home = Path('/var/vmail') / DOMAIN / local
    if home.exists():
        raise ValueError('Mailbox directory already exists; inspect before retrying')
    maps = [Path('/etc/postfix/roommate-mailboxes'), Path('/etc/postfix/roommate-senders')]
    paths = [credentials, ROOT / 'users', *maps, *(Path(str(path) + '.db') for path in maps)]
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    backup = ROOT / ('before-add-' + stamp)
    backup.mkdir(mode=0o700)
    for path in paths:
        shutil.copy2(path, backup / path.name)
    password = secrets.token_urlsafe(24)
    hashed = run('doveadm', 'pw', '-s', 'SHA512-CRYPT', data=password + '\n' + password + '\n')
    vmail = pwd.getpwnam('vmail')
    try:
        for folder in (home, home / 'Maildir', *(home / 'Maildir' / name for name in ('cur', 'new', 'tmp'))):
            folder.mkdir(mode=0o700)
            os.chown(folder, vmail.pw_uid, vmail.pw_gid)
        users = ROOT / 'users'
        write(users, users.read_text().rstrip() + f'\n{address}:{hashed}::::::\n', 0o640)
        os.chown(users, 0, grp.getgrnam('dovecot').gr_gid)
        values['accounts'][address] = password
        write(credentials, json.dumps(values, indent=2) + '\n', 0o600)
        for path, value in zip(maps, ('OK', address)):
            write(path, path.read_text().rstrip() + f'\n{address} {value}\n')
            run('postmap', str(path))
        run('doveconf', '-n')
        run('postfix', 'check')
        run('systemctl', 'reload', 'dovecot', 'postfix')
    except Exception:
        for path in paths:
            shutil.copy2(backup / path.name, path)
        run('systemctl', 'reload', 'dovecot', 'postfix')
        # Keep any new mailbox data for inspection instead of deleting it.
        raise
    print('Created ' + address + '; password saved in the protected credential export.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('address')
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise SystemExit('Run as root')
    os.umask(0o077)
    add(args.address)

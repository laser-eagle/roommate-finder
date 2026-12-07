"""Stage the public onboarding hostname and activate its trusted HTTPS endpoint."""
import argparse
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent
HOST = 'admin.roommatefinder.eu'
WEBROOT = Path('/var/www/roommate-admin-acme')
TARGET = Path('/etc/nginx/conf.d/roommate-admin-public-domain.conf')


def run(*args, timeout=20):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=timeout).stdout.strip()


def install(content):
    previous = TARGET.read_bytes() if TARGET.exists() else None
    try:
        TARGET.write_text(content)
        TARGET.chmod(0o644)
        run('nginx', '-t')
        run('systemctl', 'reload', 'nginx')
    except Exception:
        if previous is None:
            TARGET.unlink(missing_ok=True)
        else:
            TARGET.write_bytes(previous)
        raise


def configure(activate):
    WEBROOT.mkdir(parents=True, exist_ok=True)
    WEBROOT.chmod(0o755)
    http = (ROOT / 'nginx/public-domain.conf').read_text()
    https = (ROOT / 'nginx/public-https.conf').read_text()
    active = TARGET.exists() and 'listen 443' in TARGET.read_text()
    install(http + ('\n' + https if active else ''))
    if not activate:
        print('Onboarding HTTP certificate challenge route is ready.')
        return
    # Check authoritative DNS to avoid stale negative answers in local caches.
    for server in ('dns1.registrar-servers.com', 'dns2.registrar-servers.com'):
        answer = run('dig', '@' + server, '+time=3', '+tries=1', '+short', 'A', HOST)
        if answer != '164.92.93.199':
            raise SystemExit('Publish A record admin -> 164.92.93.199 on both nameservers first.')
        if run('dig', '@' + server, '+time=3', '+tries=1', '+short', 'AAAA', HOST):
            raise SystemExit('Resolve the unexpected admin AAAA record before activation.')
    run('certbot', 'certonly', '--webroot', '-w', str(WEBROOT), '-d', HOST,
        '--non-interactive', '--agree-tos', '--email', 'admin@roommatefinder.eu',
        '--keep-until-expiring', timeout=90)
    install(http + '\n' + https)
    hook = Path('/etc/letsencrypt/renewal-hooks/deploy/roommate-admin')
    hook.write_text('#!/bin/sh\nset -eu\nnginx -t\nsystemctl reload nginx\n')
    hook.chmod(0o750)
    print('Developer onboarding is available at https://' + HOST)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--activate', action='store_true')
    configure(parser.parse_args().activate)

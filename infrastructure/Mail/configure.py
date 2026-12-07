"""Stage virtual mailboxes, then activate only with public DNS and trusted TLS."""
import argparse
import base64
from datetime import datetime, timezone
import grp
import json
import os
from pathlib import Path
import pwd
import secrets
import subprocess
import tarfile

from templates import DOVECOT, FAIL2BAN, NGINX, OPENDKIM
from account_store import account_lock

ROOT = Path('/etc/roommate-mail')
DOMAIN = 'roommatefinder.eu'
HOST = 'mail.' + DOMAIN
IP = '164.92.93.199'
ACCOUNTS = ('vpn@' + DOMAIN, 'admin@' + DOMAIN)


def configured_addresses():
    """Keep all provisioned mailboxes when regenerating transport maps."""
    path = ROOT / 'users'
    if not path.exists():
        return ACCOUNTS
    return tuple(line.split(':', 1)[0] for line in path.read_text().splitlines()
                 if line.strip() and not line.startswith('#'))


def run(*args, data=None):
    result = subprocess.run(args, input=data, text=True, capture_output=True, timeout=30)
    if result.returncode:
        # Commands receive credentials on stdin only. Never print that input.
        raise RuntimeError(f'{args[0]} failed: {result.stderr.strip()}')
    return result.stdout.strip()


def write(path, content, mode=0o644):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content)
    path.chmod(mode)


def backup():
    if (ROOT / 'backup-path').exists():
        return
    target = ROOT / ('before-' + datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ') + '.tar.gz')
    with tarfile.open(target, 'w:gz') as archive:
        for path in ('/etc/postfix', '/etc/dovecot', '/etc/opendkim.conf',
                     '/etc/roommate-vpn/mail.json', '/etc/roommate-vpn/mail-dns.json'):
            if Path(path).exists():
                archive.add(path, arcname=path.lstrip('/'))
    target.chmod(0o600)
    write(ROOT / 'backup-path', str(target) + '\n', 0o600)


def accounts():
    try:
        user = pwd.getpwnam('vmail')
    except KeyError:
        run('useradd', '--system', '--user-group', '--home-dir', '/var/vmail',
            '--no-create-home', '--shell', '/usr/sbin/nologin', 'vmail')
        user = pwd.getpwnam('vmail')
    for parent in (Path('/var/vmail'), Path('/var/vmail') / DOMAIN):
        parent.mkdir(parents=True, exist_ok=True)
        os.chown(parent, user.pw_uid, user.pw_gid)
        parent.chmod(0o750)
    credentials = ROOT / 'credentials.json'
    if not credentials.exists():
        if (ROOT / 'users').exists():
            raise RuntimeError('Existing password database requires manual recovery; passwords were not reset')
        values = {address: secrets.token_urlsafe(30) for address in ACCOUNTS}
        write(credentials, json.dumps({'hostname': HOST, 'accounts': values}, indent=2) + '\n', 0o600)
        entries = []
        for address, password in values.items():
            hashed = run('doveadm', 'pw', '-s', 'SHA512-CRYPT', data=password + '\n' + password + '\n')
            entries.append(f'{address}:{hashed}::::::')
        write(ROOT / 'users', '\n'.join(entries) + '\n', 0o600)
    if not (ROOT / 'users').exists():
        raise RuntimeError('Password database missing; restore from backup')
    dovecot_gid = grp.getgrnam('dovecot').gr_gid
    os.chown(ROOT, 0, dovecot_gid)
    ROOT.chmod(0o750)
    os.chown(ROOT / 'users', 0, dovecot_gid)
    (ROOT / 'users').chmod(0o640)
    for address in configured_addresses():
        home = Path('/var/vmail') / DOMAIN / address.split('@')[0]
        for folder in (home, home / 'Maildir', *(home / 'Maildir' / name for name in ('cur', 'new', 'tmp'))):
            folder.mkdir(parents=True, exist_ok=True)
            os.chown(folder, user.pw_uid, user.pw_gid)
            folder.chmod(0o700)
    return user.pw_uid


def signing():
    directory = Path('/etc/dkimkeys')
    directory.mkdir(exist_ok=True)
    key = directory / 'roommate-mail.key'
    if not key.exists():
        run('openssl', 'genrsa', '-out', str(key), '2048')
    key.chmod(0o600)
    os.chown(key, pwd.getpwnam('opendkim').pw_uid, grp.getgrnam('opendkim').gr_gid)
    write(directory / 'roommate-keytable', f'mail1._domainkey.{DOMAIN} {DOMAIN}:mail1:{key}\n')
    write(directory / 'roommate-signingtable', f'*@{DOMAIN} mail1._domainkey.{DOMAIN}\n')
    write(directory / 'roommate-trustedhosts', '127.0.0.1\nlocalhost\n')
    write('/etc/opendkim.conf', OPENDKIM)
    public = subprocess.run(['openssl', 'pkey', '-in', str(key), '-pubout', '-outform', 'DER'],
                            capture_output=True, check=True, timeout=10).stdout
    return 'v=DKIM1; k=rsa; p=' + base64.b64encode(public).decode()


def dns(name, kind):
    return run('dig', '+time=2', '+tries=1', '+short', kind, name).replace('" "', '').replace('"', '')


def dns_records(public):
    spf = next((line for line in dns(DOMAIN, 'TXT').splitlines() if line.startswith('v=spf1')), 'v=spf1 ~all')
    parts = spf.split()
    if 'ip4:' + IP not in parts:
        parts.insert(1, 'ip4:' + IP)
    records = [
        {'type': 'A', 'name': 'mail', 'value': IP},
        {'type': 'MX', 'name': '@', 'priority': 10, 'value': HOST},
        {'type': 'TXT', 'name': '@', 'value': ' '.join(parts)},
        {'type': 'TXT', 'name': 'mail1._domainkey', 'value': public},
    ]
    vpn_dns = Path('/etc/roommate-vpn/mail-dns.json')
    if vpn_dns.exists():
        records.extend(record for record in json.loads(vpn_dns.read_text())['records']
                       if record['name'] == 'vpn1._domainkey')
    if not dns('_dmarc.' + DOMAIN, 'TXT'):
        records.append({'type': 'TXT', 'name': '_dmarc', 'value': 'v=DMARC1; p=none'})
    write(ROOT / 'dns-records.json', json.dumps({'domain': DOMAIN, 'records': records,
          'reverse_dns': {'address': IP, 'hostname': HOST},
          'mx_cutover': 'Replace forwarding MX only after TLS, public SMTP, and existing aliases are checked.'}, indent=2) + '\n')


def certificate(active):
    if active:
        directory = Path('/etc/letsencrypt/live') / HOST
        cert, key = directory / 'fullchain.pem', directory / 'privkey.pem'
        if not cert.exists() or not key.exists():
            raise RuntimeError('A trusted certificate is required before public activation')
        run('openssl', 'x509', '-in', str(cert), '-noout', '-checkhost', HOST)
        run('openssl', 'x509', '-in', str(cert), '-noout', '-checkend', '86400')
        run('openssl', 'verify', '-CApath', '/etc/ssl/certs', '-untrusted',
            str(directory / 'chain.pem'), str(directory / 'cert.pem'))
        return str(cert), str(key)
    cert, key = ROOT / 'staging.crt', ROOT / 'staging.key'
    if not cert.exists():
        run('openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '30',
            '-subj', '/CN=' + HOST, '-addext', 'subjectAltName=DNS:' + HOST,
            '-keyout', str(key), '-out', str(cert))
    return str(cert), str(key)


def postfix(cert, key, active):
    for name, content in {
        'roommate-mailboxes': ''.join(f'{address} OK\n' for address in configured_addresses()),
        'roommate-senders': ''.join(f'{address} {address}\n' for address in configured_addresses()),
        'roommate-aliases': f'postmaster@{DOMAIN} admin@{DOMAIN}\nabuse@{DOMAIN} admin@{DOMAIN}\n',
    }.items():
        path = '/etc/postfix/' + name
        write(path, content)
        run('postmap', path)
    settings = {
        'myhostname': HOST, 'myorigin': DOMAIN, 'mydestination': 'localhost',
        'inet_interfaces': f'127.0.0.1, {IP}' if active else 'loopback-only',
        'inet_protocols': 'ipv4', 'mynetworks': '127.0.0.0/8',
        'virtual_mailbox_domains': DOMAIN,
        'virtual_mailbox_maps': 'hash:/etc/postfix/roommate-mailboxes',
        'virtual_alias_maps': 'hash:/etc/postfix/roommate-aliases',
        'virtual_transport': 'lmtp:unix:private/dovecot-lmtp',
        'smtpd_sasl_type': 'dovecot', 'smtpd_sasl_path': 'private/auth',
        'smtpd_sasl_auth_enable': 'no', 'smtpd_sasl_security_options': 'noanonymous',
        'smtpd_tls_auth_only': 'yes', 'smtpd_tls_security_level': 'may',
        'smtpd_tls_cert_file': cert, 'smtpd_tls_key_file': key,
        'smtpd_tls_mandatory_protocols': '>=TLSv1.2',
        'smtpd_sender_login_maps': 'hash:/etc/postfix/roommate-senders',
        'smtpd_relay_restrictions': 'permit_mynetworks,permit_sasl_authenticated,reject_unauth_destination',
        'smtpd_recipient_restrictions': 'reject_non_fqdn_recipient,reject_unknown_recipient_domain,reject_unlisted_recipient',
        'smtpd_milters': 'inet:127.0.0.1:8891', 'non_smtpd_milters': 'inet:127.0.0.1:8891',
        'milter_default_action': 'tempfail', 'milter_protocol': '6',
        'smtp_tls_security_level': 'may', 'smtp_tls_CAfile': '/etc/ssl/certs/ca-certificates.crt',
        'message_size_limit': '26214400', 'disable_vrfy_command': 'yes',
        'smtpd_client_connection_rate_limit': '30', 'smtpd_client_message_rate_limit': '60',
    }
    for name, value in settings.items():
        run('postconf', '-e', f'{name} = {value}')
    for service in ('submission', 'submissions'):
        run('postconf', '-M', f'{service}/inet={service} inet n - y - - smtpd')
        options = {'syslog_name': 'postfix/' + service, 'smtpd_tls_security_level': 'encrypt',
                   'smtpd_sasl_auth_enable': 'yes',
                   'smtpd_relay_restrictions': 'permit_sasl_authenticated,reject',
                   'smtpd_recipient_restrictions': 'permit_sasl_authenticated,reject',
                   'smtpd_sender_restrictions': 'reject_sender_login_mismatch',
                   'milter_macro_daemon_name': 'ORIGINATING'}
        if service == 'submissions':
            options['smtpd_tls_wrappermode'] = 'yes'
        for name, value in options.items():
            run('postconf', '-P', f'{service}/inet/{name}={value}')


def configure(active):
    os.umask(0o077)
    ROOT.mkdir(mode=0o700, exist_ok=True)
    if (ROOT / 'active').exists() and not active:
        raise RuntimeError('Public mail is active; use --activate to preserve public listeners')
    cert, key = certificate(active)
    if active and IP not in dns(HOST, 'A').splitlines():
        raise RuntimeError('The mail A record must point to this server')
    backup()
    uid = accounts()
    public = signing()
    dns_records(public)
    write('/etc/dovecot/dovecot.conf', DOVECOT.format(
        listen=f'127.0.0.1, {IP}' if active else '127.0.0.1', cert=cert, key=key, uid=uid))
    postfix(cert, key, active)
    write('/etc/fail2ban/jail.d/roommate-mail.local', FAIL2BAN)
    webroot = Path('/var/www/roommate-mail')
    webroot.mkdir(parents=True, exist_ok=True, mode=0o755)
    # The restrictive process umask also applies to mkdir's mode.
    # Only this public challenge directory needs Nginx traversal access.
    webroot.chmod(0o755)
    write('/etc/nginx/sites-available/roommate-mail', NGINX)
    link = Path('/etc/nginx/sites-enabled/roommate-mail')
    if not link.exists():
        link.symlink_to('/etc/nginx/sites-available/roommate-mail')
    write('/etc/letsencrypt/renewal-hooks/deploy/roommate-mail',
          '#!/bin/sh\nset -eu\npostfix check\ndoveconf -n >/dev/null\nnginx -t\n'
          'systemctl reload postfix dovecot nginx\n', 0o750)
    run('doveconf', '-n')
    run('postfix', 'check')
    run('opendkim', '-n', '-x', '/etc/opendkim.conf')
    run('nginx', '-t')
    run('systemctl', 'enable', 'dovecot', 'postfix', 'opendkim', 'fail2ban', 'certbot.timer')
    run('systemctl', 'restart', 'opendkim', 'dovecot', 'postfix', 'fail2ban')
    run('systemctl', 'reload', 'nginx')
    run('systemctl', 'start', 'certbot.timer')
    write(ROOT / 'installed', 'Roommate Finder virtual mailboxes\n', 0o600)
    if active:
        write(ROOT / 'active', 'Public listeners enabled with trusted TLS\n', 0o600)
    print('Public mail listeners active.' if active else 'Mailboxes staged on loopback; DNS and trusted TLS still required.')
    print('Credentials: /etc/roommate-mail/credentials.json (root only)')
    print('DNS: /etc/roommate-mail/dns-records.json')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--activate', action='store_true')
    args = parser.parse_args()
    if os.geteuid() != 0:
        raise SystemExit('Run as root')
    with account_lock():
        configure(args.activate)

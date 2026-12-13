"""Check public TLS and relay policy without sending email to external recipients."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import imaplib
import json
from pathlib import Path
import smtplib
import ssl

HOST = 'mail.roommatefinder.eu'


def check(port, credentials):
    context = ssl.create_default_context()
    if port == 993:
        for account, password in credentials.items():
            with imaplib.IMAP4_SSL(HOST, port, ssl_context=context, timeout=8) as client:
                client.login(account, password)
                status, _ = client.select('INBOX', readonly=True)
                assert status == 'OK', 'Cannot open inbox'
        return 'PASS: public IMAP, trusted hostname certificate, and both accounts'
    if port == 465:
        client = smtplib.SMTP_SSL(HOST, port, context=context, timeout=8)
    else:
        client = smtplib.SMTP(HOST, port, timeout=8)
        client.ehlo()
        assert not client.has_extn('auth'), 'Authentication advertised before encryption'
        client.starttls(context=context)
    with client:
        client.ehlo()
        if port == 25:
            assert not client.has_extn('auth'), 'Public inbound SMTP advertised authentication'
            client.mail('admin@roommatefinder.eu')
            code, _ = client.rcpt('relay-check@example.net')
            assert code in (550, 554), f'External relay not explicitly rejected: {code}'
            client.rset()
            client.mail('admin@roommatefinder.eu')
            code, _ = client.rcpt('vpn@roommatefinder.eu')
            assert code == 250, f'Valid incoming recipient rejected: {code}'
            client.rset()
            return 'PASS: public SMTP TLS; external relay rejected; vpn@ accepts incoming recipients'
        account = 'admin@roommatefinder.eu'
        client.login(account, credentials[account])
        return f'PASS: public SMTP {port}, trusted hostname certificate, and authenticated login'


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--credentials', type=Path, required=True)
    args = parser.parse_args()
    values = json.loads(args.credentials.read_text())['accounts']
    with ThreadPoolExecutor(max_workers=4) as pool:
        for result in pool.map(lambda port: check(port, values), (25, 465, 587, 993)):
            print(result)

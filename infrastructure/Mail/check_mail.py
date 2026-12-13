"""Exercise local mailbox authentication and delivery without external recipients."""
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
import imaplib
import json
from pathlib import Path
import smtplib
import ssl
import time

import dkim

ROOT = Path('/etc/roommate-mail')
config = json.loads((ROOT / 'credentials.json').read_text())
accounts = config['accounts']
if (ROOT / 'active').exists():
    context = ssl.create_default_context()
else:
    context = ssl.create_default_context(cafile=str(ROOT / 'staging.crt'))
# Connections use loopback. The certificate is still checked against the
# system CA store or the explicitly trusted staging certificate.
context.check_hostname = False


def smtp(port=587):
    client = smtplib.SMTP('127.0.0.1', port, timeout=10)
    client.ehlo()
    if port == 587:
        client.starttls(context=context)
        client.ehlo()
    return client


with smtp() as client:
    client.mail('admin@roommatefinder.eu')
    code, _ = client.rcpt('vpn@roommatefinder.eu')
    assert code >= 500, 'Submission accepted an unauthenticated recipient'
print('PASS: unauthenticated submission rejected')

with smtplib.SMTP('127.0.0.1', 587, timeout=10) as client:
    client.ehlo()
    assert not client.has_extn('auth'), 'Authentication offered before TLS'
print('PASS: SMTP authentication requires TLS')

with smtp() as client:
    try:
        client.login('admin@roommatefinder.eu', 'deliberately-invalid-test-password')
        raise AssertionError('Invalid password accepted')
    except smtplib.SMTPAuthenticationError:
        pass
print('PASS: invalid SMTP password rejected')

with smtp() as client:
    client.login('vpn@roommatefinder.eu', accounts['vpn@roommatefinder.eu'])
    code, _ = client.mail('admin@roommatefinder.eu')
    if code < 500:
        code, _ = client.rcpt('vpn@roommatefinder.eu')
    assert code >= 500, 'Mailbox could impersonate another envelope sender'
print('PASS: authenticated sender ownership enforced')

with smtp(25) as client:
    client.mail('admin@roommatefinder.eu')
    code, _ = client.rcpt('nonexistent-mailbox-check@roommatefinder.eu')
    assert code >= 500, 'Unknown mailbox accepted'
print('PASS: unknown mailbox rejected')

with smtplib.SMTP_SSL('127.0.0.1', 465, context=context, timeout=10) as client:
    client.login('admin@roommatefinder.eu', accounts['admin@roommatefinder.eu'])
print('PASS: SMTP over implicit TLS authenticates')

record = next(item['value'] for item in json.loads((ROOT / 'dns-records.json').read_text())['records']
              if item['name'] == 'mail1._domainkey')

for sender, recipient in (('admin@roommatefinder.eu', 'vpn@roommatefinder.eu'),
                          ('vpn@roommatefinder.eu', 'admin@roommatefinder.eu')):
    message = EmailMessage()
    message['From'], message['To'] = sender, recipient
    message['Subject'] = 'Local mailbox setup check'
    message['Date'] = formatdate(localtime=False)
    message['Message-ID'] = make_msgid(domain='roommatefinder.eu')
    message.set_content('Internal delivery check. This message is removed after verification.')
    with smtp() as client:
        client.login(sender, accounts[sender])
        client.send_message(message)
    with imaplib.IMAP4_SSL('127.0.0.1', 993, ssl_context=context, timeout=10) as mailbox:
        mailbox.login(recipient, accounts[recipient])
        mailbox.select('INBOX')
        found = []
        for _ in range(10):
            mailbox.noop()
            status, data = mailbox.uid('SEARCH', None, 'HEADER', 'Message-ID', message['Message-ID'])
            found = data[0].split()
            if found:
                break
            time.sleep(1)
        assert found, f'Local delivery failed for {recipient}'
        status, data = mailbox.uid('FETCH', found[0], '(BODY.PEEK[])')
        raw = next(item[1] for item in data if isinstance(item, tuple))
        assert dkim.verify(raw, dnsfunc=lambda name, **kwargs: record.encode()), 'DKIM signature failed'
        mailbox.uid('STORE', found[0], '+FLAGS.SILENT', '(\\Deleted)')
        mailbox.uid('EXPUNGE', found[0])
    print(f'PASS: {sender} -> {recipient}; IMAP login, local delivery, and DKIM signature')

print('All local mailbox checks passed. Public DNS and external delivery are separate checks.')

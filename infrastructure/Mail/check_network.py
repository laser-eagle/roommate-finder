"""Check actual external SMTP greetings without sending messages."""
from concurrent.futures import ThreadPoolExecutor
import smtplib
import socket


def check(target):
    host, port = target
    try:
        with smtplib.SMTP(host, port, timeout=5) as client:
            code, _ = client.ehlo('mail.roommatefinder.eu')
            return f'{host}:{port}: SMTP greeting and EHLO {code}'
    except (OSError, smtplib.SMTPException) as error:
        return f'{host}:{port}: {type(error).__name__}'


if __name__ == '__main__':
    targets = [('gmail-smtp-in.l.google.com', 25), ('smtp.gmail.com', 587)]
    with ThreadPoolExecutor(max_workers=2) as pool:
        for result in pool.map(check, targets):
            print(result)
    try:
        with socket.create_connection(('1.1.1.1', 443), timeout=5):
            print('HTTPS control: reachable')
    except OSError as error:
        print('HTTPS control:', type(error).__name__)

"""Restricted local password-change broker for Dovecot virtual mailboxes."""
from collections import deque
import crypt
import hmac
import json
import logging
import os
from pathlib import Path
import pwd
import re
import socket
import socketserver
import struct
import sys
import time
import unicodedata

sys.path.insert(0, '/opt/roommate-mail')
from account_store import ROOT, account_lock, atomic_write

SOCKET = Path('/run/roommate-mail-password/change.sock')
ADDRESS = re.compile(r'[a-z0-9]+(?:[._-][a-z0-9]+)*@roommatefinder\.eu')


class Rejected(Exception):
    pass


def validate(request):
    if not isinstance(request, dict) or set(request) != {'username', 'current', 'new'}:
        raise Rejected('Invalid password change request.')
    user, current, new = (request[key] for key in ('username', 'current', 'new'))
    if not all(isinstance(value, str) for value in (user, current, new)):
        raise Rejected('Invalid password change request.')
    if len(user) > 254 or not ADDRESS.fullmatch(user):
        raise Rejected('Invalid mailbox or current password.')
    if not current or len(current.encode('utf-8')) > 1024:
        raise Rejected('Invalid mailbox or current password.')
    if len(new) < 12 or len(new.encode('utf-8')) > 128:
        raise Rejected('Use at least 12 characters and no more than 128 UTF-8 bytes.')
    if not new.strip() or any(unicodedata.category(c) in ('Cc', 'Cs') for c in new):
        raise Rejected('The new password contains invalid characters.')
    if hmac.compare_digest(current.encode(), new.encode()):
        raise Rejected('Choose a different password.')
    return user, current, new


def change_password(request, root=ROOT):
    user, current, new = validate(request)
    with account_lock(root):
        users = root / 'users'
        lines = users.read_text().splitlines(keepends=True)
        matches = [i for i, line in enumerate(lines) if line.startswith(user + ':')]
        if len(matches) != 1:
            raise Rejected('Invalid mailbox or current password.')
        index = matches[0]
        fields = lines[index].rstrip('\n').split(':')
        stored = fields[1]
        if not stored.startswith('{SHA512-CRYPT}$6$'):
            raise Rejected('This mailbox password requires administrator support.')
        computed = crypt.crypt(current, stored.removeprefix('{SHA512-CRYPT}'))
        if not computed or not hmac.compare_digest(computed, stored.removeprefix('{SHA512-CRYPT}')):
            raise Rejected('Invalid mailbox or current password.')
        hashed = crypt.crypt(new, crypt.mksalt(crypt.METHOD_SHA512, rounds=100000))
        if not hashed or not hashed.startswith('$6$'):
            raise RuntimeError('Password hashing failed')
        fields[1] = '{SHA512-CRYPT}' + hashed
        lines[index] = ':'.join(fields) + '\n'
        # Never retain a user-selected password in the initial credential export.
        # Retire the initial value first, so interrupted changes cannot leave a
        # successfully changed account with a purported current exported password.
        export = root / 'credentials.json'
        values = json.loads(export.read_text())
        values['accounts'].pop(user, None)
        changed = values.setdefault('password_changed', {})
        changed[user] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
        atomic_write(export, json.dumps(values, indent=2) + '\n')
        atomic_write(users, ''.join(lines))


class Handler(socketserver.StreamRequestHandler):
    timeout = 5

    def handle(self):
        _, uid, _ = struct.unpack('3i', self.request.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))
        if uid != self.server.allowed_uid:
            return
        try:
            raw = self.rfile.readline(4097)
            if len(raw) > 4096 or not raw.endswith(b'\n'):
                raise Rejected('Invalid password change request.')
            request = json.loads(raw)
            user, _, _ = validate(request)
            # Limit expensive hash operations, including unsuccessful attempts.
            now = time.monotonic()
            self.server.attempts = {key: value for key, value in self.server.attempts.items()
                                    if value and value[-1] > now - 60}
            recent = self.server.attempts.setdefault(user, deque(maxlen=5))
            while recent and recent[0] <= now - 60:
                recent.popleft()
            if len(recent) >= 5 or len(self.server.attempts) > 100:
                raise Rejected('Too many attempts. Wait a minute and try again.')
            recent.append(now)
            change_password(request)
            result = {'ok': True}
            logging.info('Mailbox password changed for %s', user)
        except Rejected as error:
            result = {'ok': False, 'message': str(error)}
        except (ValueError, UnicodeError, TypeError):
            result = {'ok': False, 'message': 'Invalid password change request.'}
        except Exception:
            # No exception text or request contents: these can contain credentials.
            logging.error('Mailbox password change failed')
            result = {'ok': False, 'message': 'Password changes are temporarily unavailable. Try again later.'}
        try:
            self.wfile.write(json.dumps(result).encode() + b'\n')
        except OSError:
            pass


if __name__ == '__main__':
    os.umask(0o077)
    logging.basicConfig(level=logging.INFO, format='%(message)s')
    user = pwd.getpwnam('rfwebmail')
    SOCKET.unlink(missing_ok=True)
    with socketserver.UnixStreamServer(str(SOCKET), Handler) as server:
        os.chown(SOCKET, 0, user.pw_gid)
        SOCKET.chmod(0o660)
        server.allowed_uid = user.pw_uid
        server.attempts = {}
        server.serve_forever()

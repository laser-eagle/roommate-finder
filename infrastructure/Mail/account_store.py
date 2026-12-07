"""Shared account lock and atomic writes for mailbox provisioning and password changes."""
from contextlib import contextmanager
import fcntl
import os
from pathlib import Path
import tempfile
import time

ROOT = Path('/etc/roommate-mail')


@contextmanager
def account_lock(root=ROOT, timeout=5):
    root.mkdir(exist_ok=True, mode=0o750)
    with (root / 'accounts.lock').open('a') as lock:
        os.chmod(lock.name, 0o600)
        deadline = time.monotonic() + timeout
        while True:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() >= deadline:
                    raise TimeoutError('Mailbox configuration is busy') from None
                time.sleep(.05)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def atomic_write(path, content):
    path = Path(path)
    metadata = path.stat()
    descriptor, temporary = tempfile.mkstemp(prefix='.' + path.name + '-', dir=path.parent)
    try:
        with os.fdopen(descriptor, 'w', encoding='utf-8') as handle:
            os.fchmod(handle.fileno(), metadata.st_mode & 0o777)
            os.fchown(handle.fileno(), metadata.st_uid, metadata.st_gid)
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
        directory = os.open(path.parent, os.O_DIRECTORY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        Path(temporary).unlink(missing_ok=True)

"""Account isolation, credential retirement, validation, and write safety."""
import crypt
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import password_service as service
from account_store import account_lock


class PasswordChangeTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.root = Path(self.directory.name)
        self.user = 'test.person@roommatefinder.eu'
        self.old = 'Initial password 2026!'
        self.new = 'New private passphrase 2026!'
        hashed = '{SHA512-CRYPT}' + crypt.crypt(self.old, crypt.mksalt(crypt.METHOD_SHA512))
        self.other = 'other@roommatefinder.eu:' + hashed + '::::::\n'
        self.users = self.root / 'users'
        self.users.write_text(self.user + ':' + hashed + '::::::\n' + self.other)
        self.users.chmod(0o640)
        self.export = self.root / 'credentials.json'
        self.export.write_text(json.dumps({'accounts': {self.user: self.old, 'other@roommatefinder.eu': self.old}}))
        self.export.chmod(0o600)
        self.request = {'username': self.user, 'current': self.old, 'new': self.new}

    def tearDown(self):
        self.directory.cleanup()

    def test_change_preserves_other_user_and_permissions_without_saving_new_password(self):
        before = self.users.stat()
        service.change_password(self.request, self.root)
        content = self.users.read_text()
        self.assertTrue(content.endswith(self.other))
        stored = content.splitlines()[0].split(':')[1].removeprefix('{SHA512-CRYPT}')
        self.assertEqual(crypt.crypt(self.new, stored), stored)
        self.assertNotEqual(crypt.crypt(self.old, stored), stored)
        after = self.users.stat()
        self.assertEqual((before.st_uid, before.st_gid, before.st_mode), (after.st_uid, after.st_gid, after.st_mode))
        export = json.loads(self.export.read_text())
        self.assertNotIn(self.user, export['accounts'])
        self.assertEqual(export['accounts']['other@roommatefinder.eu'], self.old)
        self.assertIn(self.user, export['password_changed'])
        self.assertNotIn(self.new, self.export.read_text() + content)

    def test_wrong_current_password_cannot_change_other_account(self):
        before = self.users.read_bytes(), self.export.read_bytes()
        with self.assertRaises(service.Rejected):
            service.change_password({**self.request, 'current': 'incorrect password'}, self.root)
        self.assertEqual(before, (self.users.read_bytes(), self.export.read_bytes()))

    def test_stale_session_password_cannot_change_password_again(self):
        service.change_password(self.request, self.root)
        with self.assertRaises(service.Rejected):
            service.change_password({**self.request, 'new': 'Another new passphrase'}, self.root)

    def test_unknown_account_is_not_created(self):
        before = self.users.read_bytes()
        with self.assertRaises(service.Rejected):
            service.change_password({**self.request, 'username': 'unknown@roommatefinder.eu'}, self.root)
        self.assertEqual(before, self.users.read_bytes())

    def test_bad_names_lengths_control_characters_and_same_password(self):
        bad = [{'username': '../users'}, {'username': 'test@external.eu'}, {'new': 'short'},
               {'new': 'x' * 129}, {'new': 'a' * 12 + '\n'}, {'new': ' ' * 12},
               {'new': self.old}, {'current': None}, {'new': '\ud800' * 12}]
        for change in bad:
            with self.subTest(change=tuple(change)):
                with self.assertRaises((service.Rejected, UnicodeError)):
                    service.change_password({**self.request, **change}, self.root)

    def test_account_lock_prevents_concurrent_write(self):
        with account_lock(self.root):
            with self.assertRaises(TimeoutError):
                with account_lock(self.root, timeout=.05):
                    self.fail('Second writer acquired the lock')

    def test_failed_atomic_replace_preserves_original_password_file(self):
        before = self.users.read_bytes()
        original_replace = os.replace
        def fail_users(source, target):
            if Path(target) == self.users:
                raise OSError('Injected failure')
            return original_replace(source, target)
        with patch('account_store.os.replace', side_effect=fail_users):
            with self.assertRaises(OSError):
                service.change_password(self.request, self.root)
        self.assertEqual(before, self.users.read_bytes())
        self.assertFalse(list(self.root.glob('.users-*')))


if __name__ == '__main__':
    unittest.main()

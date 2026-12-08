"""Exercise certificate issuance and renewal using a disposable private CA."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import configure_admin_tls as tls
import renew_certificate as renewal


@unittest.skipUnless(shutil.which("openssl"), "OpenSSL is required")
class AdminTlsTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.root_patch = patch.object(tls, "ROOT", self.root)
        self.root_patch.start()
        self.addCleanup(self.root_patch.stop)
        # Keep machine-wide OpenSSL defaults from duplicating the CA extensions.
        config = self.root / "test-ca.cnf"
        config.write_text("[req]\ndistinguished_name=dn\n[dn]\n")
        tls.run("openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "3650",
                "-config", str(config),
                "-subj", "/CN=Disposable test CA", "-keyout", str(self.root / "ca.key"),
                "-out", str(self.root / "ca.crt"), "-addext", "basicConstraints=critical,CA:TRUE",
                "-addext", "keyUsage=critical,keyCertSign,cRLSign")

    def test_certificate_identity_and_idempotence(self):
        tls.configure()
        original = (self.root / "admin.crt").read_bytes()
        tls.configure()
        self.assertEqual((self.root / "admin.crt").read_bytes(), original)
        identities = [("-verify_hostname", host) for host in (tls.HOST, tls.APP_HOST, tls.DATABASE_HOST, tls.MONGO_EXPRESS_HOST)]
        for flag, identity in identities + [("-verify_ip", tls.ADDRESS)]:
            tls.run("openssl", "verify", "-CAfile", str(self.root / "ca.crt"),
                    "-purpose", "sslserver", flag, identity, str(self.root / "admin.crt"))
        with self.assertRaises(subprocess.CalledProcessError):
            tls.run("openssl", "verify", "-CAfile", str(self.root / "ca.crt"),
                    "-verify_hostname", "unrelated.example", str(self.root / "admin.crt"))

    def test_missing_ca_cannot_create_a_new_trust_root(self):
        (self.root / "ca.key").unlink()
        with self.assertRaises(RuntimeError):
            tls.configure()
        self.assertFalse((self.root / "admin.key").exists())

    def test_certificate_missing_adminer_is_reissued(self):
        with patch.object(tls, "DATABASE_HOST", tls.HOST):
            tls.configure()
        original = (self.root / "admin.crt").read_bytes()
        tls.configure()
        self.assertNotEqual((self.root / "admin.crt").read_bytes(), original)
        tls.run("openssl", "verify", "-CAfile", str(self.root / "ca.crt"),
                "-verify_hostname", tls.DATABASE_HOST, str(self.root / "admin.crt"))

    def test_legacy_certificate_is_reissued_for_staging(self):
        with patch.object(tls, "HOST", "admin.roommatefinder.int"):
            tls.configure()
        original = (self.root / "admin.crt").read_bytes()
        tls.configure()
        self.assertNotEqual((self.root / "admin.crt").read_bytes(), original)
        tls.run("openssl", "verify", "-CAfile", str(self.root / "ca.crt"),
                "-verify_hostname", "admin.roommatefinder.staging", str(self.root / "admin.crt"))

    def test_certificate_missing_mongo_express_is_reissued(self):
        with patch.object(tls, "MONGO_EXPRESS_HOST", tls.HOST):
            tls.configure()
        original = (self.root / "admin.crt").read_bytes()
        tls.configure()
        self.assertNotEqual((self.root / "admin.crt").read_bytes(), original)
        tls.run("openssl", "verify", "-CAfile", str(self.root / "ca.crt"),
                "-verify_hostname", tls.MONGO_EXPRESS_HOST, str(self.root / "admin.crt"))

    def test_renewal_replaces_expiring_certificate_and_preserves_key(self):
        tls.configure()
        original_key = (self.root / "admin.key").read_bytes()
        tls.run("openssl", "x509", "-req", "-in", str(self.root / "admin.csr"),
                "-CA", str(self.root / "ca.crt"), "-CAkey", str(self.root / "ca.key"),
                "-set_serial", "2", "-days", "1", "-extfile", str(self.root / "admin.ext"),
                "-out", str(self.root / "admin.crt"))
        with patch.object(renewal, "ROOT", self.root):
            self.assertTrue(renewal.renew("admin"))
            self.assertFalse(renewal.renew("admin"))
        self.assertEqual((self.root / "admin.key").read_bytes(), original_key)
        tls.run("openssl", "verify", "-CAfile", str(self.root / "ca.crt"),
                "-verify_hostname", tls.HOST, str(self.root / "admin.crt"))


if __name__ == "__main__":
    unittest.main()

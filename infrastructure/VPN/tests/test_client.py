import base64
import importlib.util
import io
import json
from pathlib import Path
import secrets
import tempfile
import unittest
from unittest.mock import patch

SOURCE = Path(__file__).resolve().parents[1] / "installers" / "enroll.py"
spec = importlib.util.spec_from_file_location("client", SOURCE)
client = importlib.util.module_from_spec(spec)
spec.loader.exec_module(client)


class ClientTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        self.bundle = self.root / "bundle"
        self.bundle.mkdir()
        self.state = self.root / "state"
        self.private = base64.b64encode(secrets.token_bytes(32)).decode()
        self.public = base64.b64encode(secrets.token_bytes(32)).decode()
        self.bootstrap = {"network": "10.77.0.0/24", "endpoint": "192.0.2.1:51820",
            "allowed_ips": "10.77.0.1/32", "server_public_key": self.public,
            "enrollment_url": "https://192.0.2.1:8443/v1/enroll"}
        (self.bundle / "bootstrap.json").write_text(json.dumps(self.bootstrap))
        (self.bundle / "enrollment.token").write_text(secrets.token_urlsafe(32))
        self.reply = {"address": "10.77.0.2/32", "endpoint": self.bootstrap["endpoint"],
            "allowed_ips": "10.77.0.1/32", "server_public_key": self.public, "device_id": 8}

    def tearDown(self):
        # Windows chmod(0600) on directories can produce a read-only attribute.
        for path in self.root.rglob("*"):
            path.chmod(0o700)
        self.temporary.cleanup()

    def run_client(self, failure=None):
        outer = self
        class Opener:
            def open(self, request, timeout):
                if failure:
                    raise failure
                outer.assertNotIn(outer.private, request.data.decode())
                return io.BytesIO(json.dumps(outer.reply).encode())
        def wg(*args, data=None):
            return self.private if args[-1] == "genkey" else self.public
        with patch.object(client, "run", wg), patch.object(client.ssl, "create_default_context"), \
                patch.object(client.urllib.request, "build_opener", return_value=Opener()):
            client.enroll(self.bundle, self.state, "wg")

    def test_private_key_is_local_and_configuration_is_automatic(self):
        self.run_client()
        content = (self.state / "rfvpn.conf").read_text()
        self.assertIn("PrivateKey = " + self.private, content)
        self.assertIn("AllowedIPs = 10.77.0.1/32", content)
        self.assertIn("DNS = 10.77.0.1", content)
        self.assertNotIn("PostUp", content)
        self.assertFalse((self.state / "rfvpn.private").exists())

    def test_existing_device_gains_dns_without_enrollment_or_key_changes(self):
        self.run_client()
        config = self.state / "rfvpn.conf"
        original = config.read_text().replace("DNS = 10.77.0.1\n", "")
        config.write_text(original)
        self.run_client(AssertionError("An existing device must not enroll again"))
        self.run_client(AssertionError("Updating DNS must be repeatable"))
        content = config.read_text()
        self.assertEqual(content.count("DNS = 10.77.0.1"), 1)
        self.assertEqual(content.replace("DNS = 10.77.0.1\n", ""), original)

    def test_retry_preserves_identity_after_network_failure(self):
        with self.assertRaises(TimeoutError):
            self.run_client(TimeoutError())
        saved = (self.state / "rfvpn.private").read_text()
        self.run_client()
        self.assertIn(saved.strip(), (self.state / "rfvpn.conf").read_text())

    def test_server_cannot_push_default_route_or_unexpected_endpoint(self):
        for field, value in (("allowed_ips", "0.0.0.0/0"),
                             ("endpoint", "192.0.2.2:51820"),
                             ("address", "192.168.1.5/32"),
                             ("server_public_key", base64.b64encode(bytes(32)).decode())):
            original = self.reply[field]
            self.reply[field] = value
            with self.assertRaises(ValueError):
                self.run_client()
            self.assertFalse((self.state / "rfvpn.conf").exists())
            self.reply[field] = original


if __name__ == "__main__":
    unittest.main()

import base64
import concurrent.futures
import hashlib
import io
import json
from pathlib import Path
import secrets
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import api
import model

CFG = {"network": "10.77.0.0/24", "server_address": "10.77.0.1",
       "endpoint": "192.0.2.1:51820", "server_public_key": base64.b64encode(bytes(range(32))).decode()}


def key():
    return base64.b64encode(secrets.token_bytes(32)).decode()


class EnrollmentTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        model.STATE = Path(self.directory.name)
        self.db = model.connect()

    def tearDown(self):
        self.db.close()
        self.directory.cleanup()

    def invite(self, allowed=None):
        return model.issue(self.db, "alice-laptop", [5432] if allowed is None else allowed)

    def redeem(self, token, public=None):
        return model.enroll(self.db, {"token": token, "public_key": public or key()}, CFG)

    def test_token_stored_only_as_hash_and_ports_are_admin_selected(self):
        token = self.invite()
        row = self.db.execute("SELECT * FROM invites").fetchone()
        self.assertEqual(row["digest"], hashlib.sha256(token.encode()).hexdigest())
        result = self.redeem(token)
        self.assertEqual(result["address"], "10.77.0.2/32")
        self.assertEqual(result["allowed_ips"], "10.77.0.1/32")
        self.assertEqual(self.db.execute("SELECT ports FROM devices").fetchone()[0], "[5432]")

    def test_idempotent_retry_but_not_second_device(self):
        token, public = self.invite(), key()
        self.assertEqual(self.redeem(token, public), self.redeem(token, public))
        with self.assertRaises(model.Denied):
            self.redeem(token)

    def test_expired_revoked_and_unknown_invites(self):
        token = self.invite()
        self.db.execute("UPDATE invites SET expires=0")
        self.db.commit()
        with self.assertRaises(model.Denied):
            self.redeem(token)
        token = self.invite()
        self.db.execute("UPDATE invites SET revoked=1")
        self.db.commit()
        with self.assertRaises(model.Denied):
            self.redeem(token)
        with self.assertRaises(model.Denied):
            self.redeem(secrets.token_urlsafe(32))

    def test_revoked_device_cannot_reenroll_and_address_not_reused(self):
        token, public = self.invite(), key()
        device = self.redeem(token, public)
        model.revoke(self.db, device["device_id"])
        with self.assertRaises(model.Denied):
            self.redeem(token, public)
        self.assertEqual(self.redeem(self.invite())["address"], "10.77.0.3/32")

    def test_duplicate_key_rejected_even_with_new_invite(self):
        public = key()
        self.redeem(self.invite(), public)
        with self.assertRaises(model.Denied):
            self.redeem(self.invite(), public)

    def test_client_cannot_choose_ports_or_address(self):
        with self.assertRaises(model.Denied):
            model.enroll(self.db, {"token": self.invite(), "public_key": key(), "ports": [22]}, CFG)

    def test_validation_rejects_injection_and_invalid_keys(self):
        for value in ("bad\n[Peer]", "A" * 44, base64.b64encode(bytes(32)).decode(), None):
            with self.assertRaises(model.Denied):
                model.public_key(value)
        for value in ([True], [-1], [65536], ["22; drop"], None):
            with self.assertRaises(model.Denied):
                model.ports(value)

    def test_concurrent_redemption_has_one_winner(self):
        token = self.invite()
        def attempt(_):
            db = model.connect()
            try:
                model.enroll(db, {"token": token, "public_key": key()}, CFG)
                return True
            except model.Denied:
                return False
            finally:
                db.close()
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            self.assertEqual(sum(pool.map(attempt, range(4))), 1)

    def test_permissions_and_revocation_are_audited(self):
        device = self.redeem(self.invite())["device_id"]
        model.set_ports(self.db, device, [8080])
        model.revoke(self.db, device)
        events = [r[0] for r in self.db.execute("SELECT event FROM audit")]
        self.assertEqual(events, ["invite-issued", "device-enrolled", "ports-changed", "device-revoked"])

    def test_http_rejects_bad_requests_without_broker(self):
        for raw in (b"[]", b"null", b"{", b'{"ports":[22]}'):
            statuses = []
            result = api.application({"PATH_INFO": "/v1/enroll", "REQUEST_METHOD": "POST",
                "CONTENT_LENGTH": str(len(raw)), "wsgi.input": io.BytesIO(raw)},
                lambda status, headers: statuses.append(status))
            self.assertTrue(statuses[0].startswith("400"))
            self.assertNotIn(b"Traceback", b"".join(result))


if __name__ == "__main__":
    unittest.main()

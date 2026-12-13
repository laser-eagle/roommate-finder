import base64
import io
import json
from pathlib import Path
import secrets
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import email_tokens
import mailer
import model
import admin_api

CFG = {"network": "10.77.0.0/24", "server_address": "10.77.0.1",
       "endpoint": "192.0.2.1:51820", "server_public_key": base64.b64encode(bytes(range(32))).decode()}
MAIL = {"enabled": True, "domain": "roommatefinder.eu", "sender": "vpn@roommatefinder.eu"}


class EmailTokenTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        model.STATE = Path(self.temporary.name)
        self.db = model.connect()
        email_tokens.initialize(self.db)
        email_tokens.add_email(self.db, "Dev@Example.com")

    def tearDown(self):
        self.db.close()
        self.temporary.cleanup()

    def test_existing_token_is_emailed_without_approval(self):
        identifier = email_tokens.generate(self.db, "dev@example.com")
        email_tokens.request_token(self.db, "dev@example.com")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM token_requests").fetchone()[0], 0)
        sent = []
        mailer.send_batch(self.db, MAIL, lambda raw, email, cfg: sent.append((raw, email)))
        self.assertEqual(sent[0][1], "dev@example.com")
        self.assertIn(email_tokens.token_value(identifier).encode(), sent[0][0])
        self.assertEqual(len(email_tokens.available(self.db, "dev@example.com")), 1)

    def test_consumed_token_leaves_inventory_and_next_request_needs_approval(self):
        identifier = email_tokens.generate(self.db, "dev@example.com")
        result = model.enroll(self.db, {"token": email_tokens.token_value(identifier),
                              "public_key": base64.b64encode(secrets.token_bytes(32)).decode()}, CFG)
        self.assertGreater(result["device_id"], 0)
        self.assertEqual(email_tokens.available(self.db, "dev@example.com"), [])
        self.assertEqual(email_tokens.snapshot(self.db)["tokens"][0]["status"], "used")
        email_tokens.request_token(self.db, "dev@example.com")
        self.assertEqual(len(email_tokens.snapshot(self.db)["requests"]), 1)

    def test_multiple_preapproved_tokens_do_not_require_repeat_approval(self):
        first = email_tokens.generate(self.db, "dev@example.com")
        second = email_tokens.generate(self.db, "dev@example.com")
        model.enroll(self.db, {"token": email_tokens.token_value(first),
                     "public_key": base64.b64encode(secrets.token_bytes(32)).decode()}, CFG)
        email_tokens.request_token(self.db, "dev@example.com")
        self.assertEqual(self.db.execute("SELECT token_id FROM token_mail").fetchone()[0], second)
        self.assertEqual(email_tokens.snapshot(self.db)["requests"], [])

    def test_approval_creates_token_and_email_but_repeat_request_is_deduplicated(self):
        for _ in range(3):
            email_tokens.request_token(self.db, "dev@example.com")
        requests = email_tokens.snapshot(self.db)["requests"]
        self.assertEqual(len(requests), 1)
        email_tokens.resolve_request(self.db, requests[0]["id"], True)
        self.assertEqual(len(email_tokens.available(self.db, "dev@example.com")), 1)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM token_mail").fetchone()[0], 1)

    def test_public_response_does_not_disclose_allowlist_or_tokens(self):
        allowed = email_tokens.request_token(self.db, "dev@example.com")
        unknown = email_tokens.request_token(self.db, "unknown@example.com")
        self.assertEqual(allowed, unknown)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM token_requests").fetchone()[0], 1)

    def test_new_approval_is_emailed_even_after_recent_used_token_delivery(self):
        identifier = email_tokens.generate(self.db, "dev@example.com")
        email_tokens.request_token(self.db, "dev@example.com")
        model.enroll(self.db, {"token": email_tokens.token_value(identifier),
                     "public_key": base64.b64encode(secrets.token_bytes(32)).decode()}, CFG)
        email_tokens.request_token(self.db, "dev@example.com")
        request = email_tokens.snapshot(self.db)["requests"][0]
        email_tokens.resolve_request(self.db, request["id"], True)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM token_mail").fetchone()[0], 2)

    def test_disabled_email_revokes_tokens_and_devices(self):
        identifier = email_tokens.generate(self.db, "dev@example.com")
        result = model.enroll(self.db, {"token": email_tokens.token_value(identifier),
                              "public_key": base64.b64encode(secrets.token_bytes(32)).decode()}, CFG)
        email_tokens.generate(self.db, "dev@example.com")
        email_tokens.disable_email(self.db, "dev@example.com")
        self.assertEqual(email_tokens.available(self.db, "dev@example.com"), [])
        self.assertEqual(self.db.execute("SELECT revoked FROM devices WHERE id=?", (result["device_id"],)).fetchone()[0], 1)

    def test_consumption_cancels_queued_mail_and_disabled_delivery_sends_nothing(self):
        identifier = email_tokens.generate(self.db, "dev@example.com")
        email_tokens.request_token(self.db, "dev@example.com")
        self.assertEqual(mailer.send_batch(self.db, {**MAIL, "enabled": False}, lambda *a: self.fail()), 0)
        model.enroll(self.db, {"token": email_tokens.token_value(identifier),
                     "public_key": base64.b64encode(secrets.token_bytes(32)).decode()}, CFG)
        mailer.send_batch(self.db, MAIL, lambda *a: self.fail())
        self.assertEqual(self.db.execute("SELECT status FROM token_mail").fetchone()[0], "cancelled")

    def test_redelivery_throttle_and_failure_metadata_do_not_store_token(self):
        identifier = email_tokens.generate(self.db, "dev@example.com")
        for _ in range(3):
            email_tokens.request_token(self.db, "dev@example.com")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM token_mail").fetchone()[0], 1)
        def fail(*args):
            raise OSError("secret must not appear")
        mailer.send_batch(self.db, MAIL, fail)
        self.assertEqual(self.db.execute("SELECT last_error FROM token_mail").fetchone()[0], "OSError")
        self.assertNotIn(email_tokens.token_value(identifier), json.dumps(email_tokens.snapshot(self.db)))

    @patch.object(admin_api.admin_auth, "access_status", return_value=200)
    def test_admin_post_requires_csrf_header_and_same_origin(self, authenticated):
        for origin, header in (("http://attacker.invalid", "RoommateAdmin"), ("http://10.77.0.1:9090", "")):
            statuses = []
            admin_api.application({"PATH_INFO": "/api/vpn/action", "REQUEST_METHOD": "POST",
                "CONTENT_TYPE": "application/json", "CONTENT_LENGTH": "2", "wsgi.input": io.BytesIO(b"{}"),
                "HTTP_ORIGIN": origin, "HTTP_X_REQUESTED_WITH": header}, lambda s, h: statuses.append(s))
            self.assertTrue(statuses[0].startswith("400"))


if __name__ == "__main__":
    unittest.main()

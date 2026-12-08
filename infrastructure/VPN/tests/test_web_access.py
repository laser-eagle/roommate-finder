"""Shared HTTPS must preserve each device's individual service permissions."""
import io
from pathlib import Path
import sqlite3
import sys
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import admin_api
import web_access


class WebAccessTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.addCleanup(self.db.close)
        self.db.execute("CREATE TABLE devices(address TEXT, ports TEXT, revoked INTEGER)")
        self.db.executemany("INSERT INTO devices VALUES(?,?,?)", [
            ("10.77.0.2", "[8080]", 0), ("10.77.0.3", "[9090]", 0),
            ("10.77.0.4", "[5432,27017]", 0), ("10.77.0.5", "[8080,8081,9090]", 1),
            ("10.77.0.6", "[8081]", 0),
        ])

    def test_service_permissions_and_revocation_are_independent(self):
        for address, adminer, admin in (("10.77.0.2", True, False), ("10.77.0.3", False, True),
                                      ("10.77.0.4", False, False), ("10.77.0.5", False, False),
                                      ("10.77.0.99", False, False)):
            self.assertEqual(web_access.permitted(self.db, address, 8080), adminer)
            self.assertEqual(web_access.permitted(self.db, address, 9090), admin)
        self.db.execute("UPDATE devices SET ports='[]' WHERE address='10.77.0.2'")
        self.assertFalse(web_access.permitted(self.db, "10.77.0.2", 8080))

    def test_mongo_express_permission_does_not_grant_other_panels(self):
        self.assertTrue(web_access.permitted(self.db, "10.77.0.6", 8081))
        for port in (8080, 9090):
            self.assertFalse(web_access.permitted(self.db, "10.77.0.6", port))
        for address in ("10.77.0.2", "10.77.0.3", "10.77.0.4", "10.77.0.5", "10.77.0.99"):
            self.assertFalse(web_access.permitted(self.db, address, 8081))
        self.db.execute("UPDATE devices SET revoked=1 WHERE address='10.77.0.6'")
        self.assertFalse(web_access.permitted(self.db, "10.77.0.6", 8081))

    def test_staging_app_has_its_own_device_permission(self):
        self.assertFalse(web_access.permitted(self.db, "10.77.0.2", 9185))
        self.db.execute("UPDATE devices SET ports='[9185]' WHERE address='10.77.0.2'")
        self.assertTrue(web_access.permitted(self.db, "10.77.0.2", 9185))
        self.assertFalse(web_access.permitted(self.db, "10.77.0.2", 9090))
        self.db.execute("UPDATE devices SET revoked=1 WHERE address='10.77.0.2'")
        self.assertFalse(web_access.permitted(self.db, "10.77.0.2", 9185))

    def test_invalid_addresses_and_unrelated_services_fail_closed(self):
        for address in ("invalid", "10.77.0.2, 127.0.0.1", "::1", None):
            self.assertFalse(web_access.permitted(self.db, address, 8080))
        for port in (443, 5432, "8080", True):
            self.assertFalse(web_access.permitted(self.db, "10.77.0.2", port))
        self.assertTrue(web_access.permitted(self.db, "10.77.0.1", 8080))

    def environ(self, **updates):
        return {"REMOTE_ADDR": "127.0.0.1", "REQUEST_METHOD": "GET", "PATH_INFO": "/internal/web-access",
                "HTTP_X_REAL_IP": "10.77.0.2", "HTTP_X_VPN_SERVICE": "8080", **updates}

    def test_only_loopback_subrequests_reach_broker(self):
        with patch.object(web_access.socket, "socket") as connect:
            for updates in ({"REMOTE_ADDR": "10.77.0.2"}, {"REQUEST_METHOD": "POST"},
                            {"HTTP_X_REAL_IP": "invalid"}, {"HTTP_X_VPN_SERVICE": "443"}):
                self.assertEqual(web_access.check(self.environ(**updates)), 403)
            connect.assert_not_called()

    def test_broker_failure_does_not_allow_access(self):
        with patch.object(web_access.socket, "AF_UNIX", 1, create=True), \
                patch.object(web_access.socket, "socket", side_effect=OSError):
            self.assertEqual(web_access.check(self.environ()), 503)

    def test_endpoint_requires_positive_permission_without_admin_session(self):
        for allowed, status in ((b'true', '200 OK'), (b'false', '403 Forbidden')):
            client = MagicMock()
            client.makefile.return_value.__enter__.return_value = io.BytesIO(
                b'{"status":200,"body":{"allowed":' + allowed + b'}}\n')
            statuses = []
            with patch.object(web_access.socket, "AF_UNIX", 1, create=True), \
                    patch.object(web_access.socket, "socket") as connect:
                connect.return_value.__enter__.return_value = client
                admin_api.application(self.environ(), lambda value, headers: statuses.append(value))
            self.assertEqual(statuses, [status])
            client.sendall.assert_called_once_with(
                b'{"op": "web-access", "address": "10.77.0.2", "port": 8080}\n')


if __name__ == "__main__":
    unittest.main()

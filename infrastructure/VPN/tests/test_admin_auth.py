"""Passwordless administration still requires each device's live permission."""
import io
import json
from pathlib import Path
import sqlite3
import sys
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import admin_api
import web_access


class AdminAccessTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.addCleanup(self.db.close)
        self.db.execute("CREATE TABLE devices(address TEXT, ports TEXT, revoked INTEGER)")
        self.db.executemany("INSERT INTO devices VALUES(?,?,?)", [
            ("10.77.0.2", "[8080,8081,5432,27017]", 0),
            ("10.77.0.3", "[9090]", 0), ("10.77.0.4", "[9090]", 1),
        ])
        self.requests = []
        self.client = MagicMock()

        def send(raw):
            request = json.loads(raw)
            self.requests.append(request)
            if request["op"] == "web-access":
                body = {"allowed": web_access.permitted(self.db, request["address"], request["port"])}
            else:
                body = {"devices": []}
            self.client.makefile.return_value.__enter__.return_value = io.BytesIO(
                json.dumps({"status": 200, "body": body}).encode())

        self.client.sendall.side_effect = send
        af = patch.object(web_access.socket, "AF_UNIX", 1, create=True)
        af.start()
        self.addCleanup(af.stop)
        sockets = patch.object(web_access.socket, "socket")
        self.connect = sockets.start()
        self.connect.return_value.__enter__.return_value = self.client
        self.addCleanup(sockets.stop)

    def call(self, path="/api/auth/session", address="10.77.0.3", **updates):
        environ = {"PATH_INFO": path, "REQUEST_METHOD": "GET", "REMOTE_ADDR": "127.0.0.1",
                   "HTTP_X_REAL_IP": address, "wsgi.input": io.BytesIO(b"{}"), **updates}
        result = {}
        def start(status, headers):
            result.update(status=int(status.split()[0]), headers=dict(headers))
        result["body"] = json.loads(b"".join(admin_api.application(environ, start)))
        return result

    def test_admin_opens_without_credentials_or_cookie(self):
        result = self.call()
        self.assertEqual(result["status"], 200)
        self.assertTrue(result["body"]["authenticated"])
        self.assertNotIn("Set-Cookie", result["headers"])
        self.assertNotIn("WWW-Authenticate", result["headers"])
        self.assertEqual(self.call("/api/vpn/state")["status"], 200)
        self.assertEqual(self.requests[-1], {"op": "snapshot"})

    def test_database_only_revoked_and_unknown_devices_cannot_access_apis(self):
        for address in ("10.77.0.2", "10.77.0.4", "10.77.0.99"):
            for path in ("/api/auth/session", "/api/vpn/state", "/api/traces", "/api/vpn/security", "/api/vpn/action"):
                result = self.call(path, address, HTTP_X_VPN_SERVICE="8080", HTTP_COOKIE="roommate_admin_session=old",
                                   REQUEST_METHOD="POST" if path.endswith("action") else "GET")
                self.assertEqual(result["status"], 403)
                self.assertNotIn("WWW-Authenticate", result["headers"])
        self.assertTrue(all(request["op"] == "web-access" and request["port"] == 9090 for request in self.requests))

    def test_removing_permission_takes_effect_on_next_request(self):
        self.assertEqual(self.call()["status"], 200)
        self.db.execute("UPDATE devices SET ports='[]' WHERE address='10.77.0.3'")
        self.assertEqual(self.call("/api/vpn/state")["status"], 403)

    def test_direct_or_missing_client_identity_cannot_authorize(self):
        for updates in ({"REMOTE_ADDR": "10.77.0.3"}, {"HTTP_X_REAL_IP": ""}, {"HTTP_X_REAL_IP": "invalid"}):
            self.assertEqual(self.call(**updates)["status"], 403)
        self.connect.assert_not_called()

    def test_permission_broker_failure_fails_closed(self):
        self.connect.side_effect = OSError
        for path in ("/api/auth/session", "/api/vpn/state"):
            self.assertEqual(self.call(path)["status"], 503)

    def test_post_is_checked_using_fixed_admin_permission(self):
        raw = b'{"op":"snapshot"}'
        result = self.call("/api/vpn/action", REQUEST_METHOD="POST", CONTENT_TYPE="application/json",
                           CONTENT_LENGTH=str(len(raw)), HTTP_X_REQUESTED_WITH="RoommateAdmin",
                           HTTP_ORIGIN="https://admin.roommatefinder.staging", HTTP_X_VPN_SERVICE="8081",
                           **{"wsgi.input": io.BytesIO(raw)})
        self.assertEqual(result["status"], 200)
        self.assertEqual(self.requests[0], {"op": "web-access", "address": "10.77.0.3", "port": 9090})

    def test_old_login_and_logout_endpoints_are_removed(self):
        for path in ("/api/auth/login", "/api/auth/logout"):
            self.assertEqual(self.call(path, REQUEST_METHOD="POST")["status"], 404)
        self.connect.assert_not_called()


if __name__ == "__main__":
    unittest.main()

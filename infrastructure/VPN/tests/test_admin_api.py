import io
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import admin_api


class AdminOriginTests(unittest.TestCase):
    def request(self, origin, csrf="RoommateAdmin"):
        status = []
        environ = {"REQUEST_METHOD": "POST", "PATH_INFO": "/api/vpn/action",
                   "CONTENT_TYPE": "application/json", "CONTENT_LENGTH": "2",
                   "HTTP_X_REQUESTED_WITH": csrf, "HTTP_ORIGIN": origin,
                   "wsgi.input": io.BytesIO(b"{}")}
        with patch.object(admin_api.socket, "AF_UNIX", 1, create=True), \
                patch.object(admin_api.admin_auth, "access_status", return_value=200), \
                patch.object(admin_api.socket, "socket", side_effect=OSError) as connect:
            admin_api.application(environ, lambda value, headers: status.append(value))
            return status[0], connect.called

    def test_internal_hostname_can_reach_the_broker(self):
        self.assertEqual(self.request("https://admin.roommatefinder.staging"), ("503 Service Unavailable", True))
        self.assertEqual(self.request("https://10.77.0.1"), ("503 Service Unavailable", True))

    def test_foreign_origins_and_missing_csrf_header_are_rejected(self):
        for origin in ("http://164.92.93.199", "https://admin.roommatefinder.staging.attacker.example",
                       "http://admin.roommatefinder.staging", "https://admin.roommatefinder.int", "null", None):
            self.assertEqual(self.request(origin), ("400 Bad Request", False))
        self.assertEqual(self.request("https://admin.roommatefinder.staging", ""), ("400 Bad Request", False))


if __name__ == "__main__":
    unittest.main()

"""Passwordless panels retain origin checks and private backend credentials."""
from http.client import HTTPConnection
from contextlib import closing
from http.server import ThreadingHTTPServer
from pathlib import Path
import sys
import threading
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import local_proxy
from roommate_mongo_gateway import AutomaticAccess
from roommate_mongo_gateway.server import make_handler
from test_mongo_login import Backend


class AutomaticBackend(Backend):
    do_POST = Backend.do_GET


class AutomaticGatewayTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.backend = ThreadingHTTPServer(("127.0.0.1", 0), AutomaticBackend)
        cls.gateways = {}
        for suffix, label in (("local", "Developer"), ("staging", "Testing/Staging")):
            host = "mongo-express.db." + suffix
            access = AutomaticAccess(host, label, "user", "pass")
            server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(access, cls.backend.server_port))
            cls.gateways[host] = (access, server)
        for server in [cls.backend] + [item[1] for item in cls.gateways.values()]:
            threading.Thread(target=server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        for server in [cls.backend] + [item[1] for item in cls.gateways.values()]:
            server.shutdown()
            server.server_close()

    def setUp(self):
        Backend.reject = False

    def request(self, host, path="/", method="GET", headers=None):
        request_headers = {"Host": host, "X-Forwarded-Proto": "https", **(headers or {})}
        with closing(HTTPConnection("127.0.0.1", self.gateways[host][1].server_port, timeout=3)) as connection:
            connection.request(method, path, headers=request_headers)
            response = connection.getresponse()
            body = response.read().decode()
            self.assertIsNone(response.getheader("WWW-Authenticate"))
            return response.status, response.headers, body

    def test_panels_open_without_browser_credentials_or_sessions(self):
        for host, (access, _) in self.gateways.items():
            status, headers, body = self.request(host, headers={"Authorization":"Basic attacker",
                "Cookie":"__Host-rf-mongo-session=old; backend=kept"})
            self.assertEqual(status, 200)
            self.assertIsNone(headers.get("Set-Cookie"))
            self.assertIn(access.label, body)
            self.assertNotIn("Sign out", body)
            self.assertNotIn("Sign in", body)
            self.assertEqual(Backend.last_headers["Authorization"], "Basic dXNlcjpwYXNz")
            self.assertEqual(Backend.last_headers["Cookie"], "backend=kept")
            self.assertFalse(access.SESSIONS)

    def test_mutations_require_the_matching_origin(self):
        for host in self.gateways:
            self.assertEqual(self.request(host, method="POST")[0], 403)
            self.assertEqual(self.request(host, method="POST", headers={"Origin":"https://attacker.invalid"})[0], 403)
            self.assertEqual(self.request(host, method="POST", headers={"Origin":"https://"+host})[0], 200)
            other = next(name for name in self.gateways if name != host)
            self.assertEqual(self.request(host, method="POST", headers={"Origin":"https://"+other})[0], 403)

    def test_old_login_routes_redirect_to_the_panel(self):
        for host in self.gateways:
            status, headers, _ = self.request(host, "/_auth/login")
            self.assertEqual(status, 303)
            self.assertEqual(headers["Location"], "/")

    def test_missing_backend_credentials_fail_without_a_login_prompt(self):
        for host, (access, _) in self.gateways.items():
            authorization = access.authorization
            try:
                access.authorization = None
                self.assertEqual(self.request(host)[0], 503)
            finally:
                access.authorization = authorization

    def test_rejected_backend_credentials_do_not_reach_the_browser(self):
        Backend.reject = True
        for host in self.gateways:
            status, headers, body = self.request(host)
            self.assertEqual(status, 502)
            self.assertIsNone(headers.get("Location"))
            self.assertNotIn("dXNlcjpwYXNz", body)


if __name__ == "__main__":
    unittest.main()

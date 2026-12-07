"""Exercise Adminer forwarding and isolate it from the developer APIs."""
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import sys
import threading
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server
from local_proxy import LOGIN as mongo_login
from tls import Redirect


class Upstream(BaseHTTPRequestHandler):
    requests = []

    def do_GET(self):
        size = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(size)
        self.requests.append((self.command, self.path, dict(self.headers), body))
        self.send_response(200)
        self.send_header("Set-Cookie", "session=example; HttpOnly; Path=/")
        self.send_header("Set-Cookie", "preference=example; Secure")
        self.send_header("Location", "http://adminer.db.local/?pgsql=postgresql")
        self.send_header("Content-Length", "7")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(b"Adminer")

    do_POST = do_HEAD = do_GET
    do_PUT = do_PATCH = do_DELETE = do_OPTIONS = do_GET

    def log_message(self, *args):
        pass


class AdminerProxyTests(unittest.TestCase):
    def setUp(self):
        import local_proxy
        for name, value in (("username", "test"), ("password", "test")):
            configured = patch.object(local_proxy.ADMINER, name, value)
            configured.start()
            self.addCleanup(configured.stop)
        Upstream.requests = []
        self.upstream = self.start(Upstream)
        self.panel = self.start(server.Handler)
        self.redirect = self.start(Redirect)
        self.environment = patch.dict(os.environ, DEVELOPER_PANEL_TLS_DIR="/test",
                                      DEVELOPER_ADMINER_PORT=str(self.upstream.server_port))
        self.environment.start()
        self.addCleanup(self.environment.stop)

    def start(self, handler):
        http = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=http.serve_forever, daemon=True).start()
        self.addCleanup(http.server_close)
        self.addCleanup(http.shutdown)
        return http

    def request(self, method="GET", path="/", body=None, headers=None, redirect=False):
        connection = HTTPConnection("127.0.0.1", (self.redirect if redirect else self.panel).server_port, timeout=3)
        try:
            connection.request(method, path, body=body, headers={"Host": "adminer.db.local", **(headers or {})})
            response = connection.getresponse()
            return response.status, response.getheaders(), response.read()
        finally:
            connection.close()

    def test_forms_cookies_queries_and_https_forwarding(self):
        status, headers, body = self.request("POST", "/?pgsql=postgresql", "auth=test",
            {"Origin": "https://adminer.db.local", "Cookie": "session=example", "X-Forwarded-Proto": "http"})
        self.assertEqual((status, body), (200, b"Adminer"))
        method, path, forwarded, payload = Upstream.requests[-1]
        self.assertEqual((method, path, payload), ("POST", "/?pgsql=postgresql", b"auth=test"))
        self.assertEqual(forwarded["X-Forwarded-Proto"], "https")
        self.assertEqual(forwarded["Host"], "adminer.db.local")
        self.assertEqual(forwarded["Cookie"], "session=example")
        cookies = [value for name, value in headers if name == "Set-Cookie"]
        self.assertEqual(len(cookies), 2)
        self.assertTrue(all("Secure" in cookie for cookie in cookies))
        self.assertIn(("Location", "https://adminer.db.local/?pgsql=postgresql"), headers)
        self.assertEqual(self.request("HEAD")[2], b"")

    def test_foreign_origins_hosts_and_absolute_targets_do_not_reach_adminer(self):
        for headers in ({"Origin": "https://attacker.example"}, {"Origin": "http://adminer.db.local"},
                        {"Host": "adminer.db.local.attacker.example"}, {"Sec-Fetch-Site": "cross-site"}):
            self.assertEqual(self.request(headers=headers)[0], 403)
        self.assertEqual(self.request(path="http://attacker.example/")[0], 400)
        self.assertEqual(self.request("POST", headers={"Content-Length": "999999999"})[0], 413)
        self.assertEqual(Upstream.requests, [])
        self.assertEqual(self.request("POST", headers={"Host": "admin.roommatefinder.local"})[0], 405)

    def test_http_redirect_retains_host_path_and_query(self):
        status, headers, _ = self.request(path="/?pgsql=postgresql", redirect=True)
        self.assertEqual(status, 308)
        self.assertIn(("Location", "https://adminer.db.local/?pgsql=postgresql"), headers)
        self.assertEqual(self.request(headers={"Host": "attacker.example"}, redirect=True)[0], 403)

    def test_unavailable_adminer_does_not_break_developer_panel(self):
        with patch("roommate_mongo_gateway.proxy.HTTPConnection") as connection:
            connection.return_value.request.side_effect = ConnectionRefusedError
            self.assertEqual(self.request()[0], 502)
        self.assertEqual(self.request(headers={"Host": "admin.roommatefinder.local"})[0], 200)

    def test_mongo_express_auth_and_methods_use_its_own_upstream(self):
        with patch.dict(os.environ, DEVELOPER_MONGO_EXPRESS_PORT=str(self.upstream.server_port),
                        DEVELOPER_ADMINER_PORT="1"), patch.object(mongo_login, "authorize",
                        return_value=mongo_login.Session("Basic dGVzdDp0ZXN0", "csrf", 999999999)):
            headers = {"Host": "mongo-express.db.local", "Origin": "https://mongo-express.db.local",
                       "Authorization": "Basic dGVzdDp0ZXN0", "Content-Type": "application/json"}
            for method in ("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"):
                self.assertEqual(self.request(method, "/db/example?test=1", "{}", headers)[0], 200)
                actual_method, path, actual_headers, body = Upstream.requests[-1]
                self.assertEqual((actual_method, path, body), (method, "/db/example?test=1", b"{}"))
                self.assertEqual(actual_headers["Host"], "mongo-express.db.local")
                self.assertEqual(actual_headers["Authorization"], headers["Authorization"])
            count = len(Upstream.requests)
            for origin in ("https://adminer.db.local", "http://mongo-express.db.local", "https://attacker.example"):
                self.assertEqual(self.request("POST", headers={**headers, "Origin": origin})[0], 403)
            self.assertEqual(len(Upstream.requests), count)

    def test_mongo_express_redirect_and_developer_method_isolation(self):
        status, headers, _ = self.request(path="/db/example?test=1",
            headers={"Host": "mongo-express.db.local"}, redirect=True)
        self.assertEqual(status, 308)
        self.assertIn(("Location", "https://mongo-express.db.local/db/example?test=1"), headers)
        for method in ("PUT", "PATCH", "DELETE", "OPTIONS"):
            self.assertEqual(self.request(method, headers={"Host": "admin.roommatefinder.local"})[0], 405)


if __name__ == "__main__":
    unittest.main()

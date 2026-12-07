"""Adminer handshake, session recovery, and safe handling of expired forms."""
from contextlib import closing
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import threading
import unittest
from urllib.parse import parse_qs

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import local_proxy
from roommate_mongo_gateway import AdminerAccess
from roommate_mongo_gateway.server import make_handler


class Backend(BaseHTTPRequestHandler):
    posts = []
    reject = False

    def do_GET(self):
        authenticated = "adminer_sid=authenticated" in self.headers.get("Cookie", "")
        body = (b'<body>Database page<input name="logout" type="submit" value="Logout"></body>' if authenticated else
                b'<form><input type="hidden" name="token" value="csrf"><input name="auth[password]" type="password"></form>')
        self.send_response(200 if authenticated or self.path == "/" else 403)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if not authenticated:
            self.send_header("Set-Cookie", "adminer_sid=anonymous; HttpOnly; Path=/; SameSite=Lax")
            self.send_header("Set-Cookie", "adminer_key=test-key; HttpOnly; Path=/; SameSite=Lax")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        form = parse_qs(self.rfile.read(int(self.headers.get("Content-Length", 0))).decode())
        self.posts.append(form)
        valid = (not self.reject and form.get("auth[username]") == ["roommate"] and
                 form.get("auth[password]") == ["db-pass"] and form.get("token") == ["csrf"] and
                 "adminer_sid=anonymous" in self.headers.get("Cookie", "") and
                 "adminer_key=test-key" in self.headers.get("Cookie", ""))
        if not valid:
            self.do_GET()
            return
        self.send_response(302)
        self.send_header("Location", "?pgsql=postgresql&username=roommate&db=roommate_finder")
        self.send_header("Set-Cookie", "adminer_sid=authenticated; HttpOnly; Path=/; SameSite=Lax")
        self.end_headers()

    def log_message(self, *args):
        pass


class AdminerAutomaticTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.backend = ThreadingHTTPServer(("127.0.0.1", 0), Backend)
        cls.gateways = {}
        for suffix in ("local", "staging"):
            host = "adminer.db." + suffix
            access = AdminerAccess(host, suffix, "roommate", "db-pass", "roommate_finder")
            cls.gateways[host] = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(access, cls.backend.server_port))
        for server in [cls.backend, *cls.gateways.values()]:
            threading.Thread(target=server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        for server in [cls.backend, *cls.gateways.values()]:
            server.shutdown()
            server.server_close()

    def setUp(self):
        Backend.posts = []
        Backend.reject = False

    def request(self, host, path="/", method="GET", body=None, cookie="", origin=None):
        headers = {"Host": host, "X-Forwarded-Proto": "https", "Cookie": cookie}
        if origin:
            headers["Origin"] = origin
        with closing(HTTPConnection("127.0.0.1", self.gateways[host].server_port, timeout=3)) as connection:
            connection.request(method, path, body=body, headers=headers)
            response = connection.getresponse()
            content = response.read().decode()
            self.assertNotIn("db-pass", content)
            self.assertIsNone(response.getheader("WWW-Authenticate"))
            return response.status, response.headers, content

    def test_automatic_handshake_and_authenticated_page(self):
        for host in self.gateways:
            status, headers, _ = self.request(host)
            self.assertEqual(status, 303)
            self.assertIn("username=roommate", headers["Location"])
            self.assertTrue(all("Secure" in value for value in headers.get_all("Set-Cookie")))
            self.assertEqual(Backend.posts[-1]["auth[server]"], ["postgresql"])
            status, _, body = self.request(host, headers["Location"], cookie="adminer_sid=authenticated")
            self.assertEqual(status, 200)
            self.assertIn("Database page", body)
            self.assertNotIn("Logout", body)
            self.assertNotIn('auth[password]', body)

    def test_expired_get_session_recovers_at_the_original_page(self):
        path = "/?pgsql=postgresql&username=roommate&db=other&select=example"
        for host in self.gateways:
            status, headers, _ = self.request(host, path, cookie="adminer_sid=expired")
            self.assertEqual(status, 303)
            self.assertEqual(headers["Location"], path)

    def test_expired_mutation_is_not_replayed(self):
        for host in self.gateways:
            before = len(Backend.posts)
            status, _, _ = self.request(host, method="POST", body="sql=example", origin="https://" + host)
            self.assertEqual(status, 409)
            self.assertEqual(len(Backend.posts), before + 1)

    def test_bad_credentials_fail_without_redirect_loops(self):
        Backend.reject = True
        for host in self.gateways:
            status, headers, _ = self.request(host)
            self.assertEqual(status, 502)
            self.assertIsNone(headers.get("Location"))

    def test_foreign_origin_does_not_reach_the_database(self):
        for host in self.gateways:
            self.assertEqual(self.request(host, method="POST", body="sql=example", origin="https://attacker.test")[0], 403)
        self.assertEqual(Backend.posts, [])


if __name__ == "__main__":
    unittest.main()

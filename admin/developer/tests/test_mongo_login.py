"""Form authentication, CSRF, session lifecycle, and upstream isolation."""
from http.client import HTTPConnection
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
import sys
import threading
import unittest
from unittest.mock import patch
from urllib.parse import urlencode

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from local_proxy import LOGIN as mongo_login
import server


class Backend(BaseHTTPRequestHandler):
    reject = False
    last_headers = {}

    def do_GET(self):
        Backend.last_headers = dict(self.headers)
        if Backend.reject or self.headers.get("Authorization") != "Basic dXNlcjpwYXNz":
            self.send_response(401)
            self.send_header("WWW-Authenticate", 'Basic realm="test"')
            self.end_headers()
            return
        body = (b'<html><head></head><body><nav id="navbar"><a class="navbar-brand" href="/">'
                b'Mongo Express</a></nav>Database page</body></html>')
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class MongoLoginTests(unittest.TestCase):
    hostname = "mongo-express.db.local"
    login = mongo_login
    @classmethod
    def setUpClass(cls):
        from roommate_mongo_gateway import Login
        cls.login = Login(cls.hostname, "Developer")
        cls.gateway_patch = patch("local_proxy.LOGIN", cls.login)
        cls.gateway_patch.start()
        cls.backend = ThreadingHTTPServer(("127.0.0.1", 0), Backend)
        cls.panel = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        for http in (cls.backend, cls.panel):
            threading.Thread(target=http.serve_forever, daemon=True).start()
        cls.env = patch.dict(os.environ, DEVELOPER_PANEL_TLS_DIR="/test",
                             DEVELOPER_MONGO_EXPRESS_PORT=str(cls.backend.server_port))
        cls.env.start()

    @classmethod
    def tearDownClass(cls):
        cls.env.stop()
        cls.gateway_patch.stop()
        for http in (cls.backend, cls.panel):
            http.shutdown()
            http.server_close()

    def setUp(self):
        self.login.SESSIONS.clear()
        self.login.ATTEMPTS.clear()
        Backend.reject = False

    def request(self, path="/", method="GET", form=None, jar="", origin=None, extra=None):
        headers = {"Host": self.hostname, "Cookie": jar, "X-Forwarded-Proto": "https"}
        if method == "POST":
            headers.update({"Content-Type": "application/x-www-form-urlencoded", "Origin": origin if origin is not None else "https://" + self.hostname})
        headers.update(extra or {})
        connection = HTTPConnection("127.0.0.1", self.panel.server_port, timeout=3)
        try:
            connection.request(method, path, body=urlencode(form) if form else None, headers=headers)
            response = connection.getresponse()
            body = response.read().decode()
            cookie_headers = response.headers.get_all("Set-Cookie", [])
            cookies = SimpleCookie()
            for header in cookie_headers:
                cookies.load(header)
            self.assertIsNone(response.getheader("WWW-Authenticate"))
            return response.status, response.headers, body, cookies
        finally:
            connection.close()

    def form(self):
        status, _, body, jar = self.request("/_auth/login")
        self.assertEqual(status, 200)
        csrf = re.search('name="csrf" value="([^"]+)"', body)[1]
        return csrf, f"{self.login.LOGIN_COOKIE}={jar[self.login.LOGIN_COOKIE].value}"

    def sign_in(self, password="pass"):
        csrf, jar = self.form()
        return self.request("/_auth/login", "POST", {"username": "user", "password": password, "csrf": csrf}, jar)

    def test_anonymous_and_cached_basic_credentials_show_form(self):
        for path in ("/", "/db/admin/"):
            status, headers, _, _ = self.request(path, extra={"Authorization": "Basic dXNlcjpwYXNz"})
            self.assertEqual(status, 303)
            self.assertEqual(headers["Location"], "/_auth/login")
        self.assertEqual(self.request("/db/admin", "POST", {"test": "1"})[0], 401)

    def test_login_secure_cookie_toolbar_and_logout_revoke_session(self):
        status, headers, _, jar = self.sign_in()
        self.assertEqual(status, 303)
        self.assertEqual(headers["Location"], "/")
        self.assertEqual(headers["Referrer-Policy"], "same-origin")
        session_cookie = jar[self.login.COOKIE]
        self.assertTrue(session_cookie["secure"] and session_cookie["httponly"])
        self.assertEqual(session_cookie["samesite"], "Strict")
        token = session_cookie.value
        browser_cookie = f"{self.login.COOKIE}={token}; other=kept"
        status, headers, body, _ = self.request(jar=browser_cookie, extra={"Authorization": "Basic attacker"})
        self.assertEqual(status, 200)
        self.assertIn("Sign out", body)
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(Backend.last_headers["Authorization"], "Basic dXNlcjpwYXNz")
        self.assertEqual(Backend.last_headers["Cookie"], "other=kept")
        csrf = re.search('name="csrf" value="([^"]+)"', body)[1]
        self.assertEqual(self.request("/_auth/logout", "POST", {"csrf": "wrong"}, browser_cookie)[0], 403)
        self.assertEqual(self.request("/_auth/logout", "POST", {"csrf": csrf}, browser_cookie)[0], 303)
        self.assertEqual(self.request(jar=browser_cookie)[0], 303)
        self.assertNotIn(token, self.login.SESSIONS)

    def test_wrong_password_and_csrf_do_not_create_sessions(self):
        status, _, body, _ = self.sign_in("incorrect")
        self.assertEqual(status, 401)
        self.assertIn("Incorrect username or password", body)
        self.assertNotIn('value="incorrect"', body)
        csrf, jar = self.form()
        form = {"username": "user", "password": "pass", "csrf": csrf}
        self.assertEqual(self.request("/_auth/login", "POST", form)[0], 403)
        self.assertEqual(self.request("/_auth/login", "POST", form, jar, origin="https://attacker.example")[0], 403)
        self.assertFalse(self.login.SESSIONS)

    def test_expiry_restart_and_changed_upstream_password_revoke_access(self):
        for mode in ("expiry", "restart", "password"):
            Backend.reject = False
            _, _, _, jar = self.sign_in()
            token = jar[self.login.COOKIE].value
            if mode == "expiry":
                self.login.SESSIONS[token].expires = 0
            elif mode == "restart":
                self.login.SESSIONS.clear()
            else:
                Backend.reject = True
            self.assertEqual(self.request(jar=f"{self.login.COOKIE}={token}")[0], 303)

    def test_rate_limit_and_unavailable_backend(self):
        with patch.object(self.login, "verify_credentials", side_effect=ConnectionRefusedError):
            self.assertEqual(self.sign_in()[0], 502)
        self.login.ATTEMPTS.clear()
        for _ in range(10):
            self.assertEqual(self.sign_in("wrong")[0], 401)
        self.assertEqual(self.sign_in()[0], 429)


class StagingMongoLoginTests(MongoLoginTests):
    hostname = "mongo-express.db.staging"

    @classmethod
    def setUpClass(cls):
        from roommate_mongo_gateway import Login
        from roommate_mongo_gateway.server import make_handler
        cls.login = Login(cls.hostname, "Testing/Staging")
        cls.backend = ThreadingHTTPServer(("127.0.0.1", 0), Backend)
        cls.panel = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(cls.login, cls.backend.server_port))
        for http in (cls.backend, cls.panel):
            threading.Thread(target=http.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        for http in (cls.backend, cls.panel):
            http.shutdown()
            http.server_close()

    def test_local_sessions_and_origins_do_not_authorize_staging(self):
        token = "local-session"
        mongo_login.SESSIONS[token] = mongo_login.Session("Basic dXNlcjpwYXNz", "csrf", 999999999)
        try:
            self.assertEqual(self.request(jar=f"{self.login.COOKIE}={token}")[0], 303)
            csrf, jar = self.form()
            self.assertEqual(self.request("/_auth/login", "POST", {"username":"user", "password":"pass", "csrf":csrf},
                                          jar, origin="https://mongo-express.db.local")[0], 403)
            self.assertEqual(self.request(extra={"Host":"mongo-express.db.local"})[0], 403)
            self.assertEqual(self.request(extra={"X-Forwarded-Proto":"http"})[0], 403)
            self.assertIn("Testing/Staging", self.request("/_auth/login")[2])
        finally:
            mongo_login.SESSIONS.pop(token, None)


if __name__ == "__main__":
    unittest.main()

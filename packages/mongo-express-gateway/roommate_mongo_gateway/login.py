"""Browser form login backed by mongo-express's existing Basic authentication."""


import base64
from collections import deque
from dataclasses import dataclass
import hmac
from html import escape
from http.client import HTTPConnection, HTTPException
from http.cookies import SimpleCookie, CookieError
from pathlib import Path
import secrets
import threading
import time
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parent / "assets"
PREFIX = "/_auth/"
COOKIE = "__Host-rf-mongo-session"
LOGIN_COOKIE = "__Host-rf-mongo-login"
LIFETIME = 8 * 60 * 60


@dataclass
class Session:
    authorization: str
    csrf: str
    expires: float


def cookies(handler):
    jar = SimpleCookie()
    try:
        jar.load(handler.headers.get("Cookie", ""))
    except CookieError:
        return {}
    return {name: item.value for name, item in jar.items()}


def cookie(name, value, age):
    return f"{name}={value}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age={age}"


def respond(handler, status, body=b"", content_type="text/html; charset=utf-8", headers=()):
    handler.send_response(status)
    handler.send_header("Content-Type", content_type)
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("X-Content-Type-Options", "nosniff")
    handler.send_header("Content-Security-Policy", "default-src 'none'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'")
    # Form navigations need a same-origin Origin header for the CSRF check.
    handler.send_header("Referrer-Policy", "same-origin")
    for name, value in headers:
        handler.send_header(name, value)
    handler.end_headers()
    if handler.command != "HEAD":
        handler.wfile.write(body)
    handler.close_connection = True


def redirect(handler, location, headers=()):
    respond(handler, 303, headers=(("Location", location), *headers))


def read_form(handler, size):
    if size > 8192 or handler.headers.get_content_type() != "application/x-www-form-urlencoded":
        return None
    raw = handler.rfile.read(size)
    if len(raw) != size:
        return None
    try:
        values = parse_qs(raw.decode("utf-8"), keep_blank_values=True, max_num_fields=8)
    except (UnicodeError, ValueError):
        return None
    if any(len(items) != 1 for items in values.values()):
        return None
    return {key: items[0] for key, items in values.items()}


def upstream_cookie(handler):
    return "; ".join(f"{name}={value}" for name, value in cookies(handler).items()
                     if name not in (COOKIE, LOGIN_COOKIE))


class Login:
    """Independent origin, session store, and credentials for one deployment."""
    COOKIE = COOKIE
    LOGIN_COOKIE = LOGIN_COOKIE
    Session = Session

    def __init__(self, hostname, label):
        if not hostname or any(character not in "abcdefghijklmnopqrstuvwxyz0123456789.-" for character in hostname):
            raise ValueError("Use a configured DNS hostname without a scheme or port")
        self.hostname = hostname
        self.label = label
        self.origins = {"https://" + hostname, "https://" + hostname + ":443"}
        self.lock = threading.Lock()
        self.SESSIONS = {}
        self.ATTEMPTS = deque(maxlen=10)

    def login_page(self, handler, status=200, error="", username=""):
        csrf = secrets.token_urlsafe(32)
        page = (ROOT / "mongo-login.html").read_text(encoding="utf-8")
        for key, value in {"CSRF": csrf, "ERROR": error, "USERNAME": username, "ENVIRONMENT": self.label}.items():
            page = page.replace("{{" + key + "}}", escape(value, quote=True))
        respond(handler, status, page.encode(), headers=(("Set-Cookie", cookie(LOGIN_COOKIE, csrf, 900)),))

    def verify_credentials(self, host, port, authorization):
        connection = HTTPConnection(host, port, timeout=5)
        try:
            connection.request("GET", "/", headers={"Authorization": authorization,
                "Host": self.hostname, "X-Forwarded-Proto": "https", "Connection": "close"})
            response = connection.getresponse()
            return response.status
        finally:
            connection.close()

    def invalidate(self, handler):
        with self.lock:
            self.SESSIONS.pop(cookies(handler).get(COOKIE), None)
        redirect(handler, PREFIX + "login", (("Set-Cookie", cookie(COOKIE, "", 0)),))

    def authorize(self, handler, host, port, size):
        """Return a session or finish the response; never expose Basic challenges."""
        path = urlsplit(handler.path).path
        jar = cookies(handler)
        now = time.monotonic()
        with self.lock:
            for token in [token for token, session in self.SESSIONS.items() if session.expires <= now]:
                del self.SESSIONS[token]
            session = self.SESSIONS.get(jar.get(COOKIE))
        if handler.command not in ("GET", "HEAD") and handler.headers.get("Origin") not in self.origins:
            respond(handler, 403, b"Invalid request origin.")
            return None
        if path == PREFIX + "style.css" and handler.command in ("GET", "HEAD"):
            respond(handler, 200, (ROOT / "mongo-login.css").read_bytes(), "text/css; charset=utf-8")
            return None
        if path == PREFIX + "logout":
            form = read_form(handler, size) if handler.command == "POST" else None
            if not session or not form or not hmac.compare_digest(form.get("csrf", ""), session.csrf):
                respond(handler, 403, b"Invalid sign-out request.")
            else:
                self.invalidate(handler)
            return None
        if path == PREFIX + "login":
            if handler.command in ("GET", "HEAD"):
                if session:
                    redirect(handler, "/")
                else:
                    self.login_page(handler)
                return None
            form = read_form(handler, size) if handler.command == "POST" else None
            if not form or not jar.get(LOGIN_COOKIE) or not hmac.compare_digest(form.get("csrf", ""), jar[LOGIN_COOKIE]):
                respond(handler, 403, b"Your sign-in form expired. Reload the sign-in page.")
                return None
            with self.lock:
                while self.ATTEMPTS and self.ATTEMPTS[0] < now - 60:
                    self.ATTEMPTS.popleft()
                limited = len(self.ATTEMPTS) >= 10
                if not limited:
                    self.ATTEMPTS.append(now)
            if limited:
                self.login_page(handler, 429, "Too many attempts. Wait a minute and try again.")
                return None
            username, password = form.get("username", ""), form.get("password", "")
            if not username or not password or ":" in username or len(username) > 256 or len(password) > 4096:
                self.login_page(handler, 401, "Incorrect username or password.", username[:256])
                return None
            authorization = "Basic " + base64.b64encode((username + ":" + password).encode()).decode()
            try:
                status = self.verify_credentials(host, port, authorization)
            except (OSError, HTTPException):
                status = 502
            if status != 200:
                invalid = status in (401, 403)
                self.login_page(handler, 401 if invalid else 502,
                           "Incorrect username or password." if invalid else "mongo-express is unavailable. Try again later.", username)
                return None
            token = secrets.token_urlsafe(32)
            with self.lock:
                self.SESSIONS.pop(jar.get(COOKIE), None)
                if len(self.SESSIONS) >= 128:
                    del self.SESSIONS[next(iter(self.SESSIONS))]
                self.SESSIONS[token] = Session(authorization, secrets.token_urlsafe(32), now + LIFETIME)
            redirect(handler, "/", (("Set-Cookie", cookie(COOKIE, token, LIFETIME)),
                                    ("Set-Cookie", cookie(LOGIN_COOKIE, "", 0))))
            return None
        if path.startswith(PREFIX):
            respond(handler, 404, b"Not found.")
            return None
        if not session:
            if handler.command in ("GET", "HEAD"):
                redirect(handler, PREFIX + "login")
            else:
                respond(handler, 401, b"Sign in to mongo-express first.")
            return None
        return session

    def with_logout(self, body, session):
        """Add a same-origin sign-out form without scripts or changing app routes."""
        import re
        toolbar = (f'<link rel="stylesheet" href="{PREFIX}style.css">'
                   f'<div class="rf-mongo-session"><span>mongo-express <small>{escape(self.label)}</small></span>'
                   f'<form method="post" action="{PREFIX}logout">'
                   f'<input type="hidden" name="csrf" value="{escape(session.csrf)}">'
                   '<button type="submit">Sign out</button></form></div>').encode()
        return re.sub(rb"(<body\b[^>]*>)", lambda match: match[0] + toolbar, body, count=1, flags=re.I)


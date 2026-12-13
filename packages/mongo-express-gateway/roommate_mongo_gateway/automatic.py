"""Passwordless browser access within the local or VPN network boundary."""
import base64
from html import escape
import os
import re
from urllib.parse import urlsplit
from .login import Login, Session, ROOT, PREFIX, respond, redirect, cookie, COOKIE, LOGIN_COOKIE


class AutomaticAccess(Login):
    def __init__(self, hostname, label, username=None, password=None):
        super().__init__(hostname, label)
        username = username if username is not None else os.environ.get("MONGO_GATEWAY_USERNAME", "")
        password = password if password is not None else os.environ.get("MONGO_GATEWAY_PASSWORD", "")
        self.authorization = None
        if username and password and ":" not in username:
            self.authorization = "Basic " + base64.b64encode((username + ":" + password).encode()).decode()

    def authorize(self, handler, host, port, size):
        if handler.command not in ("GET", "HEAD") and handler.headers.get("Origin") not in self.origins:
            respond(handler, 403, b"Invalid request origin.")
            return None
        path = urlsplit(handler.path).path
        if path == PREFIX + "style.css" and handler.command in ("GET", "HEAD"):
            respond(handler, 200, (ROOT / "mongo-login.css").read_bytes(), "text/css; charset=utf-8")
            return None
        if path.startswith(PREFIX):
            redirect(handler, "/", (("Set-Cookie", cookie(COOKIE, "", 0)),
                                    ("Set-Cookie", cookie(LOGIN_COOKIE, "", 0))))
            return None
        if not self.authorization:
            respond(handler, 503, b"Mongo Express gateway configuration is unavailable.")
            return None
        return Session(self.authorization, "", float("inf"))

    def invalidate(self, handler):
        respond(handler, 502, b"Mongo Express backend access is unavailable.")

    def with_logout(self, body, session):
        # Keep the environment beside the native brand, including in the collapsed header.
        brand = rb'(<a\b[^>]*\bclass=["\x27][^"\x27]*\bnavbar-brand\b[^"\x27]*["\x27][^>]*>.*?)(</a>)'
        label = f'<span class="rf-mongo-environment">{escape(self.label)}</span>'.encode()
        updated, count = re.subn(brand, lambda match: match[1] + label + match[2], body, count=1, flags=re.I | re.S)
        if not count:
            return body
        stylesheet = f'<link rel="stylesheet" href="{PREFIX}style.css">'.encode()
        return re.sub(rb'<body\b[^>]*>', lambda match: stylesheet + match[0], updated, count=1, flags=re.I)

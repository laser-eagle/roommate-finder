"""Automatic Adminer sign-in without exposing database credentials to browsers."""
from html.parser import HTMLParser
from html import escape
from http.client import HTTPConnection, HTTPException
from http.cookies import SimpleCookie
import os
import re
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit

from .automatic import AutomaticAccess
from .login import Login, Session, cookies, respond, redirect, ROOT, PREFIX


class HiddenFields(HTMLParser):
    def __init__(self):
        super().__init__()
        self.values = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "input" and attrs.get("type") == "hidden" and attrs.get("name"):
            self.values[attrs["name"]] = attrs.get("value", "")


class AdminerAccess(AutomaticAccess):
    def __init__(self, hostname, label, username=None, password=None, database=None):
        Login.__init__(self, hostname, label)
        self.username = username if username is not None else os.environ.get("ADMINER_GATEWAY_USERNAME", "")
        self.password = password if password is not None else os.environ.get("ADMINER_GATEWAY_PASSWORD", "")
        self.database = database if database is not None else os.environ.get("ADMINER_GATEWAY_DATABASE", "roommate_finder")
        self.database_server = "postgresql"

    def authorize(self, handler, host, port, size):
        if handler.command not in ("GET", "HEAD") and handler.headers.get("Origin") not in self.origins:
            respond(handler, 403, b"Invalid request origin.")
            return None
        if urlsplit(handler.path).path == PREFIX + "style.css" and handler.command in ("GET", "HEAD"):
            respond(handler, 200, (ROOT / "mongo-login.css").read_bytes(), "text/css; charset=utf-8")
            return None
        if not self.username or not self.password:
            respond(handler, 503, b"Adminer gateway configuration is unavailable.")
            return None
        return Session("", "", float("inf"))

    def intercept(self, handler, response, body, host, port):
        if body is None or not re.search(rb'name=["\x27]auth\[password\]["\x27]', body):
            return False
        if handler.command not in ("GET", "HEAD"):
            # Never replay a database mutation when its old session expired.
            respond(handler, 409, b"Your database session expired. Refresh the page and retry the operation.")
            return True
        fields = HiddenFields()
        fields.feed(body.decode("utf-8", errors="replace"))
        form = {**fields.values, "auth[driver]": "pgsql", "auth[server]": self.database_server,
                "auth[username]": self.username, "auth[password]": self.password, "auth[db]": self.database}
        jar = SimpleCookie()
        for name, value in cookies(handler).items():
            jar[name] = value
        cookie_headers = [value for name, value in response.getheaders() if name.lower() == "set-cookie"]
        for value in cookie_headers:
            jar.load(value)
        connection = HTTPConnection(host, port, timeout=8)
        try:
            connection.request("POST", "/", body=urlencode(form), headers={
                "Host": self.hostname, "X-Forwarded-Proto": "https", "Origin": "https://" + self.hostname,
                "Content-Type": "application/x-www-form-urlencoded", "Connection": "close",
                "Cookie": "; ".join(f"{name}={value.value}" for name, value in jar.items()),
            })
            authenticated = connection.getresponse()
            location = authenticated.getheader("Location", "")
            target = urlsplit(location)
            if authenticated.status not in (302, 303) or not location or target.scheme or target.netloc:
                respond(handler, 502, b"Adminer database access is unavailable.")
                return True
            cookie_headers += [value for name, value in authenticated.getheaders() if name.lower() == "set-cookie"]
            parameters = parse_qs(urlsplit(handler.path).query)
            if parameters.get("username") == [self.username] and parameters.get("pgsql") == [self.database_server]:
                location = handler.path
            else:
                location = urljoin("/", location)
            headers = []
            for value in cookie_headers:
                if "secure" not in {part.strip().lower() for part in value.split(";")[1:]}:
                    value += "; Secure"
                headers.append(("Set-Cookie", value))
            redirect(handler, location, headers)
        except (OSError, HTTPException, ValueError):
            respond(handler, 502, b"Adminer database access is unavailable.")
        finally:
            connection.close()
        return True

    def with_logout(self, body, session):
        body = re.sub(rb'<input\b(?=[^>]*\bname=["\x27]logout["\x27])[^>]*>', b"", body, flags=re.I)
        label = f'<span class="rf-adminer-environment">{escape(self.label)}</span>'.encode()
        # Keep the environment with native sidebar branding, outside database content.
        # Inherit Adminer's colors so the label also fits its dark theme.
        for heading in re.finditer(rb'(<h1\b[^>]*>.*?)(</h1>)', body, flags=re.I | re.S):
            if re.search(rb'\bid=["\x27]h1["\x27]', heading[1], flags=re.I):
                body = body[:heading.start(2)] + label + body[heading.start(2):]
                stylesheet = f'<link rel="stylesheet" href="{PREFIX}style.css">'.encode()
                # Adminer omits the optional head tags; its body tag marks the end.
                return re.sub(rb'<body\b[^>]*>', lambda match: stylesheet + match[0], body, count=1, flags=re.I)
        return body

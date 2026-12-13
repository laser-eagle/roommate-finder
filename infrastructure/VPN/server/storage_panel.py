"""Same-origin storage panel gateway shared by the local and VPN admin servers."""
import http.client
from http import HTTPStatus
from http.cookies import SimpleCookie, CookieError
import json
import os
import re
from urllib.parse import parse_qs, urlencode, urlsplit


PREFIX = "/api/storage/"
PROFILE = r"(?:[a-f0-9-]{36}|STORAGE_|NEXT_|BACKUP_)"
GET = re.compile(r"(?:agent|node-compose|node-image|status|profiles|jobs|points|files(?:/[a-z0-9][a-z0-9_-]{0,119})?)\Z")
POST = re.compile(r"(?:jobs|profiles|invitations|unlock|local-join-key|devices/[a-f0-9-]{36}/retire|profiles/" + PROFILE + r"/(?:test|backup))\Z")


def reply(status, value, extra=()):
    body = json.dumps(value).encode()
    return status, [("Content-Type", "application/json"), ("Content-Length", str(len(body))), *extra], [body]


def handle(method, path, query, headers, reader, actor, allowed_origins, default_host):
    route = path[len(PREFIX):]
    if not ((method == "GET" and GET.fullmatch(route)) or (method == "POST" and POST.fullmatch(route))):
        return reply(404, {"error": "Unknown storage operation"})
    if (headers.get("Sec-Fetch-Site") not in (None, "none", "same-origin")
            or (headers.get("Origin") and headers["Origin"] not in allowed_origins)):
        return reply(403, {"error": "Open the storage panel to continue"})
    body = None
    connection = None
    try:
        if method == "POST":
            if (headers.get("Origin") not in allowed_origins or headers.get("X-Requested-With") != "RoommateAdmin"
                    or headers.get("Content-Type", "").split(";")[0] != "application/json"):
                return reply(403, {"error": "Storage actions require the admin panel"})
            length = int(headers.get("Content-Length") or 0)
            if not 2 <= length <= 16384:
                return reply(400, {"error": "Invalid request size"})
            body = reader.read(length)
            if not isinstance(json.loads(body), dict):
                return reply(400, {"error": "Expected a JSON object"})
        params = parse_qs(query, max_num_fields=2)
        if query and (route != "files" or set(params) - {"after", "q"} or
                      any(len(v) != 1 or len(v[0]) > 120 for v in params.values())):
            return reply(400, {"error": "Invalid storage query"})
        if route in ("unlock", "local-join-key") and actor != "local":
            return reply(403, {"error": "Open the local developer panel for this operation"})
        endpoint = urlsplit(os.environ.get("STORAGE_PANEL_URL") or "http://" + default_host + ":3024")
        token = os.environ.get("STORAGE_ADMIN_TOKEN", "")
        if len(token) < 32 or endpoint.scheme not in ("http", "https") or not endpoint.hostname:
            return reply(503, {"error": "Configure the storage coordinator connection for this panel"})
        cookies = SimpleCookie()
        cookies.load(headers.get("Cookie", ""))
        session = cookies.get("storage_file_session")
        connection_type = http.client.HTTPSConnection if endpoint.scheme == "https" else http.client.HTTPConnection
        connection = connection_type(endpoint.hostname, endpoint.port, timeout=40)
        upstream = {"Authorization": "Bearer " + token, "X-Storage-Device": actor, "Content-Type": "application/json"}
        if route in ("unlock", "local-join-key", "files") or route.startswith("files/"):
            upstream["X-Storage-Panel"] = os.environ.get("STORAGE_PANEL_TOKEN", "")
        if actor == "local" and session:
            upstream["X-Storage-Session"] = session.value
        target = "/admin/" + route + ("?" + urlencode(params, doseq=True) if params else "")
        connection.request(method, target, body, upstream)
        response = connection.getresponse()
        if route == "unlock" and 200 <= response.status < 300:
            value = json.loads(response.read(1024))["session"]
            if not re.fullmatch(r"[A-Za-z0-9_-]{43}", value):
                raise ValueError()
            connection.close()
            cookie = f"storage_file_session={value}; HttpOnly; Secure; SameSite=Strict; Path=/api/storage/; Max-Age=900"
            return reply(200, {"unlocked": True}, [("Set-Cookie", cookie)])
        if (route in ("agent", "node-compose", "node-image") or route.startswith("files/")) and response.status == 200:
            disposition = response.getheader("Content-Disposition") or "attachment"
            out = [("Content-Type", "application/octet-stream"), ("Content-Disposition", disposition)]
        else:
            out = [("Content-Type", "application/json")]
        length = response.getheader("Content-Length")
        if length and length.isdecimal():
            out.append(("Content-Length", length))
        def chunks():
            try:
                while chunk := response.read(65536):
                    yield chunk
            finally:
                connection.close()
        return response.status, out, chunks()
    except (ValueError, KeyError, CookieError, UnicodeError):
        if connection:
            connection.close()
        return reply(400, {"error": "Invalid storage request"})
    except (OSError, http.client.HTTPException):
        if connection:
            connection.close()
        return reply(503, {"error": "Storage coordinator is unreachable"})


def serve_wsgi(environ, start, actor, origins):
    headers = {k[5:].replace("_", "-").title(): v for k, v in environ.items() if k.startswith("HTTP_")}
    headers.update({"Content-Length": environ.get("CONTENT_LENGTH"), "Content-Type": environ.get("CONTENT_TYPE") or ""})
    status, out, body = handle(environ["REQUEST_METHOD"], environ["PATH_INFO"], environ.get("QUERY_STRING", ""),
                               headers, environ.get("wsgi.input"), actor, origins, "127.0.0.1")
    start(f"{status} {HTTPStatus(status).phrase}", out + [("Cache-Control", "private, no-store"),
          ("X-Content-Type-Options", "nosniff")])
    return body

"""Bounded fixed-upstream proxy shared by local and staging database panels."""
from http.client import HTTPConnection, HTTPException
from urllib.parse import urlsplit
from .login import upstream_cookie

HOP_HEADERS = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
               "te", "trailer", "transfer-encoding", "upgrade"}
MAX_BODY = 64 * 1024 * 1024


def forward(handler, upstream_host, port, hostname, login=None):
    """Forward only to the configured upstream after the optional form login."""
    if handler.headers.get("Host", "").removesuffix(":443") != hostname:
        handler.send_error(403)
        return True
    origins = {"https://" + hostname, "https://" + hostname + ":443"}
    navigation = (handler.command in ("GET", "HEAD")
                  and handler.headers.get("Sec-Fetch-Mode") == "navigate"
                  and handler.headers.get("Sec-Fetch-Dest") == "document")
    if (handler.headers.get("Origin") not in (None, *origins)
            or (handler.headers.get("Sec-Fetch-Site") == "cross-site" and not navigation)):
        handler.send_error(403)
        return True
    target = urlsplit(handler.path)
    if target.scheme or target.netloc or not handler.path.startswith("/"):
        handler.send_error(400)
        return True
    lengths = handler.headers.get_all("Content-Length", [])
    if handler.headers.get("Transfer-Encoding") or len(lengths) > 1:
        handler.send_error(400, "Use one Content-Length header")
        return True
    try:
        size = int(lengths[0]) if lengths else 0
    except ValueError:
        size = -1
    if size < 0 or size > MAX_BODY:
        handler.send_error(413)
        return True
    session = None
    if login is not None:
        session = login.authorize(handler, upstream_host, port, size)
        if session is None:
            return True
    connection_headers = {value.strip().lower() for value in handler.headers.get("Connection", "").split(",")}
    excluded = HOP_HEADERS | connection_headers | {"host", "content-length", "forwarded"}
    headers = {name: value for name, value in handler.headers.items()
               if name.lower() not in excluded and not name.lower().startswith("x-forwarded-")}
    headers.update({"Host": hostname, "X-Forwarded-Proto": "https",
                    "X-Forwarded-Host": hostname, "X-Forwarded-Port": "443",
                    "Content-Length": str(size), "Connection": "close"})
    if session:
        for name in list(headers):
            if name.lower() in ("authorization", "cookie", "accept-encoding"):
                del headers[name]
        headers.update({"Authorization": session.authorization,
                        "Cookie": upstream_cookie(handler), "Accept-Encoding": "identity"})
    upstream = HTTPConnection(upstream_host, port, timeout=60)
    started = False
    try:
        body = handler.rfile.read(size) if size else None
        if body is not None and len(body) != size:
            handler.send_error(400, "Incomplete request body")
            return True
        upstream.request(handler.command, handler.path, body=body, headers=headers)
        response = upstream.getresponse()
        if session and response.status == 401:
            login.invalidate(handler)
            return True
        html_body = None
        if (session and handler.command != "HEAD" and response.status in (200, 403)
                and response.getheader("Content-Type", "").lower().startswith("text/html")
                and response.getheader("Content-Encoding", "identity") == "identity"):
            html_body = response.read(MAX_BODY + 1)
            if len(html_body) > MAX_BODY:
                handler.send_error(502, "Database page exceeds the size limit")
                return True
            if hasattr(login, "intercept") and login.intercept(handler, response, html_body, upstream_host, port):
                return True
            if response.status == 200:
                html_body = login.with_logout(html_body, session)
        handler.send_response(response.status)
        started = True
        excluded = HOP_HEADERS | {"server", "date"}
        if session:
            excluded |= {"www-authenticate", "cache-control", "expires", "etag", "referrer-policy"}
        if html_body is not None:
            excluded |= {"content-length", "etag", "last-modified"}
        excluded |= {value.strip().lower() for value in response.getheader("Connection", "").split(",")}
        for name, value in response.getheaders():
            if name.lower() in excluded:
                continue
            if name.lower() == "location" and value.startswith("http://" + hostname + "/"):
                value = "https://" + value[len("http://"):]
            if name.lower() == "set-cookie" and "secure" not in {part.strip().lower() for part in value.split(";")[1:]}:
                value += "; Secure"
            handler.send_header(name, value)
        if session:
            handler.send_header("Cache-Control", "no-store")
            handler.send_header("Referrer-Policy", "same-origin")
        if html_body is not None:
            handler.send_header("Content-Length", str(len(html_body)))
        handler.send_header("Connection", "close")
        handler.end_headers()
        if html_body is not None:
            handler.wfile.write(html_body)
        elif handler.command != "HEAD":
            while chunk := response.read(64 * 1024):
                handler.wfile.write(chunk)
    except (OSError, HTTPException):
        if not started:
            handler.send_error(502, "The database tool is unavailable. Try again later.")
    finally:
        upstream.close()
        handler.close_connection = True
    return True

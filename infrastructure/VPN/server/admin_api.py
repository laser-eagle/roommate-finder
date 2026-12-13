"""VPN-only admin API authorized by device administration permission."""
import json
import socket
import admin_auth
import request_traces
import registration_traces
import web_access
import storage_panel

ALLOWED_ORIGINS = admin_auth.ALLOWED_ORIGINS

def application(environ, start_response):
    if environ.get("PATH_INFO") == "/internal/web-access":
        return admin_auth.respond(start_response, web_access.check(environ), {})
    if environ.get("PATH_INFO") == "/api/trace-import/registration" and environ.get("REQUEST_METHOD") == "POST":
        return admin_auth.respond(start_response, *registration_traces.accept(environ))
    if environ.get("PATH_INFO", "").startswith("/api/auth/"):
        return admin_auth.application(environ, start_response)
    access = admin_auth.access_status(environ)
    if access != 200:
        message = "Administration access is required on this VPN device." if access == 403 else "Administration unavailable"
        return admin_auth.respond(start_response, access, {"error": message})
    path = environ.get("PATH_INFO", "")
    if path.startswith(storage_panel.PREFIX):
        try:
            actor = web_access.storage_actor(environ)
        except (OSError, ValueError):
            return admin_auth.respond(start_response, 503, {"error": "VPN device identity unavailable"})
        return storage_panel.serve_wsgi(environ, start_response, actor, ALLOWED_ORIGINS)
    if environ.get("REQUEST_METHOD") == "GET" and (path == "/api/traces" or path.startswith("/api/traces/")):
        status, body = request_traces.snapshot(None if path == "/api/traces" else path[len("/api/traces/"):])
        return admin_auth.respond(start_response, status, body)
    status, body = 404, {"error": "Not found"}
    try:
        if environ.get("REQUEST_METHOD") == "GET" and environ.get("PATH_INFO") == "/api/vpn/state":
            request = {"op": "snapshot"}
        elif environ.get("REQUEST_METHOD") == "GET" and environ.get("PATH_INFO") == "/api/vpn/security":
            request = {"op": "fail2ban-activity"}
        elif environ.get("REQUEST_METHOD") == "GET" and environ.get("PATH_INFO") == "/api/vpn/security/requests":
            request = {"op": "security-web-requests"}
        elif environ.get("REQUEST_METHOD") == "POST" and environ.get("PATH_INFO") == "/api/vpn/action":
            if environ.get("CONTENT_TYPE", "").split(";", 1)[0] != "application/json" or environ.get("HTTP_X_REQUESTED_WITH") != "RoommateAdmin":
                raise ValueError("Invalid content type or request header")
            if environ.get("HTTP_ORIGIN") not in ALLOWED_ORIGINS:
                raise ValueError("Invalid origin")
            length = int(environ.get("CONTENT_LENGTH") or "0")
            if not 0 < length <= 2048:
                raise ValueError("Invalid body length")
            request = json.loads(environ["wsgi.input"].read(length))
        else:
            request = None
        if request is not None:
            with socket.socket(socket.AF_UNIX) as client:
                client.settimeout(40)
                client.connect("/run/roommate-vpn/admin.sock")
                client.sendall(json.dumps(request).encode() + b"\n")
                with client.makefile("rb") as reader:
                    response = json.loads(reader.readline(2_000_000))
            status, body = response["status"], response["body"]
            if request == {"op": "fail2ban-activity"} and status == 200 and body.get("unavailable"):
                status, body = 503, {"error": "The Fail2ban log is unavailable."}
            if (status == 200 and isinstance(request, dict) and request.get("op") == "fail2ban-source"
                    and body.get("unavailable")):
                status, body = 503, {"error": "Source activity is unavailable."}
            if request == {"op": "security-web-requests"} and status == 200 and body.get("unavailable"):
                status, body = 503, {"error": "The web request log is unavailable."}
            if status == 200 and isinstance(request, dict) and request.get("op") == "security-request-uri":
                if body.get("unavailable"):
                    status, body = 503, {"error": "The request URI is unavailable."}
                elif body.get("missing"):
                    status, body = 404, {"error": "This request is no longer in the recent log."}
    except (ValueError, TypeError, KeyError):
        status, body = 400, {"error": "Invalid request"}
    except OSError:
        status, body = 503, {"error": "Administration unavailable"}
    payload = json.dumps(body).encode()
    messages = {200: "OK", 400: "Bad Request", 403: "Forbidden", 404: "Not Found", 503: "Service Unavailable"}
    start_response(f"{status} {messages[status]}", [("Content-Type", "application/json"),
        ("Content-Length", str(len(payload))), ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff")])
    return [payload]

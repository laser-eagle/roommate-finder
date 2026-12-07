"""Authorize the staging administration API through VPN device permissions."""
import json
import web_access

ALLOWED_ORIGINS = {
    "https://10.77.0.1", "https://admin.roommatefinder.staging",
}


def access_status(environ):
    # Always require administration permission, regardless of client headers.
    return web_access.check_service(environ, 9090)


def respond(start_response, status, body, headers=()):
    payload = json.dumps(body).encode()
    labels = {200: "OK", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden",
              404: "Not Found", 503: "Service Unavailable"}
    start_response(f"{status} {labels[status]}", [("Content-Type", "application/json"),
        ("Content-Length", str(len(payload))), ("Cache-Control", "no-store"),
        ("X-Content-Type-Options", "nosniff"), *headers])
    return [payload]


def application(environ, start_response):
    if environ.get("PATH_INFO") != "/api/auth/session" or environ.get("REQUEST_METHOD") != "GET":
        return respond(start_response, 404, {"error": "Not found"})
    status = access_status(environ)
    return respond(start_response, status, {"authenticated": status == 200})

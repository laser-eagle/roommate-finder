"""Unprivileged WSGI frontend. Nginx terminates TLS and limits requests."""
import json
import socket


def application(environ, start_response):
    status, body = 404, {"error": "Not found"}
    if environ.get("PATH_INFO") == "/health" and environ.get("REQUEST_METHOD") == "GET":
        status, body = 200, {"status": "ok"}
    elif environ.get("PATH_INFO") in ("/v1/enroll", "/v1/request-token") and environ.get("REQUEST_METHOD") == "POST":
        try:
            length = int(environ.get("CONTENT_LENGTH") or "0")
            if not 0 < length <= 2048:
                raise ValueError()
            data = json.loads(environ["wsgi.input"].read(length))
            if environ["PATH_INFO"] == "/v1/request-token":
                if not isinstance(data, dict) or set(data) != {"email"}:
                    raise ValueError()
                request = {"op": "request-token", "email": data["email"]}
            else:
                auth = environ.get("HTTP_AUTHORIZATION", "")
                if not auth.startswith("Bearer ") or set(data) != {"public_key"}:
                    raise ValueError()
                request = {"public_key": data["public_key"], "token": auth[7:]}
            with socket.socket(socket.AF_UNIX) as client:
                client.settimeout(40)
                client.connect("/run/roommate-vpn/enroll.sock")
                client.sendall(json.dumps(request).encode() + b"\n")
                with client.makefile("rb") as reader:
                    response = json.loads(reader.readline(4096))
            status, body = response["status"], response["body"]
        except (ValueError, TypeError, KeyError):
            status, body = 400, {"error": "Invalid enrollment request"}
        except (OSError, RuntimeError):
            status, body = 503, {"error": "Enrollment unavailable"}
    payload = json.dumps(body).encode()
    messages = {200: "OK", 400: "Bad Request", 403: "Forbidden", 404: "Not Found", 503: "Service Unavailable"}
    start_response(f"{status} {messages[status]}", [
        ("Content-Type", "application/json"), ("Content-Length", str(len(payload))),
        ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff")])
    return [payload]

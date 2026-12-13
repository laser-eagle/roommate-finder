"""Serve local Neo4j Browser and its TLS WebSocket connection on one hostname."""
import base64
import hashlib
import os
import socket
from threading import Thread

from roommate_mongo_gateway import forward as proxy

HOSTNAME = "neo4j-browser.db.local"
BROWSER_PATH = ("/browser/?connectURL=bolt%2Bs%3A%2F%2Fneo4j-browser.db.local%3A443"
                "&db=neo4j&preselectAuthMethod=NO_AUTH")
GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def websocket(handler, upstream_host):
    """Tunnel framed Bolt bytes after a bounded, fixed-upstream handshake."""
    key = handler.headers.get("Sec-WebSocket-Key", "")
    try:
        valid_key = len(base64.b64decode(key, validate=True)) == 16
    except ValueError:
        valid_key = False
    if (handler.command != "GET" or handler.path != "/" or not valid_key
            or handler.headers.get("Sec-WebSocket-Version") != "13"
            or "upgrade" not in {part.strip().lower() for part in handler.headers.get("Connection", "").split(",")}
            or handler.headers.get("Origin") not in ("https://" + HOSTNAME, "https://" + HOSTNAME + ":443")
            or handler.headers.get("Sec-Fetch-Site") == "cross-site"
            or handler.headers.get("Content-Length", "0") != "0"
            or handler.headers.get("Transfer-Encoding")):
        handler.send_error(403, "Invalid Neo4j WebSocket request")
        return True
    upstream = None
    worker = None
    started = False
    try:
        upstream = socket.create_connection((upstream_host, int(os.environ.get("DEVELOPER_NEO4J_BOLT_PORT", "7687"))), timeout=5)
        request = (f"GET / HTTP/1.1\r\nHost: {HOSTNAME}\r\nUpgrade: websocket\r\n"
                   f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n")
        upstream.sendall(request.encode("ascii"))
        headers = bytearray()
        while not headers.endswith(b"\r\n\r\n"):
            chunk = upstream.recv(1)
            if not chunk or len(headers) >= 16384:
                raise OSError("Invalid WebSocket response")
            headers.extend(chunk)
        lines = headers.decode("latin1").split("\r\n")
        response = {name.lower(): value.strip() for line in lines[1:] if ":" in line
                    for name, value in [line.split(":", 1)]}
        accept = base64.b64encode(hashlib.sha1((key + GUID).encode("ascii")).digest()).decode("ascii")
        if (lines[0].split(" ")[1] != "101" or response.get("sec-websocket-accept") != accept
                or response.get("upgrade", "").lower() != "websocket"):
            raise OSError("Neo4j rejected the WebSocket handshake")
        handler.send_response(101)
        handler.send_header("Upgrade", "websocket")
        handler.send_header("Connection", "Upgrade")
        handler.send_header("Sec-WebSocket-Accept", accept)
        handler.end_headers()
        handler.wfile.flush()
        started = True
        # Independent readers also handle TLS records buffered inside the client socket.
        handler.connection.settimeout(300)
        upstream.settimeout(300)

        def upload():
            try:
                while chunk := handler.rfile.read1(65536):
                    upstream.sendall(chunk)
            except OSError:
                pass
            finally:
                try:
                    upstream.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass

        worker = Thread(target=upload, daemon=True)
        worker.start()
        while chunk := upstream.recv(65536):
            handler.connection.sendall(chunk)
    except (OSError, ValueError, IndexError):
        if not started:
            handler.send_error(502, "Neo4j is unavailable")
    finally:
        if upstream:
            upstream.close()
        if worker:
            try:
                handler.connection.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            worker.join(timeout=1)
        handler.close_connection = True
    return True


def forward(handler, upstream_host):
    if handler.headers.get("Host", "").removesuffix(":443") != HOSTNAME:
        return False
    if not os.environ.get("DEVELOPER_PANEL_TLS_DIR"):
        handler.send_error(403, "Neo4j Browser requires HTTPS")
        return True
    if handler.headers.get("Upgrade", "").lower() == "websocket":
        return websocket(handler, upstream_host)
    if handler.command in ("GET", "HEAD") and handler.path == "/":
        handler.send_response(302)
        handler.send_header("Location", BROWSER_PATH)
        handler.send_header("Content-Length", "0")
        handler.end_headers()
        return True
    return proxy(handler, upstream_host, int(os.environ.get("DEVELOPER_NEO4J_HTTP_PORT", "7474")), HOSTNAME)

"""Verify Browser forwarding, origin isolation, and bidirectional Bolt transport."""
import base64
import hashlib
from http.server import BaseHTTPRequestHandler
import os
import socket
import unittest
from unittest.mock import patch

from test_adminer_proxy import AdminerProxyTests, Upstream
from neo4j_proxy import BROWSER_PATH, GUID, HOSTNAME


def websocket_nonce():
    return base64.b64encode(os.urandom(16)).decode("ascii")


class BoltUpstream(BaseHTTPRequestHandler):
    def do_GET(self):
        key = self.headers["Sec-WebSocket-Key"]
        accept = base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()
        self.send_response(101)
        self.send_header("Upgrade", "websocket")
        self.send_header("Connection", "Upgrade")
        self.send_header("Sec-WebSocket-Accept", accept)
        self.end_headers()
        self.wfile.write(b"server-first")
        self.wfile.flush()
        payload = self.rfile.read(6)
        self.wfile.write(payload)
        self.wfile.flush()

    def log_message(self, *args):
        pass


class Neo4jProxyTests(unittest.TestCase):
    setUp = AdminerProxyTests.setUp
    start = AdminerProxyTests.start
    request = AdminerProxyTests.request

    def test_browser_redirect_assets_and_origin_isolation(self):
        headers = {"Host": HOSTNAME}
        status, response, _ = self.request(headers=headers)
        self.assertEqual(status, 302)
        self.assertIn(("Location", BROWSER_PATH), response)
        status, response, _ = self.request(headers=headers, redirect=True)
        self.assertEqual(status, 308)
        self.assertIn(("Location", "https://" + HOSTNAME + "/"), response)
        with patch.dict(os.environ, DEVELOPER_NEO4J_HTTP_PORT=str(self.upstream.server_port)):
            self.assertEqual(self.request(path=BROWSER_PATH, headers=headers)[0], 200)
            self.assertEqual(Upstream.requests[-1][1], BROWSER_PATH)
            self.assertEqual(Upstream.requests[-1][2]["X-Forwarded-Proto"], "https")
            for origin in ("https://attacker.example", "http://" + HOSTNAME, "https://adminer.db.local"):
                self.assertEqual(self.request(path="/browser/", headers={**headers, "Origin": origin})[0], 403)
        with patch.dict(os.environ, DEVELOPER_PANEL_TLS_DIR=""):
            self.assertEqual(self.request(headers=headers)[0], 403)

    def test_websocket_rejects_foreign_origins_and_invalid_paths(self):
        headers = {"Host": HOSTNAME, "Upgrade": "websocket", "Connection": "Upgrade",
                   "Sec-WebSocket-Key": websocket_nonce(), "Sec-WebSocket-Version": "13"}
        for origin in (None, "https://attacker.example", "http://" + HOSTNAME):
            request = {**headers, **({"Origin": origin} if origin else {})}
            self.assertEqual(self.request(headers=request)[0], 403)
        headers["Origin"] = "https://" + HOSTNAME
        self.assertEqual(self.request(path="/arbitrary", headers=headers)[0], 403)
        self.assertEqual(self.request(headers={**headers, "Sec-WebSocket-Key": "invalid"})[0], 403)

    def test_websocket_preserves_both_directions_and_initial_server_bytes(self):
        bolt = self.start(BoltUpstream)
        with patch.dict(os.environ, DEVELOPER_NEO4J_BOLT_PORT=str(bolt.server_port)):
            with socket.create_connection(("127.0.0.1", self.panel.server_port), timeout=3) as client:
                client.sendall((f"GET / HTTP/1.1\r\nHost: {HOSTNAME}\r\nOrigin: https://{HOSTNAME}\r\n"
                    "Upgrade: websocket\r\nConnection: keep-alive,Upgrade\r\n"
                    f"Sec-WebSocket-Key: {websocket_nonce()}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
                with client.makefile("rb") as stream:
                    self.assertIn(b"101", stream.readline())
                    while stream.readline() != b"\r\n":
                        pass
                    self.assertEqual(stream.read(12), b"server-first")
                    client.sendall(b"\x82\x04bolt")
                    self.assertEqual(stream.read(6), b"\x82\x04bolt")


if __name__ == "__main__":
    unittest.main()

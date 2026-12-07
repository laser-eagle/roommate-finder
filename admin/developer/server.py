"""Read-only developer panel, published on loopback and isolated from staging APIs."""
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import socket
import sys
from threading import Thread
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "infrastructure/VPN/server"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import request_traces
import storage_panel
import graph_map
from local_proxy import forward as forward_tool

PORT = int(os.environ.get("DEVELOPER_PANEL_PORT", "9091"))
BIND = os.environ.get("DEVELOPER_PANEL_BIND", "127.0.0.1")
PROBE_HOST = os.environ.get("DEVELOPER_PANEL_PROBE_HOST", "127.0.0.1")
ASSETS = {
    "/admin/storage": ("admin/panel/storage.html", "text/html"),
    "/storage.js": ("admin/panel/storage.js", "text/javascript"),
    "/storage.css": ("admin/panel/storage.css", "text/css"),
    "/": ("admin/developer/index.html", "text/html"),
    "/admin/traces": ("admin/developer/index.html", "text/html"),
    "/admin/graph": ("admin/developer/graph.html", "text/html"),
    "/graph.js": ("admin/developer/graph.js", "text/javascript"),
    "/graph-layout.js": ("admin/developer/graph-layout.js", "text/javascript"),
    "/graph.css": ("admin/developer/graph.css", "text/css"),
    "/developer.js": ("admin/developer/developer.js", "text/javascript"),
    "/admin.css": ("admin/panel/admin.css", "text/css"),
    "/traces.js": ("admin/panel/traces.js", "text/javascript"),
}
SERVICES = (
    ("Web app", 4174, True), ("Gateway", 3100, False), ("GeoIP", 3123, False),
    ("Authentication", 3101, False), ("Accounts", 3104, False), ("Profiles", 3118, False),
    ("Graph", 3021, False), ("Mailpit inbox", 38025, True),
    ("PostgreSQL", 55431, False), ("Adminer", 8080, True),
    ("MongoDB", 27017, False), ("mongo-express", 8081, True),
    ("Neo4j Browser", 7474, True), ("Neo4j Bolt", 7687, False),
)


def probe(service):
    name, port, browser = service
    try:
        with socket.create_connection((PROBE_HOST, port), timeout=0.4):
            reachable = True
    except OSError:
        reachable = False
    return {"name": name, "port": port, "reachable": reachable,
            "url": "/admin/graph" if name == "Graph" else
                   "https://roommatefinder.local/" if name == "Web app" else
                   "https://adminer.db.local/" if name == "Adminer" else
                   "https://mongo-express.db.local/" if name == "mongo-express" else
                   "https://neo4j-browser.db.local/" if name == "Neo4j Browser" else
                   (f"http://127.0.0.1:{port}/" if browser else None)}


def local_traces(trace_id):
    logs = Path(os.environ.get("PM2_HOME", Path.home() / ".pm2")) / "logs"
    imports = ROOT / ".temp/registration-traces/developer/dashboard"
    return request_traces.snapshot(trace_id, log_directory=logs, developer_store=imports)


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(5)

    def respond(self, status, body, content_type="application/json"):
        payload = json.dumps(body).encode() if content_type == "application/json" else body
        self.send_response(status)
        self.send_header("Content-Type", content_type + "; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if forward_tool(self, PROBE_HOST):
            return
        port = self.server.server_port
        secure = bool(os.environ.get("DEVELOPER_PANEL_TLS_DIR"))
        scheme, public_port = ("https", 443) if secure else ("http", 80)
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}",
                 "admin.roommatefinder.local", f"admin.roommatefinder.local:{public_port}"}
        url = urlsplit(self.path)
        path = url.path
        page_navigation = (path in ("/", "/admin/traces", "/admin/graph", "/admin/storage")
                           and self.headers.get("Sec-Fetch-Mode") == "navigate"
                           and self.headers.get("Sec-Fetch-Dest") == "document")
        # Reject DNS rebinding and requests initiated from a different web origin.
        if (self.headers.get("Host") not in hosts
                or (self.headers.get("Sec-Fetch-Site") == "cross-site" and not page_navigation)
                or self.headers.get("Origin") not in (None, *(scheme + "://" + host for host in hosts))):
            self.respond(403, {"error": f"Open the developer panel at {scheme}://admin.roommatefinder.local/."})
            return
        if path.startswith(storage_panel.PREFIX):
            self.storage(url, scheme, hosts)
        elif path in ASSETS:
            file, content_type = ASSETS[path]
            self.respond(200, (ROOT / file).read_bytes(), content_type)
        elif path == "/api/local/graph":
            self.respond(*graph_map.snapshot(PROBE_HOST, url.query))
        elif path == "/api/local/services":
            with ThreadPoolExecutor(max_workers=12) as pool:
                services = list(pool.map(probe, SERVICES))
            self.respond(200, {"services": services})
        elif path == "/api/traces" or path.startswith("/api/traces/"):
            identity = None if path == "/api/traces" else path[len("/api/traces/"):]
            self.respond(*local_traces(identity))
        else:
            self.respond(404, {"error": "Not found"})

    def do_POST(self):
        if urlsplit(self.path).path.startswith(storage_panel.PREFIX):
            self.do_GET()
            return
        if forward_tool(self, PROBE_HOST):
            return
        self.respond(405, {"error": "The developer panel is read-only."})

    def storage(self, url, scheme, hosts):
        status, headers, body = storage_panel.handle(self.command, url.path, url.query, self.headers,
            self.rfile, "local", {scheme + "://" + host for host in hosts}, PROBE_HOST)
        self.send_response(status)
        for key, value in headers:
            self.send_header(key, value)
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        try:
            for chunk in body:
                self.wfile.write(chunk)
        finally:
            if hasattr(body, "close"):
                body.close()

    def do_HEAD(self):
        if not forward_tool(self, PROBE_HOST):
            self.send_error(405)

    # Database tools use these methods for their own authenticated operations.
    do_PUT = do_PATCH = do_DELETE = do_OPTIONS = do_HEAD

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    with ThreadingHTTPServer((BIND, PORT), Handler) as server:
        directory = os.environ.get("DEVELOPER_PANEL_TLS_DIR")
        redirect = None
        if directory:
            from tls import context, Redirect
            redirect = ThreadingHTTPServer((BIND, int(os.environ.get("DEVELOPER_PANEL_HTTP_PORT", "9080"))), Redirect)
        # Native Linux binds both ports before dropping to the log-reading identity.
        if "DEVELOPER_PANEL_RUN_UID" in os.environ:
            os.setgroups([])
            os.setgid(int(os.environ["DEVELOPER_PANEL_RUN_GID"]))
            os.setuid(int(os.environ["DEVELOPER_PANEL_RUN_UID"]))
        if directory:
            server.socket = context(directory).wrap_socket(server.socket, server_side=True)
        if redirect:
            Thread(target=redirect.serve_forever, daemon=True).start()
        print("Developer panel: " + ("https" if directory else "http") + "://admin.roommatefinder.local/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            if redirect:
                redirect.shutdown()
                redirect.server_close()

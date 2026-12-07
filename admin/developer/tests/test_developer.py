"""Local HTTP boundaries and trace isolation, using a disposable loopback server."""
from http.client import HTTPConnection
import importlib.util
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

PANEL = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("developer_panel", PANEL / "server.py")
panel = importlib.util.module_from_spec(spec)
spec.loader.exec_module(panel)
import registration_traces


class DeveloperPanelTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = panel.ThreadingHTTPServer(("127.0.0.1", 0), panel.Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def request(self, path, method="GET", headers=None):
        connection = HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        try:
            connection.request(method, path, headers=headers or {})
            response = connection.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            connection.close()

    def test_pages_and_shared_assets(self):
        for route in ("/", "/admin/traces", "/admin/graph", "/developer.js", "/traces.js", "/admin.css",
                      "/graph.js", "/graph-layout.js", "/graph.css"):
            status, headers, body = self.request(route)
            self.assertEqual(status, 200)
            self.assertEqual(headers["Cache-Control"], "no-store")
            self.assertIn("frame-ancestors 'none'", headers["Content-Security-Policy"])
            self.assertTrue(body)
        page = self.request("/")[2].decode()
        self.assertIn('data-environment="Developer"', page)
        self.assertIn('class="brand-divider">Developer</span>', page)
        self.assertNotIn('class="environment-nav"', page)

    def test_no_staging_or_filesystem_routes(self):
        for route in ("/api/vpn/state", "/api/auth/session", "/admin/vpn", "/admin/security",
                      "/../panel/index.html", "/server.py", "/.secrets/registration-database.env"):
            self.assertEqual(self.request(route)[0], 404)
        self.assertEqual(self.request("/api/vpn/action", "POST")[0], 405)
        self.assertEqual(self.request("/api/trace-import/registration", "POST")[0], 405)

    def test_secure_mode_accepts_only_https_origins(self):
        with patch.dict(os.environ, {"DEVELOPER_PANEL_TLS_DIR": "/test-tls"}):
            for host in ("admin.roommatefinder.local", "admin.roommatefinder.local:443"):
                self.assertEqual(self.request("/", headers={"Host": host, "Origin": "https://" + host})[0], 200)
            with patch.object(panel, "local_traces") as read:
                self.assertEqual(self.request("/api/traces", headers={"Host": "admin.roommatefinder.local",
                    "Origin": "http://admin.roommatefinder.local"})[0], 403)
                read.assert_not_called()

    def test_cross_origin_and_rebinding_requests_fail_before_reading(self):
        with patch.object(panel, "local_traces") as read:
            for headers in ({"Host": "attacker.example"}, {"Origin": "https://attacker.example"},
                            {"Origin": "null"}, {"Sec-Fetch-Site": "cross-site"}):
                self.assertEqual(self.request("/api/traces", headers=headers)[0], 403)
            read.assert_not_called()

    def test_external_link_allows_navigation_but_not_cross_site_api_reads(self):
        navigation = {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document"}
        self.assertEqual(self.request("/", headers=navigation)[0], 200)
        self.assertEqual(self.request("/admin/traces", headers=navigation)[0], 200)
        self.assertEqual(self.request("/admin/graph", headers=navigation)[0], 200)
        self.assertEqual(self.request("/api/traces", headers=navigation)[0], 403)
        self.assertEqual(self.request("/api/local/graph", headers=navigation)[0], 403)

    def test_graph_endpoint_accepts_only_bounded_node_limits(self):
        for query in ("accounts=101", "accounts=-1", "accounts=1.5", "profiles=", "profiles=0&profiles=1", "query=MATCH"):
            self.assertEqual(self.request("/api/local/graph?" + query)[0], 400)
        with patch.object(panel.graph_map, "snapshot", return_value=(200, {"nodes": [], "edges": []})) as read:
            status, _, body = self.request("/api/local/graph?accounts=1&profiles=0")
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(body), {"nodes": [], "edges": []})
            read.assert_called_once_with(panel.PROBE_HOST, "accounts=1&profiles=0")

    def test_local_hostname_and_origin_are_allowed_without_accepting_spoofed_hosts(self):
        for host in ("admin.roommatefinder.local", "admin.roommatefinder.local:80"):
            self.assertEqual(self.request("/", headers={"Host": host, "Origin": "http://" + host})[0], 200)
        for host in ("admin.roommatefinder.local.attacker.example", "admin.roommatefinder.local:8080",
                     "admin.roommatefinder.staging"):
            self.assertEqual(self.request("/", headers={"Host": host})[0], 403)
        self.assertEqual(self.request("/", headers={"Host": "admin.roommatefinder.local",
                         "Origin": "http://admin.roommatefinder.local.attacker.example"})[0], 403)

    def test_services_only_expose_loopback_endpoints(self):
        with patch.object(panel.socket, "create_connection", side_effect=OSError):
            services = list(map(panel.probe, panel.SERVICES))
        self.assertTrue(all(not service["reachable"] for service in services))
        with patch.object(panel, "probe", side_effect=lambda service: services[0]):
            status, _, body = self.request("/api/local/services")
        self.assertEqual(status, 200)
        self.assertEqual(len(json.loads(body)["services"]), len(panel.SERVICES))
        for service in services:
            if service["name"] == "Graph":
                self.assertEqual(service["url"], "/admin/graph")
            elif service["name"] == "Web app":
                self.assertEqual(service["url"], "https://roommatefinder.local/")
            elif service["name"] == "Adminer":
                self.assertEqual(service["url"], "https://adminer.db.local/")
            elif service["name"] == "mongo-express":
                self.assertEqual(service["url"], "https://mongo-express.db.local/")
            elif service["url"]:
                if service["name"] == "Neo4j Browser":
                    self.assertEqual(service["url"], "https://neo4j-browser.db.local/")
                    continue
                self.assertTrue(service["url"].startswith("http://127.0.0.1:"))

    def test_container_probes_host_but_browser_links_remain_local(self):
        with patch.object(panel, "PROBE_HOST", "host.docker.internal"), \
                patch.object(panel.socket, "create_connection") as connect:
            service = panel.probe(("Web app", 4174, True))
        connect.assert_called_once_with(("host.docker.internal", 4174), timeout=0.4)
        self.assertTrue(service["reachable"])
        self.assertEqual(service["url"], "https://roommatefinder.local/")

    def test_local_traces_combine_pm2_and_developer_imports_only(self):
        with tempfile.TemporaryDirectory() as directory:
            local = Path(directory) / "logs"
            local.mkdir()
            staging = Path(directory) / "staging"
            staging.mkdir()
            identity = "a" * 32
            event = {"service": "gateway", "event": "http.request.completed", "traceId": identity,
                     "timestamp": "2026-11-22T10:00:00.000Z", "route": "/registration", "method": "POST",
                     "status": 200, "durationMs": 12, "password": "must-not-appear"}
            (local / "gateway-out.log").write_text(json.dumps(event) + "\n")
            (staging / "gateway-out.log").write_text(json.dumps({**event, "traceId": "b" * 32}) + "\n")
            dashboard = Path(directory) / ".temp/registration-traces/developer/dashboard"
            dashboard.mkdir(parents=True)
            for store, trace in ((dashboard, "c" * 32), (staging, "b" * 32)):
                db = sqlite3.connect(store / "registration.sqlite")
                try:
                    db.execute("CREATE TABLE traces (id TEXT, events BLOB)")
                    db.execute("INSERT INTO traces VALUES (?,?)", (trace, json.dumps([{**event, "traceId": trace}])))
                    db.commit()
                finally:
                    db.close()
            with patch.dict(os.environ, PM2_HOME=directory, ROOMMATE_TRACE_LOG_DIR=str(staging)), \
                    patch.object(panel, "ROOT", Path(directory)), patch.object(registration_traces, "STORE", staging):
                status, _, body = self.request("/api/traces")
                self.assertEqual(status, 200)
                sources = {entry["traceId"]: entry["source"] for entry in json.loads(body)["requests"]}
                self.assertEqual(sources, {identity: "Service logs", "c" * 32: "Registration E2E"})
                status, _, body = self.request("/api/traces/" + identity)
                self.assertEqual(status, 200)
                self.assertEqual(len(json.loads(body)["events"]), 1)
                self.assertNotIn(b"must-not-appear", body)
                status, _, body = self.request("/api/traces/" + "c" * 32)
                self.assertEqual(status, 200)
                self.assertEqual(json.loads(body)["events"][0]["route"], "/registration")
                self.assertNotIn(b"must-not-appear", body)
                self.assertEqual(self.request("/api/traces/" + "b" * 32)[0], 404)
                self.assertEqual(self.request("/api/traces/invalid")[0], 400)

    def test_fresh_checkout_has_an_empty_trace_list(self):
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, PM2_HOME=directory), \
                patch.object(panel, "ROOT", Path(directory)):
            status, _, body = self.request("/api/traces")
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(body), {"requests": [], "partial": False})
            self.assertEqual(self.request("/api/traces/" + "c" * 32)[0], 404)


if __name__ == "__main__":
    unittest.main()

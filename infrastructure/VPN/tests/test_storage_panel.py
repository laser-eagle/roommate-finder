import io
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sqlite3
import sys
from threading import Thread
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import web_access
import admin_api


class Coordinator(BaseHTTPRequestHandler):
    def do_GET(self):
        payload = json.dumps({"actor": self.headers.get("X-Storage-Device"), "path": self.path,
                              "session": self.headers.get("X-Storage-Session")}).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, *args):
        pass


class StoragePanelTests(unittest.TestCase):
    def call(self, path, method="GET", **updates):
        env = {"REQUEST_METHOD": method, "PATH_INFO": "/api/storage/" + path, "REMOTE_ADDR": "127.0.0.1",
               "HTTP_X_REAL_IP": "10.77.0.2", "wsgi.input": io.BytesIO(b"{}"), **updates}
        result = []
        data = b"".join(admin_api.application(env, lambda status, headers: result.append(status)))
        return int(result[0].split()[0]), json.loads(data)

    def test_vpn_grant_uses_live_device_id(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.execute("CREATE TABLE devices(id INTEGER, address TEXT, ports TEXT, revoked INTEGER)")
        db.execute("INSERT INTO devices VALUES (12,'10.77.0.2','[9090]',0)")
        self.assertEqual(web_access.storage_device(db, "10.77.0.2"), 12)
        db.execute("UPDATE devices SET revoked=1")
        self.assertIsNone(web_access.storage_device(db, "10.77.0.2"))

    def test_existing_admin_check_runs_first(self):
        with patch.object(admin_api.admin_auth, "access_status", return_value=403), \
                patch.object(admin_api.web_access, "storage_actor") as actor:
            self.assertEqual(self.call("files")[0], 403)
            actor.assert_not_called()

    def test_staging_routes_and_actor(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), Coordinator)
        Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        with patch.dict(os.environ, {"STORAGE_PANEL_URL": f"http://127.0.0.1:{server.server_port}",
                                     "STORAGE_ADMIN_TOKEN": "a" * 40}), \
                patch.object(admin_api.admin_auth, "access_status", return_value=200), \
                patch.object(admin_api.web_access, "storage_actor", return_value="vpn:12"):
            status, body = self.call("files", QUERY_STRING="q=lease", HTTP_COOKIE="storage_file_session=local",
                                     HTTP_X_STORAGE_DEVICE="local")
            self.assertEqual(status, 200)
            self.assertEqual(body, {"actor": "vpn:12", "path": "/admin/files?q=lease", "session": None})
            self.assertEqual(self.call("unlock", "POST", CONTENT_TYPE="application/json", CONTENT_LENGTH="2",
                                      HTTP_ORIGIN="https://admin.roommatefinder.staging",
                                      HTTP_X_REQUESTED_WITH="RoommateAdmin")[0], 403)
            self.assertEqual(self.call("jobs", "POST")[0], 403)
            self.assertEqual(self.call("local-join-key", "POST", CONTENT_TYPE="application/json", CONTENT_LENGTH="2",
                                      HTTP_ORIGIN="https://admin.roommatefinder.staging",
                                      HTTP_X_REQUESTED_WITH="RoommateAdmin")[0], 403)
            self.assertEqual(self.call("objects")[0], 404)

    def test_unreachable_storage_returns_service_status(self):
        with patch.dict(os.environ, {"STORAGE_PANEL_URL": "http://127.0.0.1:1", "STORAGE_ADMIN_TOKEN": "a" * 40}), \
                patch.object(admin_api.admin_auth, "access_status", return_value=200), \
                patch.object(admin_api.web_access, "storage_actor", return_value="vpn:12"):
            self.assertEqual(self.call("status")[0], 503)

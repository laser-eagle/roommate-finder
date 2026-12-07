import json
import io
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import admin_api
import request_traces
import registration_traces


class RequestTracesTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        isolated = patch.object(registration_traces, "STORE", self.directory / "e2e")
        isolated.start()
        self.addCleanup(isolated.stop)
        config = patch.dict(os.environ, ROOMMATE_TRACE_LOG_DIR=str(self.directory))
        config.start()
        self.addCleanup(config.stop)

    def write(self, service, event, tick, identity=1, **fields):
        record = dict(event=event, service=service, traceId=f"{identity:032x}",
                      timestamp=f"2026-10-21T08:12:52.{tick:03}Z", **fields)
        with (self.directory / f"registration-{service}-out.log").open("a", encoding="utf8") as stream:
            stream.write(json.dumps(record) + "\n")

    def test_timeline_and_summary_use_only_event_fields(self):
        self.write("gateway", "http.request.completed", 33, route="/registration", method="POST", status=400, durationMs=23)
        self.write("accounts", "policy.evaluated", 20, action="createPassword", resource="Registration",
                   rule="rule 1", outcome="allow", actor="private", authorization="secret")
        self.write("gateway", "service.call.signed", 10, audience="accounts")
        (self.directory / "other-out.log").write_bytes(b'bad json\n{}\n{"traceId":false}\n')
        status, data = request_traces.snapshot()
        self.assertEqual(status, 200)
        summary, = data["requests"]
        self.assertEqual((summary["status"], summary["services"]), (400, ["accounts", "gateway"]))
        status, data = request_traces.snapshot(summary["traceId"])
        self.assertEqual(status, 200)
        events = data["events"]
        self.assertEqual([e["event"] for e in events], ["service.call.signed", "policy.evaluated", "http.request.completed"])
        self.assertEqual(events[1]["rule"], "rule 1")
        self.assertNotIn("secret", json.dumps(data))
        self.assertNotIn("private", json.dumps(data))

    def test_lookup_beyond_list_limit_and_source_errors(self):
        self.assertEqual(request_traces.snapshot()[0], 503)
        for i in range(70):
            self.write("profiles", "service.call.verified", i, i, caller="accounts")
        self.assertEqual(len(request_traces.snapshot()[1]["requests"]), 60)
        self.assertEqual(request_traces.snapshot("0" * 32)[0], 200)
        self.assertEqual(request_traces.snapshot("f" * 32)[0], 404)
        self.assertEqual(request_traces.snapshot("../invalid")[0], 400)

    def test_anonymous_list_and_detail_rejected_before_read(self):
        with patch.object(request_traces, "snapshot") as read:
            for path in ("/api/traces", "/api/traces/" + "0" * 32):
                status = []
                admin_api.application({"REQUEST_METHOD": "GET", "PATH_INFO": path},
                                      lambda code, headers: status.append(code))
                self.assertEqual(status, ["403 Forbidden"])
            read.assert_not_called()

    def test_private_import_is_idempotent_and_visible_without_pm2(self):
        registration_traces.STORE.mkdir()
        token = self.directory / "token"
        token.write_text("test-publisher")
        entry = dict(service="gateway", event="service.call.signed", timestamp="2026-10-21T08:12:52.000Z",
                     traceId="a"*32, audience="accounts")
        def post(data, auth="Bearer test-publisher"):
            body = json.dumps([data]).encode()
            with patch.object(registration_traces, "TOKEN_FILE", token):
                return registration_traces.accept(dict(CONTENT_LENGTH=str(len(body)), CONTENT_TYPE="application/json",
                    HTTP_AUTHORIZATION=auth, **{"wsgi.input": io.BytesIO(body)}))[0]
        self.assertEqual(post(entry, ""), 403)
        self.assertEqual(post({**entry, "password": "unwanted"}), 400)
        self.assertEqual(post(entry), 200)
        self.assertEqual(post(entry), 200)
        self.assertEqual(post({**entry, "audience": "profiles"}), 400)
        summary, = request_traces.snapshot()[1]["requests"]
        self.assertEqual(summary["source"], "Registration E2E")
        self.assertEqual(request_traces.snapshot(entry["traceId"])[1]["events"], [entry])

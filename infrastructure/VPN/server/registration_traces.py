"""Private write-only import of registration E2E application traces."""
import hmac
import json
from contextlib import closing
from pathlib import Path
import sqlite3


TOKEN_FILE = Path("/etc/roommate-admin/registration-trace-token")
STORE = Path("/var/lib/roommate-e2e-traces")
MAX_BYTES = 96 * 1024
KEEP = 256
SERVICES = {"gateway", "accounts", "auth", "authentication", "profiles", "authorization"}


def records(trace_id=None, *, directory=None):
    from request_traces import parse_event
    database = (STORE if directory is None else directory) / "registration.sqlite"
    if not database.exists():
        return
    with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as db:
        query = "SELECT id, events FROM traces"
        rows = db.execute(query) if trace_id is None else db.execute(query + " WHERE id=?", (trace_id,))
        for identity, data in rows:
            events = json.loads(data)
            if directory is not None:
                # Local captures reach disk before field validation. Apply the same projection as PM2 logs.
                events = [clean for event in events if isinstance(event, dict) and event.get("service") in SERVICES
                          and (clean := parse_event(json.dumps(event).encode(), event["service"]))
                          and clean["traceId"] == identity]
            if events:
                yield identity, events


def accept(environ):
    from request_traces import event_fields, parse_event
    try:
        token = TOKEN_FILE.read_bytes().strip()
    except OSError:
        return 503, {"error": "Trace import is unavailable."}
    supplied = environ.get("HTTP_AUTHORIZATION", "").encode()
    if not token or not hmac.compare_digest(supplied, b"Bearer " + token):
        return 403, {"error": "Invalid trace publisher credential."}
    try:
        length = int(environ.get("CONTENT_LENGTH") or 0)
        if not 0 < length <= MAX_BYTES or environ.get("CONTENT_TYPE") != "application/json":
            raise ValueError()
        events = json.loads(environ["wsgi.input"].read(length))
        if not isinstance(events, list) or not 0 < len(events) <= 500:
            raise ValueError()
        clean = []
        for item in events:
            service, event = item["service"], item["event"]
            if service not in SERVICES or set(item) != {"service", "event", "traceId", "timestamp", *event_fields(item)}:
                raise ValueError()
            entry = parse_event(json.dumps(item).encode(), service)
            if entry is None or entry != item or (clean and entry["traceId"] != clean[0]["traceId"]):
                raise ValueError()
            clean.append(entry)
    except (KeyError, TypeError, ValueError, RecursionError):
        return 400, {"error": "Invalid registration trace."}
    identity = clean[0]["traceId"]
    payload = json.dumps(clean, separators=(",", ":")).encode()
    try:
        with closing(sqlite3.connect(STORE / "registration.sqlite")) as db, db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("CREATE TABLE IF NOT EXISTS traces (id TEXT UNIQUE NOT NULL, events BLOB NOT NULL)")
            db.execute("INSERT OR IGNORE INTO traces VALUES (?,?)", (identity, payload))
            if db.execute("SELECT events FROM traces WHERE id=?", (identity,)).fetchone()[0] != payload:
                return 400, {"error": "Trace ID already used."}
            db.execute("DELETE FROM traces WHERE rowid IN (SELECT rowid FROM traces ORDER BY rowid DESC LIMIT -1 OFFSET ?)", (KEEP,))
    except (OSError, sqlite3.Error):
        return 503, {"error": "Trace storage is unavailable."}
    return 200, {"traceId": identity}

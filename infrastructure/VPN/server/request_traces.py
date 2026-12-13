"""Read a bounded window of structured application events from service stdout logs."""
from collections import defaultdict
from datetime import datetime
import json
import os
from pathlib import Path
import re
import sqlite3

TRACE_ID = re.compile(r"[0-9a-f]{32}")
LOG_NAME = re.compile(r"(?:registration-)?([a-z][a-z0-9_-]*)-out(?:-\d+)?\.log")
IDENTIFIER = re.compile(r"[a-zA-Z][A-Za-z0-9_.-]{0,100}")
FIELDS = {
    "service.call.signed": ("audience",),
    "service.call.verified": ("caller", "origin"),
    "policy.evaluated": ("caller", "origin", "role", "resource", "action", "outcome", "rule"),
    "http.request.completed": ("method", "route", "status", "outcome", "durationMs"),
}
TAIL_BYTES = 256 * 1024
MAX_FILES = 32


def event_fields(event):
    fields = FIELDS[event["event"]]
    if event["event"] == "policy.evaluated" and event["service"] == "authorization":
        return (*fields, "audience")
    return fields


def safe_field(key, value):
    if key in ("status", "durationMs"):
        return value if type(value) is int and value >= 0 else None
    if not isinstance(value, str):
        return None
    if key == "route":
        return value if re.fullmatch(r"/[A-Za-z0-9_:/.*{}-]{0,190}", value) else None
    if key == "rule":
        return value if len(value) <= 100 and value.isprintable() else None
    return value if IDENTIFIER.fullmatch(value) else None


def parse_event(line, service):
    if len(line) > 8192 or not line.startswith(b"{"):
        return None
    try:
        event = json.loads(line)
        if not isinstance(event, dict) or event.get("service") != service:
            return None
        fields = event_fields(event)
        if not TRACE_ID.fullmatch(event["traceId"]):
            return None
        timestamp = event["timestamp"]
        if not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z", timestamp):
            return None
        datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
        result = {key: event[key] for key in ("traceId", "service", "event", "timestamp")}
        result.update({key: safe_field(key, event.get(key)) for key in fields})
        return result
    except (ValueError, KeyError, TypeError, RecursionError):
        return None


def snapshot(trace_id=None, *, log_directory=None, developer_store=None):
    from registration_traces import STORE, records
    if trace_id is not None and not TRACE_ID.fullmatch(trace_id):
        return 400, {"error": "Enter a 32-character hexadecimal trace ID."}
    default = Path(os.environ.get("PM2_HOME", Path.home() / ".pm2")) / "logs"
    directory = Path(log_directory) if log_directory is not None else Path(os.environ.get("ROOMMATE_TRACE_LOG_DIR", default))
    files = []
    partial = False
    try:
        for path in directory.iterdir():
            match = LOG_NAME.fullmatch(path.name)
            if match and not path.is_symlink() and path.is_file():
                files.append((path.stat().st_mtime_ns, path, match[1]))
    except FileNotFoundError:
        partial = developer_store is None and not STORE.is_dir()
    except OSError:
        partial = True
    grouped = defaultdict(list)
    readable = 0
    for _, path, service in sorted(files, reverse=True)[:MAX_FILES]:
        try:
            with path.open("rb") as stream:
                offset = max(0, stream.seek(0, os.SEEK_END) - TAIL_BYTES)
                stream.seek(max(0, offset - 1))
                if offset:
                    stream.readline(TAIL_BYTES + 1)
                for line in stream.read(TAIL_BYTES).splitlines():
                    event = parse_event(line, service)
                    if event and (trace_id is None or event["traceId"] == trace_id):
                        grouped[event["traceId"]].append(event)
                readable += 1
        except OSError:
            partial = True
    imported = set()
    try:
        for identity, events in records(trace_id, directory=developer_store):
            if identity not in grouped:
                grouped[identity] = events
                imported.add(identity)
    except (OSError, ValueError, sqlite3.Error):
        partial = True
    if not readable and not imported:
        if developer_store is None and not STORE.is_dir():
            return 503, {"error": "No readable trace source was found."}
        if trace_id is None:
            return 200, {"requests": [], "partial": partial}
    partial = partial or len(files) > MAX_FILES
    if trace_id is not None:
        events = sorted(grouped.get(trace_id, []), key=lambda e: e["timestamp"])
        if not events:
            if partial:
                return 503, {"error": "Trace not found in the logs that could be searched. Some service logs are unavailable."}
            return 404, {"error": "This trace ID was not found in the recent log window."}
        return 200, {"traceId": trace_id, "events": events[:500], "source": "Registration E2E" if trace_id in imported else "Service logs",
                     "partial": (partial and trace_id not in imported) or len(events) > 500}
    requests = []
    for identity, events in grouped.items():
        end = next((e for e in events if e["event"] == "http.request.completed"), {})
        requests.append({
            "traceId": identity, "timestamp": max(e["timestamp"] for e in events),
            "source": "Registration E2E" if identity in imported else "Service logs",
            "services": sorted({e["service"] for e in events}), "eventCount": len(events),
            **{key: end.get(key) for key in ("method", "route", "status", "outcome", "durationMs")},
        })
    requests.sort(key=lambda r: r["timestamp"], reverse=True)
    return 200, {"requests": requests[:60], "partial": partial}

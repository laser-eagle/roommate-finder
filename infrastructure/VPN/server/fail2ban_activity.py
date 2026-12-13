"""Bounded, read-only view of the staging host's Fail2ban log."""
from datetime import datetime, timedelta
from ipaddress import ip_address
from pathlib import Path
import re
from ip_location import locations


LOG = Path("/var/log/fail2ban.log")
BYTE_LIMIT = 256 * 1024  # Per file, including the previous rotation.
ENTRY_LIMIT = 500
BURST_SIZE = 5
BURST_WINDOW = timedelta(minutes=10)
HEADER = re.compile(
    r"^(?P<time>\d{4}-\d\d-\d\d \d\d:\d\d:\d\d,\d{3}) "
    r"(?P<component>fail2ban[\w.]*)\s+\[\d+\]:\s+(?P<level>[A-Z]+)\s+(?P<message>.*)$"
)
JAIL = re.compile(r"^\[(?P<jail>[\w.-]+)\]\s+(?P<detail>.*)$")
ACTION = re.compile(r"^(?P<action>Restore Ban|Found|Ban|Unban)\s+(?P<address>\S+)")
KINDS = {"Found": "failure", "Ban": "ban", "Restore Ban": "restore", "Unban": "unban"}


def tail(path, limit=None):
    limit = BYTE_LIMIT if limit is None else limit
    with path.open("rb") as log:
        size = log.seek(0, 2)
        log.seek(max(0, size - limit))
        content = log.read(limit)
    if size > limit:
        content = content.partition(b"\n")[2]
    if not content.endswith(b"\n"):
        content = content.rpartition(b"\n")[0]
    return content.decode("utf-8", errors="replace").splitlines(), size > limit


def local_log_time(value):
    return datetime.fromisoformat(value).astimezone()


def parse(line):
    entry = dict(time=None, at=None, component=None, level=None, jail=None, source=None,
                 kind="service", message=line[:360], repeated=False)
    header = HEADER.fullmatch(line)
    if not header:
        return entry
    entry.update(header.groupdict())
    try:
        entry["at"] = local_log_time(entry["time"]).isoformat()
    except ValueError:
        pass
    entry["message"] = entry["message"][:360]
    jail = JAIL.fullmatch(header["message"])
    if not jail:
        return entry
    entry["jail"] = jail["jail"][:80]
    action = ACTION.match(jail["detail"])
    if action:
        try:
            address = ip_address(action["address"])
            if getattr(address, "scope_id", None):
                return entry
            entry["source"] = str(getattr(address, "ipv4_mapped", None) or address)
            entry["kind"] = KINDS[action["action"]]
        except ValueError:
            pass
    return entry


def mark_repeated_failures(entries):
    groups = {}
    for entry in entries:
        if entry["kind"] == "failure":
            try:
                at = datetime.fromisoformat(entry["time"])
            except ValueError:
                continue
            groups.setdefault((entry["jail"], entry["source"]), []).append((at, entry))
    for events in groups.values():
        events.sort(key=lambda event: event[0])
        for end in range(BURST_SIZE - 1, len(events)):
            start = end - BURST_SIZE + 1
            if events[end][0] - events[start][0] <= BURST_WINDOW:
                for _, entry in events[start:end + 1]:
                    entry["repeated"] = True


def snapshot(include_countries=True):
    current, current_limited = tail(LOG)
    try:
        previous, previous_limited = tail(LOG.with_name(LOG.name + ".1"))
    except FileNotFoundError:
        previous, previous_limited = [], False
    lines = previous + current
    entries = [parse(line) for line in lines[-ENTRY_LIMIT:] if line.strip()]
    mark_repeated_failures(entries)
    details = locations(entry["source"] for entry in entries) if include_countries else {}
    return {
        "events": list(reversed(entries)),
        "limited": current_limited or previous_limited or len(lines) > ENTRY_LIMIT,
        "countries": {source: info["country"] for source, info in details.items()},
        "locations": details,
    }

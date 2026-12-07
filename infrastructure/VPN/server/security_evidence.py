"""Correlate a source address with a small, read-only window of server activity."""
from datetime import datetime, timedelta
import gzip
from hashlib import sha256
from ipaddress import ip_address
import json
from pathlib import Path
import re
from urllib.parse import unquote, unquote_plus

from fail2ban_activity import tail
from ip_location import locations


WINDOW = timedelta(minutes=15)
BYTE_LIMIT = 2 * 1024 * 1024  # Per file.
RESULT_LIMIT = 60  # Per activity type.
CACHE_LIMIT = 16000  # Per activity type.
WEB_LIMIT = 500
URI_PREVIEW_LIMIT = 240
CACHE = Path("/var/lib/roommate-security/evidence.json")
SYSLOG = re.compile(r"^(?P<time>\S+) \S+ (?P<service>[\w/-]+)(?:\[\d+\])?: (?P<message>.*)$")
SSH = re.compile(
    r"^(?:(?P<outcome>Failed|Accepted) (?P<method>password|publickey|keyboard-interactive(?:/pam)?) "
    r"for (?:invalid user )?|(?P<invalid>Invalid user) )"
    r"(?P<user>\S{1,160}) from (?P<source>\S+) port (?P<port>[0-9]{1,5})(?:\s|$)"
)
SSH_PHASE = re.compile(
    r"^(?P<phase>Connection from|Connection closed by|Disconnected from|Received disconnect from|Unable to negotiate with) "
    r"(?:(?:(?:authenticating|invalid) )?user (?P<user>\S{1,160}) )?"
    r"(?P<source>\S+) port (?P<port>[0-9]{1,5})(?=[:\s]|$)"
)
SSH_PHASES = {"Connection from": "Connected", "Connection closed by": "Connection closed",
              "Disconnected from": "Disconnected", "Received disconnect from": "Disconnected",
              "Unable to negotiate with": "Negotiation failed"}
SSH_KEY = re.compile(r"\bssh\d+: (?P<key>[A-Za-z0-9@._-]{1,40})\s")
WEBMAIL = re.compile(
    r"^\[(?P<time>[^\]]+)\]: (?:<[^>]+> )?(?P<outcome>Failed|Successful) login for "
    r"(?P<user>\S{1,160})(?: \(ID: \d+\)) from (?P<source>[0-9a-fA-F:.]+) in session \w+"
)
DOVECOT = re.compile(r"^(?:imap|pop3|submission|sieve)-login: (?P<detail>.*)\brip=(?P<source>[^, ]+)")
POSTFIX = re.compile(r"^(?:warning: )?[^\s\[]*\[(?P<source>[^\]]+)\](?::\d+)?: "
                     r"SASL (?P<method>[A-Za-z0-9_-]+) authentication failed\b")
POSTFIX_ACCEPTED = re.compile(r"^[A-Za-z0-9]+: client=[^\s\[]*\[(?P<source>[^\]]+)\](?::\d+)?, "
                              r"sasl_method=(?P<method>[A-Za-z0-9_-]{1,30}), sasl_username=(?P<user>[^, ]{1,160})(?:,|$)")
HTTP = re.compile(r'^\s*(?P<source>\S+) \S+ \S+ \[(?P<time>[^\]]+)\] "(?P<request>[^"]*)" '
                  r'(?P<status>[1-5][0-9]{2}) (?P<bytes>[0-9]{1,18}|-)(?: "[^"]*" "(?P<client>[^"]*)")?')
HTTP_LINE = re.compile(r'^(?P<method>[A-Z]{1,24}) (?P<target>\S+)(?: (?P<protocol>HTTP/[0-9.]{1,8}))?$')
SENSITIVE_SEGMENTS = {"apikey", "authorization", "credential", "credentials", "key", "password", "reset",
                      "reset-password", "secret", "session", "token", "verify", "verify-email"}
SENSITIVE_QUERY_KEYS = {
    "accesstoken", "apikey", "authorization", "authtoken", "clientsecret", "code", "credential", "credentials",
    "csrftoken", "idtoken", "invitetoken", "oauthtoken", "pass", "password", "passwd", "pwd", "refreshtoken",
    "resettoken", "secret", "session", "sessionid", "sig", "signature", "token", "verificationtoken",
    "xamzcredential", "xamzsecuritytoken", "xamzsignature",
}
ABSOLUTE_TARGET = re.compile(r"^(https?://)([^/?#]*)", re.IGNORECASE)
REQUEST_ID = re.compile(r"[0-9a-f]{32}")


def address(value):
    parsed = ip_address(value)
    if getattr(parsed, "scope_id", None):
        raise ValueError("Scoped address")
    return getattr(parsed, "ipv4_mapped", None) or parsed


def matched_source(value, sources):
    try:
        source = str(address(value))
        return source if sources is None or source in sources else None
    except ValueError:
        return None


def identity(value):
    if value and re.fullmatch(r"[\w.!#%&'+=@^`{}~-]{1,160}", value):
        return value
    return None


def auth_event(at, source, service, outcome, user=None, method=None, port=None):
    return {"at": at, "service": service, "outcome": outcome, "username": identity(user),
            "method": method, "port": port, "source": source}


def syslog_auth(line, sources):
    record = SYSLOG.match(line)
    if not record:
        return None
    service, message = record["service"], record["message"]
    if service in {"sshd", "sshd-session", "sshd-auth"}:
        match = SSH.match(message)
        if match and (source := matched_source(match["source"], sources)):
            outcome = "Invalid user" if match["invalid"] else match["outcome"]
            event = auth_event(record["time"], source, "SSH", outcome, match["user"], match["method"], int(match["port"]))
            key = SSH_KEY.search(message, match.end()) if match["method"] == "publickey" else None
            if key:
                event["key_type"] = key["key"]
            return event
        phase = SSH_PHASE.match(message)
        if phase and (source := matched_source(phase["source"], sources)):
            return auth_event(record["time"], source, "SSH", SSH_PHASES[phase["phase"]], phase["user"], port=int(phase["port"]))
    elif service == "dovecot":
        match = DOVECOT.match(message)
        if match and (source := matched_source(match["source"], sources)):
            detail = match["detail"]
            outcome = "Accepted" if detail.startswith("Login:") else "Failed" if "auth failed" in detail else None
            if outcome:
                user = re.search(r"\buser=<([^>]{1,160})>", detail)
                method = re.search(r"\bmethod=([A-Za-z0-9_-]{1,30})", detail)
                return auth_event(record["time"], source, "Dovecot", outcome, user[1] if user else None, method[1] if method else None)
    elif service.endswith("/smtpd"):
        match = POSTFIX.match(message)
        if match and (source := matched_source(match["source"], sources)):
            return auth_event(record["time"], source, "Postfix SMTP", "Failed", method=match["method"][:30])
        match = POSTFIX_ACCEPTED.match(message)
        if match and (source := matched_source(match["source"], sources)):
            return auth_event(record["time"], source, "Postfix SMTP", "Accepted", match["user"], match["method"])
    return None


def webmail_auth(line, sources):
    match = WEBMAIL.match(line)
    if match and (source := matched_source(match["source"], sources)):
        at = datetime.strptime(match["time"], "%d-%b-%Y %H:%M:%S %z").isoformat()
        return auth_event(at, source, "Webmail", "Accepted" if match["outcome"] == "Successful" else "Failed",
                          match["user"], "Web login")
    return None


def mask_parameters(parameters):
    parts = re.split(r"([&;])", parameters)
    for index, part in enumerate(parts):
        key, equals, value = part.partition("=")
        normalized = re.sub(r"[^a-z0-9]", "", unquote_plus(key).casefold())
        if equals and value and normalized in SENSITIVE_QUERY_KEYS:
            parts[index] = key + equals + "[redacted]"
    return "".join(parts)


def safe_uri(target):
    prefix = ""
    absolute = ABSOLUTE_TARGET.match(target)
    if absolute:
        authority = absolute[2]
        if "@" in authority:
            authority = "[redacted]@" + authority.rsplit("@", 1)[1]
        prefix = absolute[1] + authority
        target = target[absolute.end():]
    target, hash_mark, fragment = target.partition("#")
    path, question, query = target.partition("?")
    parts = path.split("/")
    sensitive = False
    for index, part in enumerate(parts):
        if not part:
            continue
        marker = unquote(part).casefold() in SENSITIVE_SEGMENTS
        if sensitive and not marker:
            parts[index] = "[redacted]"
        sensitive = marker
    return prefix + "/".join(parts) + question + mask_parameters(query) + hash_mark + mask_parameters(fragment)


def http_request(line, sources, service):
    match = HTTP.match(line)
    if match and (source := matched_source(match["source"], sources)):
        request = HTTP_LINE.fullmatch(match["request"])
        client = match["client"]
        uri = safe_uri(request["target"]) if request else None
        request_id = None
        if uri is not None:
            key = (service, source, match["time"], request["method"], uri, match["status"])
            request_id = sha256(json.dumps(key).encode()).hexdigest()[:32]
        return {"at": datetime.strptime(match["time"], "%d/%b/%Y:%H:%M:%S %z").isoformat(),
                "service": service, "method": request["method"] if request else None,
                "uri": uri, "request_id": request_id, "uri_masked": bool(request and uri != request["target"]),
                "protocol": request["protocol"] if request else None,
                "bytes": int(match["bytes"]) if match["bytes"] != "-" else None,
                "client": "".join(character for character in client[:200] if character.isprintable()) if client and client != "-" else None,
                "status": int(match["status"]), "source": source}
    return None


AUTH_LOGS = {"/var/log/auth.log": syslog_auth, "/var/log/mail.log": syslog_auth,
             "/var/log/roommate-webmail/userlogins.log": webmail_auth}
WEB_LOGS = {"/var/log/nginx/access.log": "Web server", "/var/log/nginx/roommate-webmail-access.log": "Webmail"}


def log_lines(path):
    for candidate in (path, path.with_name(path.name + ".1"), path.with_name(path.name + ".1.gz")):
        try:
            if candidate.suffix == ".gz":
                with gzip.open(candidate, "rb") as log:
                    data = log.read(BYTE_LIMIT + 1)
                complete = data[:BYTE_LIMIT].rpartition(b"\n")[0]
                yield complete.decode("utf-8", errors="replace").splitlines(), len(data) > BYTE_LIMIT
            else:
                yield tail(candidate, BYTE_LIMIT)
            if candidate != path:
                break
        except FileNotFoundError:
            if candidate == path:
                yield [], True
        except OSError:
            yield [], True


def collect(logs, source_times):
    records = []
    limited = False
    for filename, parser in logs.items():
        for lines, truncated in log_lines(Path(filename)):
            limited |= truncated
            for line in lines:
                try:
                    event = parser(line, source_times)
                    if event is None:
                        continue
                    recorded = datetime.fromisoformat(event["at"])
                    if recorded.tzinfo is not None and (source_times is None or
                            any(abs(recorded - at) <= WINDOW for at in source_times[event["source"]])):
                        records.append((recorded, event))
                except (ValueError, OverflowError):
                    continue
    records.sort(key=lambda record: record[0], reverse=True)
    return [event for _, event in records[:CACHE_LIMIT]], limited or len(records) > CACHE_LIMIT


def capture(events):
    source_times = {}
    for entry in events:
        if entry["source"] and entry["at"]:
            source_times.setdefault(entry["source"], []).append(datetime.fromisoformat(entry["at"]))
    auth, auth_limited = collect(AUTH_LOGS, source_times)
    web_parsers = {filename: lambda line, sources, service=service: http_request(line, sources, service)
                   for filename, service in WEB_LOGS.items()}
    requests, requests_limited = collect(web_parsers, None)
    return {"auth": auth, "requests": requests, "limited": auth_limited or requests_limited,
            "web_limited": requests_limited, "captured_at": datetime.now().astimezone().isoformat()}


def current_cache():
    try:
        snapshot = json.loads(CACHE.read_bytes())
        age = datetime.now().astimezone() - datetime.fromisoformat(snapshot["captured_at"])
        return snapshot if age <= timedelta(minutes=5) else None
    except (OSError, ValueError, TypeError, KeyError):
        return None


def web_activity():
    snapshot = current_cache()
    if not snapshot or "web_limited" not in snapshot:
        return {"unavailable": True}
    entries = snapshot["requests"][:WEB_LIMIT]
    return {"requests": [request_summary(event) for event in entries],
            "locations": locations(event["source"] for event in entries),
            "limited": snapshot["web_limited"] or len(snapshot["requests"]) > WEB_LIMIT,
            "captured_at": snapshot["captured_at"]}


def request_summary(event):
    summary = dict(event)
    uri = summary.pop("uri", None)
    summary.pop("uri_masked", None)
    if uri is not None:
        summary["path"] = uri if len(uri) <= URI_PREVIEW_LIMIT else uri[:URI_PREVIEW_LIMIT] + "…"
    return summary


def request_uri(request_id):
    if not isinstance(request_id, str) or not REQUEST_ID.fullmatch(request_id):
        raise ValueError("Invalid request ID")
    snapshot = current_cache()
    if snapshot is None:
        return {"unavailable": True}
    for event in snapshot["requests"]:
        if event.get("request_id") == request_id:
            return {"uri": event["uri"], "masked": event["uri_masked"]}
    return {"missing": True}


def review(source, timestamp):
    if not isinstance(source, str) or len(source) > 45 or not isinstance(timestamp, str) or len(timestamp) > 40:
        raise ValueError("Invalid source or timestamp")
    source = str(address(source))
    at = datetime.fromisoformat(timestamp)
    if at.tzinfo is None or not 2000 <= at.year <= 2100:
        raise ValueError("Invalid timestamp")
    snapshot = current_cache()
    if snapshot is None:
        return {"unavailable": True}
    limited = snapshot["limited"]
    response = {}
    for key in ("auth", "requests"):
        selected = [event for event in snapshot[key] if event["source"] == source
                    and abs(datetime.fromisoformat(event["at"]) - at) <= WINDOW]
        response[key] = [request_summary(event) for event in selected[:RESULT_LIMIT]] if key == "requests" else selected[:RESULT_LIMIT]
        limited |= len(selected) > RESULT_LIMIT
    return {**response, "limited": limited}

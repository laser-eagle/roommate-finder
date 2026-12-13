"""Email allowlist and preapproved token inventory; no tokens in HTTP responses."""
import base64
import hashlib
import hmac
import json
import re
import secrets
import time

import model


def initialize(db):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS email_allowlist (
            email TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS email_tokens (
            id TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES email_allowlist(email),
            digest TEXT NOT NULL UNIQUE REFERENCES invites(digest), created INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS token_requests (
            id INTEGER PRIMARY KEY, email TEXT NOT NULL, status TEXT NOT NULL,
            created INTEGER NOT NULL, resolved INTEGER);
        CREATE UNIQUE INDEX IF NOT EXISTS one_pending_email_request
            ON token_requests(email) WHERE status='pending';
        CREATE TABLE IF NOT EXISTS token_mail (
            id INTEGER PRIMARY KEY, email TEXT NOT NULL, token_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'queued', created INTEGER NOT NULL,
            attempts INTEGER NOT NULL DEFAULT 0, next_attempt INTEGER NOT NULL DEFAULT 0,
            last_error TEXT);
    """)


def email_address(value):
    if not isinstance(value, str):
        raise model.Denied("Invalid email address")
    value = value.strip().lower()
    if len(value) > 254 or not re.fullmatch(r"[a-z0-9][a-z0-9.!#$%&'*+/=?^_`{|}~-]{0,63}@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}", value):
        raise model.Denied("Invalid email address")
    local, domain = value.rsplit("@", 1)
    if ".." in value or local.endswith(".") or any(not p or p.startswith("-") or p.endswith("-") for p in domain.split(".")):
        raise model.Denied("Invalid email address")
    return value


def enabled(db, email):
    return bool(db.execute("SELECT 1 FROM email_allowlist WHERE email=? AND enabled=1", (email,)).fetchone())


def token_value(identifier):
    # Domain-separated HMAC permits redelivery without plaintext tokens in SQLite.
    key_path = model.STATE / "email-token-master.key"
    if not key_path.exists():
        with key_path.open("xb") as handle:
            handle.write(secrets.token_bytes(32))
        key_path.chmod(0o600)
    key = key_path.read_bytes()
    if len(key) != 32:
        raise ValueError("Invalid token derivation key")
    digest = hmac.new(key, b"roommate-vpn-email-v1:" + identifier.encode("ascii"), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest).decode().rstrip("=")


def available(db, email):
    return db.execute("""SELECT t.*, i.expires FROM email_tokens t JOIN invites i ON t.digest=i.digest
        WHERE t.email=? AND i.device_id IS NULL AND i.revoked=0 AND i.expires>?
        ORDER BY t.created,t.id""", (email, int(time.time()))).fetchall()


def add_email(db, value):
    email = email_address(value)
    with db:
        db.execute("INSERT INTO email_allowlist(email,created) VALUES(?,?) ON CONFLICT(email) DO UPDATE SET enabled=1",
                   (email, int(time.time())))
        model.audit(db, "email-allowed", email)
    return email


def generate(db, value, hours=168):
    email = email_address(value)
    if not enabled(db, email):
        raise model.Denied("Email must be on the allowlist")
    if len(available(db, email)) >= 10:
        raise model.Denied("This email already has ten available tokens")
    identifier = secrets.token_hex(16)
    token = token_value(identifier)
    # A bounded, neutral label is replaced with the full email association in the admin view.
    model.issue(db, "email-" + identifier[:16], model.PROFILES["developer"], hours, token=token)
    with db:
        db.execute("INSERT INTO email_tokens(id,email,digest,created) VALUES(?,?,?,?)",
                   (identifier, email, hashlib.sha256(token.encode()).hexdigest(), int(time.time())))
        model.audit(db, "email-token-approved", email)
    return identifier


def queue_mail(db, email, identifier):
    now = int(time.time())
    recent = db.execute("SELECT 1 FROM token_mail WHERE email=? AND token_id=? AND created>?",
                        (email, identifier, now - 60)).fetchone()
    if recent:
        return
    with db:
        db.execute("INSERT INTO token_mail(email,token_id,created) VALUES(?,?,?)", (email, identifier, now))


def request_token(db, value):
    email = email_address(value)
    if enabled(db, email):
        tokens = available(db, email)
        if tokens:
            queue_mail(db, email, tokens[0]["id"])
        else:
            with db:
                db.execute("INSERT OR IGNORE INTO token_requests(email,status,created) VALUES(?,'pending',?)",
                           (email, int(time.time())))
    # Identical response prevents email allowlist and token-inventory enumeration.
    return {"message": "If your email is eligible, an available token will be emailed. If none is available, your request will await approval."}


def resolve_request(db, identifier, approve):
    request = db.execute("SELECT * FROM token_requests WHERE id=? AND status='pending'", (identifier,)).fetchone()
    if not request:
        raise model.Denied("Pending request not found")
    if approve:
        tokens = available(db, request["email"])
        token_id = tokens[0]["id"] if tokens else generate(db, request["email"])
        queue_mail(db, request["email"], token_id)
    with db:
        db.execute("UPDATE token_requests SET status=?,resolved=? WHERE id=?",
                   ("approved" if approve else "denied", int(time.time()), identifier))
        model.audit(db, "token-request-approved" if approve else "token-request-denied", identifier)


def disable_email(db, value):
    email = email_address(value)
    devices = db.execute("SELECT i.device_id FROM invites i JOIN email_tokens t ON t.digest=i.digest WHERE t.email=? AND i.device_id IS NOT NULL", (email,)).fetchall()
    for device in devices:
        model.revoke(db, device["device_id"])
    with db:
        db.execute("UPDATE email_allowlist SET enabled=0 WHERE email=?", (email,))
        db.execute("UPDATE invites SET revoked=1 WHERE digest IN (SELECT digest FROM email_tokens WHERE email=?)", (email,))
        db.execute("UPDATE token_requests SET status='denied',resolved=? WHERE email=? AND status='pending'",
                   (int(time.time()), email))
        db.execute("UPDATE token_mail SET status='cancelled' WHERE email=? AND status='queued'", (email,))
        model.audit(db, "email-disabled", email)


def snapshot(db):
    now = int(time.time())
    emails = [dict(r) for r in db.execute("SELECT * FROM email_allowlist ORDER BY email")]
    tokens = [dict(r) for r in db.execute("""SELECT t.id,t.email,t.created,i.expires,
        CASE WHEN i.device_id IS NOT NULL THEN 'used' WHEN i.revoked=1 THEN 'revoked'
             WHEN i.expires<=? THEN 'expired' ELSE 'available' END AS status
        FROM email_tokens t JOIN invites i ON t.digest=i.digest ORDER BY t.created DESC LIMIT 500""", (now,))]
    devices = [dict(r) for r in db.execute("""SELECT d.id,d.label,d.address,d.ports,d.created,d.revoked,t.email
        FROM devices d LEFT JOIN invites i ON i.device_id=d.id
        LEFT JOIN email_tokens t ON t.digest=i.digest ORDER BY d.id DESC LIMIT 500""")]
    return {"emails": emails, "tokens": tokens, "devices": devices,
            "requests": [dict(r) for r in db.execute("SELECT * FROM token_requests WHERE status='pending' ORDER BY created")],
            "mail": [dict(r) for r in db.execute("SELECT * FROM token_mail ORDER BY id DESC LIMIT 30")],
            "audit": [dict(r) for r in db.execute("SELECT * FROM audit ORDER BY id DESC LIMIT 30")]}

"""Root-owned enrollment state and strict input validation."""
import base64
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import time

STATE = Path(os.environ.get("RFVPN_STATE", "/var/lib/roommate-vpn"))
CONFIG = Path(os.environ.get("RFVPN_CONFIG", "/etc/roommate-vpn/settings.json"))
PROFILES = {
    "developer": [5432, 27017, 8080, 8081, 9185],
    "postgres": [5432], "mongo": [27017], "databases": [5432, 27017],
    "panels": [8080, 8081], "db-admin": [5432, 27017, 8080, 8081],
    "server-admin": [22, 5432, 27017, 8080, 8081],
}


class Denied(ValueError):
    pass


def settings():
    return json.loads(CONFIG.read_text())


def public_key(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9+/]{43}=", value):
        raise Denied("Invalid public key")
    raw = base64.b64decode(value, validate=True)
    if len(raw) != 32 or raw == bytes(32) or base64.b64encode(raw).decode() != value:
        raise Denied("Invalid public key")
    return value


def label(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.@ -]{0,79}", value):
        raise Denied("Use a label of 1-80 letters, digits, spaces, or _.@-")
    return value


def ports(value):
    if not isinstance(value, list) or len(value) > 32:
        raise Denied("Invalid port list")
    if any(type(p) is not int or p < 1 or p > 65535 for p in value):
        raise Denied("Invalid TCP port")
    return sorted(set(value))


def connect():
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(STATE / "state.sqlite3", timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.executescript("""
        CREATE TABLE IF NOT EXISTS invites (
            digest TEXT PRIMARY KEY, label TEXT NOT NULL, ports TEXT NOT NULL,
            expires INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0,
            device_id INTEGER UNIQUE);
        CREATE TABLE IF NOT EXISTS devices (
            id INTEGER PRIMARY KEY, label TEXT NOT NULL, public_key TEXT UNIQUE NOT NULL,
            address TEXT UNIQUE NOT NULL, ports TEXT NOT NULL,
            created INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS audit (
            id INTEGER PRIMARY KEY, at INTEGER NOT NULL, event TEXT NOT NULL,
            detail TEXT NOT NULL);
    """)
    return db


def audit(db, event, detail):
    db.execute("INSERT INTO audit(at,event,detail) VALUES(?,?,?)",
               (int(time.time()), event, str(detail)))


def issue(db, name, allowed, hours=24, token=None):
    name, allowed = label(name), ports(allowed)
    if not 0 < hours <= 168:
        raise Denied("Invitation lifetime must be greater than zero and at most 168 hours")
    token = token or secrets.token_urlsafe(32)
    digest = hashlib.sha256(token.encode()).hexdigest()
    with db:
        db.execute("INSERT INTO invites(digest,label,ports,expires) VALUES(?,?,?,?)",
                   (digest, name, json.dumps(allowed), int(time.time() + hours * 3600)))
        audit(db, "invite-issued", name)
    return token


def enroll(db, request, cfg):
    if not isinstance(request, dict) or set(request) != {"token", "public_key"}:
        raise Denied("Invalid enrollment request")
    token = request["token"]
    if not isinstance(token, str) or not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
        raise Denied("Invalid or expired invitation")
    key = public_key(request["public_key"])
    digest = hashlib.sha256(token.encode()).hexdigest()
    db.execute("BEGIN IMMEDIATE")
    try:
        invite = db.execute("SELECT * FROM invites WHERE digest=?", (digest,)).fetchone()
        if not invite or invite["revoked"] or invite["expires"] <= time.time():
            raise Denied("Invalid or expired invitation")
        if invite["device_id"]:
            device = db.execute("SELECT * FROM devices WHERE id=?", (invite["device_id"],)).fetchone()
            if device["public_key"] != key or device["revoked"]:
                raise Denied("Invitation already used")
        else:
            if db.execute("SELECT 1 FROM devices WHERE public_key=?", (key,)).fetchone():
                raise Denied("Public key already registered")
            network = ipaddress.ip_network(cfg["network"])
            occupied = {r[0] for r in db.execute("SELECT address FROM devices")}
            address = next((str(ip) for ip in network.hosts()
                            if str(ip) != cfg["server_address"] and str(ip) not in occupied), None)
            if not address:
                raise Denied("VPN address pool exhausted")
            cursor = db.execute(
                "INSERT INTO devices(label,public_key,address,ports,created) VALUES(?,?,?,?,?)",
                (invite["label"], key, address, invite["ports"], int(time.time())))
            db.execute("UPDATE invites SET device_id=? WHERE digest=?", (cursor.lastrowid, digest))
            audit(db, "device-enrolled", cursor.lastrowid)
            device = db.execute("SELECT * FROM devices WHERE id=?", (cursor.lastrowid,)).fetchone()
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {
        "device_id": device["id"], "address": device["address"] + "/32",
        "server_public_key": cfg["server_public_key"],
        "endpoint": cfg["endpoint"], "allowed_ips": cfg["server_address"] + "/32",
    }


def revoke(db, device_id):
    with db:
        result = db.execute("UPDATE devices SET revoked=1 WHERE id=?", (device_id,))
        if not result.rowcount:
            raise Denied("Unknown device")
        db.execute("UPDATE invites SET revoked=1 WHERE device_id=?", (device_id,))
        audit(db, "device-revoked", device_id)


def set_ports(db, device_id, allowed):
    allowed = ports(allowed)
    with db:
        result = db.execute("UPDATE devices SET ports=? WHERE id=? AND revoked=0",
                            (json.dumps(allowed), device_id))
        if not result.rowcount:
            raise Denied("Unknown or revoked device")
        audit(db, "ports-changed", f"{device_id}: {allowed}")

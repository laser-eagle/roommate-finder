"""Create private installer bundles without printing invitation tokens."""
import hashlib
from pathlib import Path
import re
import secrets
import sys
import tempfile

from model import CONFIG, STATE, PROFILES, connect, issue
from network import locked

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from build_installers import build


def create(args):
    allowed = PROFILES[args.profile] if args.profile else [int(p) for p in args.ports.split(",") if p]
    with locked():
        db = connect()
        try:
            token = issue(db, args.label, allowed, args.hours)
        finally:
            db.close()
    safe = re.sub(r"[^A-Za-z0-9_-]", "_", args.label)
    output = STATE / "bundles" / (safe + "-" + secrets.token_hex(4))
    try:
        with tempfile.TemporaryDirectory(dir=STATE, prefix="bundle-") as temporary:
            token_path = Path(temporary) / "token"
            token_path.write_text(token)
            token_path.chmod(0o600)
            build(CONFIG.parent / "ca.crt", CONFIG, output, token_path,
                  STATE / "installer-cache", args.platform)
    except Exception:
        with locked():
            db = connect()
            try:
                with db:
                    db.execute("UPDATE invites SET revoked=1 WHERE digest=?",
                               (hashlib.sha256(token.encode()).hexdigest(),))
            finally:
                db.close()
        raise
    print("Private bundle directory: " + str(output))
    print("The invitation permits one device across all included platforms.")

"""Root-only administration over the existing SSH channel."""
import argparse
import hashlib
import json
import os

from model import PROFILES, audit, connect, issue, revoke, set_ports, settings
from network import apply, locked


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Manage Roommate Finder VPN access")
    commands = parser.add_subparsers(dest="command", required=True)
    invite = commands.add_parser("invite")
    invite.add_argument("label")
    invite.add_argument("--hours", type=float, default=24)
    bundle = commands.add_parser("bundle")
    bundle.add_argument("label")
    bundle.add_argument("--hours", type=float, default=24)
    bundle.add_argument("--platform", choices=("Windows", "macOS", "Linux", "all"), default="all")
    change = commands.add_parser("permissions")
    change.add_argument("device_id", type=int)
    for command in (invite, change, bundle):
        group = command.add_mutually_exclusive_group(required=command is change)
        group.add_argument("--profile", choices=PROFILES)
        group.add_argument("--ports", help="Comma-separated TCP ports; empty means no access")
    commands.add_parser("list")
    commands.add_parser("audit")
    commands.add_parser("sync")
    commands.add_parser("profiles")
    commands.add_parser("revoke").add_argument("device_id", type=int)
    cancel = commands.add_parser("cancel-invite")
    cancel.add_argument("label")
    args = parser.parse_args(argv)
    if args.command in ("invite", "bundle") and args.profile is None and args.ports is None:
        args.profile = "developer"
    return args


def main():
    args = parse_args()
    if os.geteuid() != 0:
        raise SystemExit("Run this command as root")
    os.umask(0o077)
    if args.command == "bundle":
        from bundle import create
        create(args)
        return
    with locked():
        db = connect()
        try:
            if args.command in ("invite", "permissions"):
                allowed = PROFILES[args.profile] if args.profile else [int(p) for p in args.ports.split(",") if p]
            if args.command == "invite":
                print(issue(db, args.label, allowed, args.hours))
            elif args.command == "permissions":
                set_ports(db, args.device_id, allowed)
                apply(db, settings())
                print("Permissions applied")
            elif args.command == "revoke":
                revoke(db, args.device_id)
                apply(db, settings())
                print("Device revoked")
            elif args.command == "cancel-invite":
                with db:
                    result = db.execute("UPDATE invites SET revoked=1 WHERE label=?", (args.label,))
                    audit(db, "invite-cancelled", args.label)
                print(f"Cancelled {result.rowcount} invitation(s); enrolled devices need revoke")
            elif args.command == "sync":
                apply(db, settings())
                print("Configuration applied")
            elif args.command == "profiles":
                print(json.dumps(PROFILES, indent=2))
            elif args.command == "list":
                print(json.dumps([dict(r) for r in db.execute(
                    "SELECT id,label,address,ports,created,revoked FROM devices")], indent=2))
            elif args.command == "audit":
                print(json.dumps([dict(r) for r in db.execute(
                    "SELECT * FROM audit ORDER BY id DESC LIMIT 100")], indent=2))
        finally:
            db.close()


if __name__ == "__main__":
    main()

"""Install the VPN-only administration service with device-based access."""
import argparse
import json
import os
from pathlib import Path
import secrets
import subprocess

from configure import ROOT, run, unit, write
from configure_admin_tls import configure as configure_tls


def configure(device_id=None):
    os.umask(0o077)
    try:
        run("id", "rfvpn-admin", capture=True)
    except subprocess.CalledProcessError:
        run("useradd", "--system", "--no-create-home", "--shell", "/usr/sbin/nologin", "rfvpn-admin")
    session_config = Path("/etc/roommate-admin")
    session_config.mkdir(mode=0o750, exist_ok=True)
    session_config.chmod(0o750)
    run("chown", "root:rfvpn-admin", str(session_config))
    publisher = session_config / "registration-trace-token"
    if not publisher.exists():
        write(publisher, secrets.token_urlsafe(48) + "\n", 0o640)
    run("chown", "root:rfvpn-admin", str(publisher))
    portal = Path("/opt/roommate-finder/admin")
    static = portal / "panel"
    static.chmod(0o755)
    for asset in static.iterdir():
        if asset.is_file():
            asset.chmod(0o644)
    unit("roommate-vpn-admin.service", """[Unit]
Description=Roommate Finder administration API
Requires=roommate-vpn-broker.service
After=roommate-vpn-broker.service
[Service]
User=rfvpn-admin
Group=rfvpn-admin
WorkingDirectory=/opt/roommate-vpn/server
Environment=ROOMMATE_TRACE_LOG_DIR=/var/log/roommate/services
EnvironmentFile=-/etc/roommate-admin/traces.env
EnvironmentFile=-/etc/roommate-admin/storage.env
StateDirectory=roommate-e2e-traces
StateDirectoryMode=0700
ExecStart=/usr/bin/gunicorn --bind 127.0.0.1:9088 --workers 1 --threads 2 --timeout 60 admin_api:application
Restart=on-failure
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
CapabilityBoundingSet=
RestrictAddressFamilies=AF_UNIX AF_INET
[Install]
WantedBy=multi-user.target
""")
    from configure_mongo_gateway import configure as configure_mongo_gateway
    configure_mongo_gateway()
    configure_mongo_gateway("adminer")
    configure_tls()
    write("/etc/nginx/conf.d/roommate-admin.conf", (portal / "nginx/private.conf").read_text())
    dropin = Path("/etc/systemd/system/nginx.service.d")
    dropin.mkdir(exist_ok=True)
    write(dropin / "vpn.conf", "[Unit]\nRequires=wg-quick@wg0.service\nAfter=wg-quick@wg0.service\n")
    run("nginx", "-t")
    run("systemctl", "daemon-reload")
    run("systemctl", "enable", "--now", "roommate-vpn-admin")
    run("systemctl", "restart", "roommate-vpn-admin")
    run("systemctl", "reload", "nginx")
    if device_id is not None:
        from model import connect, set_ports, settings
        from network import apply, locked
        with locked():
            db = connect()
            try:
                row = db.execute("SELECT ports FROM devices WHERE id=? AND revoked=0", (device_id,)).fetchone()
                if not row:
                    raise SystemExit("Administrator device not found")
                set_ports(db, device_id, json.loads(row["ports"]) + [9090])
                apply(db, settings())
            finally:
                db.close()
    print("Administration is available on the VPN at https://admin.roommatefinder.staging/")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--admin-device", type=int)
    configure(parser.parse_args().admin_device)

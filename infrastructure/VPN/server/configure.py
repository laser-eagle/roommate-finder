"""Provision dedicated services without changing Docker or the SSH listener."""
import ipaddress
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path("/etc/roommate-vpn")
APP = Path("/opt/roommate-vpn/server")
STATE = Path("/var/lib/roommate-vpn")


def run(*args, capture=False):
    result = subprocess.run(args, check=True, text=True, capture_output=capture, timeout=30)
    return result.stdout.strip() if capture else None


def write(path, content, mode=0o644):
    path = Path(path)
    path.write_text(content, encoding="utf-8")
    path.chmod(mode)


def unit(name, body):
    write("/etc/systemd/system/" + name, body)


def configure(public_ip):
    ipaddress.IPv4Address(public_ip)
    os.umask(0o077)
    ROOT.mkdir(mode=0o755, exist_ok=True)
    STATE.mkdir(mode=0o700, exist_ok=True)
    Path("/etc/wireguard").mkdir(mode=0o700, exist_ok=True)
    for account in ("rfvpn", "rfvpn-admin"):
        try:
            run("id", account, capture=True)
        except subprocess.CalledProcessError:
            run("useradd", "--system", "--no-create-home", "--shell", "/usr/sbin/nologin", account)
    cfg_path = ROOT / "settings.json"
    if cfg_path.exists():
        cfg = json.loads(cfg_path.read_text())
        if cfg["endpoint"] != public_ip + ":51820":
            raise SystemExit("Existing endpoint differs; migrate certificates and installers explicitly")
    else:
        # Abort rather than overwrite an unrelated WireGuard installation.
        if Path("/etc/wireguard/wg0.conf").exists():
            raise SystemExit("wg0.conf already exists")
        private_key = run("wg", "genkey", capture=True)
        public_key = subprocess.run(["wg", "pubkey"], input=private_key, text=True,
                                    capture_output=True, check=True, timeout=5).stdout.strip()
        cfg = {"network": "10.77.0.0/24", "server_address": "10.77.0.1",
               "endpoint": public_ip + ":51820", "server_public_key": public_key}
        routes = run("ip", "-j", "-4", "route", capture=True)
        for route in json.loads(routes):
            destination = route.get("dst", "default")
            if destination != "default" and ipaddress.ip_network(destination).overlaps(ipaddress.ip_network(cfg["network"])):
                raise SystemExit("VPN subnet overlaps an existing route")
        write("/etc/wireguard/wg0.conf", "[Interface]\nAddress = 10.77.0.1/24\n"
              + "ListenPort = 51820\nPrivateKey = " + private_key + "\n", 0o600)
        write(cfg_path, json.dumps(cfg, indent=2) + "\n", 0o600)
    if not (ROOT / "ca.crt").exists():
        run("openssl", "req", "-x509", "-newkey", "rsa:3072", "-nodes", "-days", "3650",
            "-subj", "/CN=Roommate Finder VPN Enrollment CA", "-keyout", str(ROOT / "ca.key"),
            "-out", str(ROOT / "ca.crt"), "-addext", "basicConstraints=critical,CA:TRUE",
            "-addext", "keyUsage=critical,keyCertSign,cRLSign", capture=True)
    if not (ROOT / "server.crt").exists():
        run("openssl", "req", "-new", "-newkey", "rsa:3072", "-nodes", "-subj",
            "/CN=" + public_ip, "-keyout", str(ROOT / "server.key"),
            "-out", str(ROOT / "server.csr"), capture=True)
        write(ROOT / "tls.ext", f"subjectAltName=IP:{public_ip}\nbasicConstraints=critical,CA:FALSE\n"
              "keyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n", 0o600)
        run("openssl", "x509", "-req", "-in", str(ROOT / "server.csr"), "-CA", str(ROOT / "ca.crt"),
            "-CAkey", str(ROOT / "ca.key"), "-CAcreateserial", "-days", "397",
            "-extfile", str(ROOT / "tls.ext"), "-out", str(ROOT / "server.crt"), capture=True)
    (ROOT / "ca.crt").chmod(0o644)
    write(ROOT / "deny.nft", '''add table inet roommate_vpn
flush table inet roommate_vpn
add chain inet roommate_vpn input { type filter hook input priority -10; policy accept; }
add chain inet roommate_vpn forward { type filter hook forward priority -10; policy accept; }
add rule inet roommate_vpn input ip daddr 10.77.0.1 iifname != "wg0" iifname != "lo" drop
add rule inet roommate_vpn input iifname "wg0" drop
add rule inet roommate_vpn forward iifname "wg0" drop
add rule inet roommate_vpn forward oifname "wg0" drop
''')
    unit("roommate-vpn-guard.service", """[Unit]
Description=Roommate VPN deny-by-default firewall
Before=wg-quick@wg0.service
[Service]
Type=oneshot
ExecStart=/usr/sbin/nft -f /etc/roommate-vpn/deny.nft
RemainAfterExit=yes
[Install]
WantedBy=multi-user.target
""")
    dropin = Path("/etc/systemd/system/wg-quick@wg0.service.d")
    dropin.mkdir(exist_ok=True)
    write(dropin / "guard.conf", "[Unit]\nRequires=roommate-vpn-guard.service\nAfter=roommate-vpn-guard.service\n")
    unit("roommate-vpn-broker.service", """[Unit]
Description=Roommate VPN enrollment broker
Requires=wg-quick@wg0.service
After=wg-quick@wg0.service
PartOf=wg-quick@wg0.service
[Service]
Type=simple
Group=rfvpn
RuntimeDirectory=roommate-vpn
RuntimeDirectoryMode=0755
UMask=0077
WorkingDirectory=/opt/roommate-vpn/server
ExecStart=/usr/bin/python3 /opt/roommate-vpn/server/broker.py
Restart=on-failure
RestartSec=2
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=/var/lib/roommate-vpn /run/roommate-vpn
CapabilityBoundingSet=CAP_NET_ADMIN CAP_CHOWN
RestrictAddressFamilies=AF_UNIX AF_NETLINK AF_INET
[Install]
WantedBy=multi-user.target
""")
    unit("roommate-vpn-api.service", """[Unit]
Description=Roommate VPN enrollment HTTPS backend
Requires=roommate-vpn-broker.service
After=roommate-vpn-broker.service
[Service]
User=rfvpn
Group=rfvpn
WorkingDirectory=/opt/roommate-vpn/server
ExecStart=/usr/bin/gunicorn --bind 127.0.0.1:9087 --workers 1 --threads 2 --timeout 60 api:application
Restart=on-failure
RestartSec=2
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
CapabilityBoundingSet=
RestrictAddressFamilies=AF_UNIX AF_INET
[Install]
WantedBy=multi-user.target
""")
    proxy = next((str(p) for p in (Path("/usr/lib/systemd/systemd-socket-proxyd"),
                                  Path("/lib/systemd/systemd-socket-proxyd")) if p.exists()), None)
    if not proxy:
        raise SystemExit("systemd-socket-proxyd is unavailable")
    for port in (5432, 27017, 8080, 8081):
        unit(f"roommate-vpn-proxy-{port}.socket", f"""[Unit]
Description=VPN-only endpoint for TCP {port}
# WireGuard starts after basic.target, which already waits for sockets.target.
# Remove the socket's implicit Before=sockets.target to avoid a boot cycle.
DefaultDependencies=no
Requires=sysinit.target wg-quick@wg0.service
After=sysinit.target wg-quick@wg0.service
Before=shutdown.target
Conflicts=shutdown.target
PartOf=wg-quick@wg0.service
[Socket]
ListenStream=10.77.0.1:{port}
BindToDevice=wg0
[Install]
WantedBy=multi-user.target
""")
        unit(f"roommate-vpn-proxy-{port}.service", f"""[Unit]
Description=VPN proxy to localhost TCP {port}
Requires=roommate-vpn-proxy-{port}.socket
After=roommate-vpn-proxy-{port}.socket
PartOf=wg-quick@wg0.service
[Service]
ExecStart={proxy} 127.0.0.1:{port}
DynamicUser=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
""")
    write("/etc/nginx/conf.d/roommate-vpn.conf", f"""limit_req_zone $binary_remote_addr zone=rfvpn:1m rate=10r/m;
limit_conn_zone $binary_remote_addr zone=rfvpn_conn:1m;
server {{
    listen {public_ip}:8443 ssl;
    server_name {public_ip};
    ssl_certificate /etc/roommate-vpn/server.crt;
    ssl_certificate_key /etc/roommate-vpn/server.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    server_tokens off;
    client_max_body_size 2k;
    client_body_timeout 10s;
    client_header_timeout 10s;
    limit_conn rfvpn_conn 4;
    access_log off;
    location ~ ^/v1/(enroll|request-token)$ {{
        limit_except POST {{ deny all; }}
        limit_req zone=rfvpn burst=5 nodelay;
        limit_req_status 429;
        proxy_pass http://127.0.0.1:9087;
        proxy_read_timeout 50s;
        proxy_set_header Authorization $http_authorization;
    }}
    location = /health {{ proxy_pass http://127.0.0.1:9087; }}
    location / {{ return 404; }}
}}
""")
    write("/usr/local/sbin/rfvpn", "#!/bin/sh\nexec /usr/bin/python3 /opt/roommate-vpn/server/admin.py \"$@\"\n", 0o755)
    unit("roommate-vpn-certificate.service", """[Unit]
Description=Renew Roommate VPN enrollment certificate
[Service]
Type=oneshot
ExecStart=/usr/bin/python3 /opt/roommate-vpn/server/renew_certificate.py
UMask=0077
""")
    unit("roommate-vpn-certificate.timer", """[Unit]
Description=Daily Roommate VPN enrollment certificate check
[Timer]
OnCalendar=daily
RandomizedDelaySec=1h
Persistent=yes
[Install]
WantedBy=timers.target
""")
    # Nginx was absent on this host before provisioning. Remove its package welcome site.
    default = Path("/etc/nginx/sites-enabled/default")
    if default.is_symlink() and str(default.readlink()) == "/etc/nginx/sites-available/default":
        default.unlink()
    run("nginx", "-t")
    run("systemctl", "daemon-reload")
    run("systemctl", "enable", "--now", "roommate-vpn-guard", "wg-quick@wg0")
    run("systemctl", "enable", "roommate-vpn-broker", "roommate-vpn-api", "nginx")
    run("systemctl", "restart", "roommate-vpn-broker", "roommate-vpn-api", "nginx")
    run("systemctl", "enable", "--now", "roommate-vpn-certificate.timer")
    for port in (5432, 27017, 8080, 8081):
        run("systemctl", "enable", "--now", f"roommate-vpn-proxy-{port}.socket")
    print("VPN services configured. No developer access is granted until an invitation is redeemed.")


if __name__ == "__main__":
    configure(sys.argv[1])

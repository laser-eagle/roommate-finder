"""Apply deny-by-default firewall rules before changing WireGuard peers."""
from contextlib import contextmanager
import fcntl
import ipaddress
import json
import subprocess

from model import STATE, ports, public_key
from web_access import WEB_SERVICES


@contextmanager
def locked():
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (STATE / "apply.lock").open("a") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield


def run(arguments, data=None):
    return subprocess.run(arguments, input=data, text=True, capture_output=True,
                          check=True, timeout=15).stdout


def firewall(devices, cfg):
    server = str(ipaddress.IPv4Address(cfg["server_address"]))
    rules = [
        "add table inet roommate_vpn",
        "flush table inet roommate_vpn",
        "add chain inet roommate_vpn input { type filter hook input priority -10; policy accept; }",
        "add chain inet roommate_vpn forward { type filter hook forward priority -10; policy accept; }",
        # Prevent connections to the private address through a non-VPN interface.
        f'add rule inet roommate_vpn input ip daddr {server} iifname != "wg0" iifname != "lo" drop',
        'add rule inet roommate_vpn forward iifname "wg0" drop',
        'add rule inet roommate_vpn forward oifname "wg0" drop',
    ]
    for device in devices:
        address = ipaddress.IPv4Address(device["address"])
        if address not in ipaddress.ip_network(cfg["network"]) or str(address) == server:
            raise ValueError("Invalid peer address")
        allowed = ports(json.loads(device["ports"]))
        # DNS is a baseline service for every active device, including restricted profiles.
        for protocol in ("udp", "tcp"):
            rules.append(f'add rule inet roommate_vpn input iifname "wg0" '
                         f'ip saddr {address} ip daddr {server} {protocol} dport 53 accept')
        # Nginx checks the logical service permission on every HTTPS request.
        if any(port in allowed for port in WEB_SERVICES):
            for port in (80, 443):
                if port not in allowed:
                    allowed.append(port)
        if allowed:
            port_set = ", ".join(map(str, allowed))
            rules.append(f'add rule inet roommate_vpn input iifname "wg0" '
                         f'ip saddr {address} ip daddr {server} tcp dport {{ {port_set} }} accept')
    # No blanket established allowance: permission removal also stops existing flows.
    rules.append('add rule inet roommate_vpn input iifname "wg0" drop')
    return "\n".join(rules) + "\n"


def apply(db, cfg):
    devices = db.execute("SELECT * FROM devices WHERE revoked=0 ORDER BY id").fetchall()
    rules = firewall(devices, cfg)
    run(["nft", "-c", "-f", "-"], rules)
    run(["nft", "-f", "-"], rules)
    # syncconf replaces interface settings too. Preserve the private key and port.
    # The resulting file stays root-only and its contents never enter logs.
    interface = run(["wg-quick", "strip", "wg0"])
    peers = []
    for device in devices:
        peers.extend(["[Peer]", "PublicKey = " + public_key(device["public_key"]),
                      "AllowedIPs = " + str(ipaddress.IPv4Address(device["address"])) + "/32"])
    path = STATE / "peers.conf"
    path.write_text(interface.rstrip() + "\n\n" + "\n".join(peers) + "\n")
    path.chmod(0o600)
    run(["wg", "syncconf", "wg0", str(path)])

"""Opt-in host integration test; creates and revokes a temporary device."""
import argparse
import json
import os
from pathlib import Path
import socket
import ssl
import struct
import subprocess
import sys
import tempfile
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
from model import connect, issue, revoke, set_ports, settings
from network import apply, locked

NS = "rfvpn-check"
VETH = "rfvpn-check0"


def run(*args, data=None, check=True):
    return subprocess.run(args, input=data, text=True, capture_output=True,
                          check=check, timeout=20).stdout.strip()


def probe(port, expected, source=None):
    program = """import socket,sys
s=socket.socket(); s.settimeout(2)
if sys.argv[2] != '-': s.bind((sys.argv[2],0))
try:
 s.connect(('10.77.0.1',int(sys.argv[1]))); print('open')
except OSError: print('blocked')
finally: s.close()
"""
    actual = run("ip", "netns", "exec", NS, "python3", "-c", program, str(port), source or "-")
    if actual != expected:
        raise AssertionError(f"TCP {port}: expected {expected}, got {actual}")
    print(f"PASS TCP {port} {expected}", flush=True)


def main():
    os.umask(0o077)
    cfg = settings()
    if NS in run("ip", "netns", "list") or run("ip", "link", "show", VETH, check=False):
        raise SystemExit("Test namespace or interface already exists; inspect it first")
    identifier = None
    with tempfile.TemporaryDirectory(prefix="rfvpn-check-") as temporary:
        temp = Path(temporary)
        try:
            with locked():
                db = connect()
                try:
                    token = issue(db, "integration-check", [5432], hours=0.1)
                finally:
                    db.close()
            private = run("wg", "genkey")
            public = run("wg", "pubkey", data=private + "\n")
            request = urllib.request.Request(
                "https://" + cfg["endpoint"].split(":")[0] + ":8443/v1/enroll",
                data=json.dumps({"public_key": public}).encode(),
                headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
            context = ssl.create_default_context(cafile="/etc/roommate-vpn/ca.crt")
            with urllib.request.urlopen(request, context=context, timeout=55) as response:
                enrolled = json.load(response)
            identifier = enrolled["device_id"]
            assert run("wg", "show", "wg0", "public-key") == cfg["server_public_key"]
            assert run("wg", "show", "wg0", "listen-port") == "51820"
            print("PASS HTTPS enrollment and server identity preservation", flush=True)
            run("ip", "netns", "add", NS)
            run("ip", "link", "add", VETH, "type", "veth", "peer", "name", "rfvpn-check1")
            run("ip", "link", "set", "rfvpn-check1", "netns", NS)
            run("ip", "address", "add", "192.0.2.1/30", "dev", VETH)
            run("ip", "link", "set", VETH, "up")
            for args in (("link", "set", "lo", "up"),
                         ("address", "add", "192.0.2.2/30", "dev", "rfvpn-check1"),
                         ("link", "set", "rfvpn-check1", "up"),
                         ("link", "add", "rfcheck", "type", "wireguard")):
                run("ip", "-n", NS, *args)
            tunnel = temp / "test.conf"
            tunnel.write_text(f"[Interface]\nPrivateKey = {private}\n[Peer]\n"
                              f"PublicKey = {cfg['server_public_key']}\n"
                              "Endpoint = 192.0.2.1:51820\nAllowedIPs = 10.77.0.1/32\n")
            run("ip", "netns", "exec", NS, "wg", "setconf", "rfcheck", str(tunnel))
            run("ip", "-n", NS, "address", "add", enrolled["address"], "dev", "rfcheck")
            run("ip", "-n", NS, "link", "set", "rfcheck", "up")
            run("ip", "-n", NS, "route", "add", "10.77.0.1/32", "dev", "rfcheck")
            probe(5432, "open")
            handshake = run("ip", "netns", "exec", NS, "wg", "show", "rfcheck", "latest-handshakes")
            assert int(handshake.split()[1]) > 0
            print("PASS encrypted WireGuard handshake", flush=True)
            run("ip", "netns", "exec", NS, "python3", "-c",
                "import socket,struct; s=socket.create_connection(('10.77.0.1',5432),2); "
                "s.sendall(struct.pack('!II',8,80877103)); assert s.recv(1) in (b'S',b'N'); s.close()")
            print("PASS PostgreSQL protocol through VPN proxy", flush=True)
            probe(22, "blocked")
            probe(27017, "blocked")
            probe(8080, "blocked")
            run("ip", "-n", NS, "address", "add", "10.77.0.250/32", "dev", "rfcheck")
            probe(5432, "blocked", "10.77.0.250")
            print("PASS source-address spoofing denied", flush=True)
            with locked():
                db = connect()
                try:
                    set_ports(db, identifier, [8080])
                    apply(db, cfg)
                finally:
                    db.close()
            probe(5432, "blocked")
            probe(8080, "open")
            result = run("ip", "netns", "exec", NS, "curl", "-sS", "--max-time", "5",
                         "-o", "/dev/null", "-w", "%{http_code}", "http://10.77.0.1:8080")
            assert result == "200", result
            print("PASS permission change and Adminer HTTP response", flush=True)
        finally:
            if identifier is not None:
                with locked():
                    db = connect()
                    try:
                        revoke(db, identifier)
                        apply(db, cfg)
                    finally:
                        db.close()
                if NS in run("ip", "netns", "list"):
                    probe(8080, "blocked")
                assert public not in run("wg", "show", "wg0", "peers")
                print("PASS revocation removed the peer", flush=True)
            run("ip", "netns", "delete", NS, check=False)
            run("ip", "link", "delete", VETH, check=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--run", required=True, action="store_true")
    parser.parse_args()
    main()

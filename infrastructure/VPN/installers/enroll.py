"""Unix installer helper. Private keys remain in a root-only local directory."""
import argparse
import base64
import getpass
import ipaddress
import json
import os
from pathlib import Path
import re
import ssl
import subprocess
import sys
import urllib.error
import urllib.request


def run(*args, data=None):
    return subprocess.run(args, input=data, text=True, capture_output=True,
                          check=True, timeout=15).stdout.strip()


def update_dns(config):
    content = config.read_text()
    if not re.search(r"(?m)^AllowedIPs\s*=\s*10\.77\.0\.1/32\s*$", content):
        raise ValueError("Unexpected existing VPN route")
    interface, separator, peer = content.partition("[Peer]")
    if not separator or "[Interface]" not in interface:
        raise ValueError("Invalid existing VPN configuration")
    interface = re.sub(r"(?m)^DNS\s*=.*\n?", "", interface)
    interface = interface.replace("[Interface]", "[Interface]\nDNS = 10.77.0.1", 1)
    temporary = config.with_suffix(".conf.new")
    temporary.write_text(interface + separator + peer)
    temporary.chmod(0o600)
    temporary.replace(config)


def enroll(bundle, directory, wg):
    os.umask(0o077)
    directory.mkdir(parents=True, mode=0o700, exist_ok=True)
    directory.chmod(0o700)
    bootstrap = json.loads((bundle / "bootstrap.json").read_text())
    config = directory / "rfvpn.conf"
    if config.exists():
        update_dns(config)
        print("Existing VPN identity retained. Internal DNS updated.")
        return
    keyfile = directory / "rfvpn.private"
    if not keyfile.exists():
        keyfile.write_text(run(wg, "genkey") + "\n")
        keyfile.chmod(0o600)
    private = keyfile.read_text().strip()
    public = run(wg, "pubkey", data=private + "\n")
    context = ssl.create_default_context(cafile=str(bundle / "ca.crt"))
    # Direct HTTPS only. Do not send bearer tokens to redirects or environment proxies.
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            return None
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}),
                                        urllib.request.HTTPSHandler(context=context), NoRedirect())
    token_file = bundle / "enrollment.token"
    if token_file.exists():
        token = token_file.read_text().strip()
    else:
        email = input("Your developer email address: ").strip()
        request = urllib.request.Request(
            bootstrap["enrollment_url"].rsplit("/", 1)[0] + "/request-token",
            data=json.dumps({"email": email}).encode(), headers={"Content-Type": "application/json"}, method="POST")
        with opener.open(request, timeout=20) as response:
            print(json.loads(response.read(4096))["message"])
        print("Check your email. You can close setup and retry later if administrator approval is needed.")
        token = getpass.getpass("Token from your email: ").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
        raise ValueError("Invalid enrollment token")
    request = urllib.request.Request(
        bootstrap["enrollment_url"], data=json.dumps({"public_key": public}).encode(),
        headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"}, method="POST")
    with opener.open(request, timeout=55) as response:
        data = json.loads(response.read(4096))
    address = ipaddress.IPv4Interface(data["address"])
    allowed = ipaddress.IPv4Network(data["allowed_ips"])
    if address.network.prefixlen != 32 or address.ip not in ipaddress.ip_network(bootstrap["network"]):
        raise ValueError("Unexpected client address")
    if str(allowed) != bootstrap["allowed_ips"] or data["endpoint"] != bootstrap["endpoint"]:
        raise ValueError("Unexpected VPN route or endpoint")
    key = data["server_public_key"]
    if key != bootstrap["server_public_key"] or len(base64.b64decode(key, validate=True)) != 32:
        raise ValueError("Unexpected server key")
    content = (f"[Interface]\nPrivateKey = {private}\nAddress = {address}\nDNS = {allowed.network_address}\nMTU = 1380\n\n"
               f"[Peer]\nPublicKey = {key}\nEndpoint = {data['endpoint']}\n"
               f"AllowedIPs = {allowed}\nPersistentKeepalive = 25\n")
    temporary = directory / "rfvpn.conf.new"
    temporary.write_text(content)
    temporary.chmod(0o600)
    temporary.replace(config)
    (directory / "device.json").write_text(json.dumps({"device_id": data["device_id"]}))
    keyfile.unlink()
    print(f"Device {data['device_id']} enrolled. VPN server: {allowed.network_address}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--directory", type=Path, default=Path("/etc/wireguard"))
    parser.add_argument("--wg", default="/usr/bin/wg")
    args = parser.parse_args()
    if os.geteuid() != 0:
        parser.error("Administrator privileges are required")
    try:
        enroll(Path(__file__).resolve().parent, args.directory, args.wg)
    except urllib.error.HTTPError as error:
        sys.exit(f"Enrollment failed (HTTP {error.code}). Retry with the same installer, or request a new invitation.")
    except Exception as error:
        sys.exit(f"Setup stopped: {type(error).__name__}. Your local key is retained for retry.")

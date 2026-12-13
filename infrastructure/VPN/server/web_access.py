"""Check device permissions for services sharing the VPN HTTPS port."""
import ipaddress
import json
import socket

WEB_SERVICES = (8080, 8081, 9090, 9185)


def permitted(db, address, port):
    if type(port) is not int or port not in WEB_SERVICES:
        return False
    try:
        address = str(ipaddress.IPv4Address(address))
    except (ValueError, TypeError):
        return False
    # The server already has local access to both backends. WireGuard peers
    # cannot use its source address because each peer has a distinct /32.
    if address in ("127.0.0.1", "10.77.0.1"):
        return True
    device = db.execute("SELECT ports FROM devices WHERE address=? AND revoked=0", (address,)).fetchone()
    return bool(device and port in json.loads(device["ports"]))


def storage_device(db, address):
    if not permitted(db, address, 9090):
        return None
    row = db.execute("SELECT id FROM devices WHERE address=? AND revoked=0", (address,)).fetchone()
    return row["id"] if row else None


def check(environ):
    # Only nginx's internal subrequest may supply the original client identity.
    if environ.get("REQUEST_METHOD") != "GET":
        return 403
    try:
        port = int(environ.get("HTTP_X_VPN_SERVICE", ""))
    except (ValueError, TypeError):
        return 403
    return check_service(environ, port)


def storage_actor(environ):
    if environ.get("REMOTE_ADDR") == "127.0.0.1":
        address = str(ipaddress.IPv4Address(environ.get("HTTP_X_REAL_IP", "")))
        with socket.socket(socket.AF_UNIX) as client:
            client.settimeout(3)
            client.connect("/run/roommate-vpn/admin.sock")
            client.sendall(json.dumps({"op": "storage-device", "address": address}).encode() + b"\n")
            with client.makefile("rb") as reader:
                device = json.loads(reader.readline(4096)).get("body", {}).get("device")
            if type(device) is int and device > 0:
                return f"vpn:{device}"
    return "vpn-unassigned"


def check_service(environ, port):
    """Authorize a fixed service for any HTTP method using nginx's identity."""
    if environ.get("REMOTE_ADDR") != "127.0.0.1" or type(port) is not int or port not in WEB_SERVICES:
        return 403
    try:
        address = str(ipaddress.IPv4Address(environ.get("HTTP_X_REAL_IP", "")))
        with socket.socket(socket.AF_UNIX) as client:
            client.settimeout(3)
            client.connect("/run/roommate-vpn/admin.sock")
            client.sendall(json.dumps({"op": "web-access", "address": address, "port": port}).encode() + b"\n")
            with client.makefile("rb") as reader:
                response = json.loads(reader.readline(4096))
        return 200 if response.get("status") == 200 and response.get("body", {}).get("allowed") is True else 403
    except (ValueError, TypeError):
        return 403
    except OSError:
        return 503

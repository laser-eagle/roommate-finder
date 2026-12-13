"""Renew enrollment and private administration TLS under the existing VPN CA."""
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path("/etc/roommate-vpn")


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=30)


def renew(name):
    result = subprocess.run(["openssl", "x509", "-checkend", str(30 * 86400), "-noout",
                             "-in", str(ROOT / f"{name}.crt")], capture_output=True, timeout=10)
    if result.returncode == 0:
        print(f"{name} TLS certificate is current")
        return False
    with tempfile.TemporaryDirectory(dir=ROOT, prefix="renew-") as temporary:
        temp = Path(temporary)
        run("openssl", "x509", "-req", "-in", str(ROOT / f"{name}.csr"),
            "-CA", str(ROOT / "ca.crt"), "-CAkey", str(ROOT / "ca.key"),
            "-set_serial", "0x" + os.urandom(16).hex(), "-days", "397", "-sha256",
            "-extfile", str(ROOT / ("tls.ext" if name == "server" else f"{name}.ext")),
            "-out", str(temp / f"{name}.crt"))
        run("openssl", "verify", "-CAfile", str(ROOT / "ca.crt"), str(temp / f"{name}.crt"))
        (temp / f"{name}.crt").replace(ROOT / f"{name}.crt")
    return True


def main():
    os.umask(0o077)
    changed = renew("server")
    if (ROOT / "admin.csr").exists():
        changed = renew("admin") or changed
    if not changed:
        return
    run("nginx", "-t")
    run("systemctl", "reload", "nginx")
    print("VPN TLS certificates renewed")


if __name__ == "__main__":
    main()

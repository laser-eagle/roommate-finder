"""Issue the private administration certificate under the existing VPN CA."""
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path("/etc/roommate-vpn")
HOST = "admin.roommatefinder.staging"
APP_HOST = "roommatefinder.staging"
DATABASE_HOST = "adminer.db.staging"
MONGO_EXPRESS_HOST = "mongo-express.db.staging"
ADDRESS = "10.77.0.1"


def run(*args):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=30)


def configure():
    os.umask(0o077)
    for name in ("ca.crt", "ca.key"):
        if not (ROOT / name).is_file():
            raise RuntimeError("The existing VPN CA is required")
    if all((ROOT / ("admin." + suffix)).is_file() for suffix in ("key", "csr", "ext", "crt")):
        try:
            run("openssl", "x509", "-in", str(ROOT / "admin.crt"), "-noout",
                "-checkend", str(30 * 86400))
            run("openssl", "verify", "-CAfile", str(ROOT / "ca.crt"),
                "-purpose", "sslserver", "-verify_hostname", HOST, str(ROOT / "admin.crt"))
            run("openssl", "verify", "-CAfile", str(ROOT / "ca.crt"),
                "-purpose", "sslserver", "-verify_hostname", DATABASE_HOST, str(ROOT / "admin.crt"))
            run("openssl", "verify", "-CAfile", str(ROOT / "ca.crt"),
                "-purpose", "sslserver", "-verify_hostname", MONGO_EXPRESS_HOST, str(ROOT / "admin.crt"))
            run("openssl", "verify", "-CAfile", str(ROOT / "ca.crt"),
                "-purpose", "sslserver", "-verify_hostname", APP_HOST, str(ROOT / "admin.crt"))
            run("openssl", "verify", "-CAfile", str(ROOT / "ca.crt"),
                "-verify_ip", ADDRESS, str(ROOT / "admin.crt"))
            return
        except subprocess.CalledProcessError:
            pass
    with tempfile.TemporaryDirectory(dir=ROOT, prefix="admin-tls-") as temporary:
        temp = Path(temporary)
        run("openssl", "req", "-new", "-newkey", "rsa:3072", "-nodes",
            "-subj", "/CN=" + HOST, "-keyout", str(temp / "admin.key"),
            "-out", str(temp / "admin.csr"))
        (temp / "admin.ext").write_text(
            f"subjectAltName=DNS:{HOST},DNS:{APP_HOST},DNS:{DATABASE_HOST},DNS:{MONGO_EXPRESS_HOST},IP:{ADDRESS}\n"
            "basicConstraints=critical,CA:FALSE\n"
            "keyUsage=critical,digitalSignature,keyEncipherment\n"
            "extendedKeyUsage=serverAuth\n")
        run("openssl", "x509", "-req", "-in", str(temp / "admin.csr"),
            "-CA", str(ROOT / "ca.crt"), "-CAkey", str(ROOT / "ca.key"),
            "-set_serial", "0x" + os.urandom(16).hex(), "-days", "397", "-sha256",
            "-extfile", str(temp / "admin.ext"), "-out", str(temp / "admin.crt"))
        run("openssl", "verify", "-CAfile", str(ROOT / "ca.crt"),
            "-purpose", "sslserver", "-verify_hostname", HOST, str(temp / "admin.crt"))
        for suffix in ("key", "csr", "ext", "crt"):
            source = temp / ("admin." + suffix)
            source.chmod(0o600)
            source.replace(ROOT / source.name)
    print("Private administration certificate issued")


if __name__ == "__main__":
    configure()

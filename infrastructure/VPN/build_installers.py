"""Build OS-specific ZIP bundles with server identity and optional single-use token."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent
MSI_VERSION = "1.1.1"
# This official bootstrap revision supports both Intel and Apple Silicon Macs.
# Newer bootstrap revisions removed fresh Intel installations.
HOMEBREW_COMMIT = "88ad1d840fd5b248d578e71900ef80d39f137c21"


def download(url, maximum=30_000_000):
    with urllib.request.urlopen(url, timeout=45) as response:
        data = response.read(maximum + 1)
    if len(data) > maximum:
        raise ValueError("Download exceeds size limit")
    return data


def build(certificate, server, output, token_file=None, cache=None, platform="all"):
    cfg = json.loads(server.read_text())
    output.mkdir(parents=True, exist_ok=True)
    cache = cache or output / "dependencies"
    cache.mkdir(parents=True, exist_ok=True)
    binaries = {}
    hashes = {}
    for arch in (("amd64", "arm64") if platform in ("all", "Windows") else ()):
        path = cache / f"wireguard-{arch}-{MSI_VERSION}.msi"
        if not path.exists():
            path.write_bytes(download(f"https://download.wireguard.com/windows-client/wireguard-{arch}-{MSI_VERSION}.msi"))
        binaries[f"wireguard-{arch}.msi"] = path.read_bytes()
        hashes[arch] = hashlib.sha256(path.read_bytes()).hexdigest()
    if platform in ("all", "macOS"):
        brew_url = f"https://raw.githubusercontent.com/Homebrew/install/{HOMEBREW_COMMIT}/install.sh"
        brew = download(brew_url).decode().rstrip("\n")
    bootstrap = {
        "enrollment_url": "https://" + cfg["endpoint"].rsplit(":", 1)[0] + ":8443/v1/enroll",
        "endpoint": cfg["endpoint"], "server_public_key": cfg["server_public_key"],
        "network": cfg["network"], "allowed_ips": cfg["server_address"] + "/32",
        "windows_msi_sha256": hashes,
    }
    shared = {"bootstrap.json": json.dumps(bootstrap, indent=2).encode(),
              "ca.crt": certificate.read_bytes()}
    if token_file:
        token = token_file.read_text().strip()
        if not re.fullmatch(r"[A-Za-z0-9_-]{43}", token):
            raise ValueError("Invalid token file")
        shared["enrollment.token"] = (token + "\n").encode()
    platforms = {
        "Windows": ["Install-Windows.cmd", "Install-Windows.ps1",
                    "Windows-SplitDns.ps1", "Update-WindowsDns.ps1",
                    "Setup-DeveloperHttps.ps1", "Trust-AdminCertificate.ps1", "Sync-DeveloperPanel.ps1"],
        "macOS": ["Install-macOS.command", "macos-service.sh", "enroll.py", "setup-developer-https.sh", "trust-admin-certificate.sh"],
        "Linux": ["install-linux.sh", "enroll.py", "setup-developer-https.sh", "trust-admin-certificate.sh"],
    }
    for target, files in platforms.items():
        if platform not in ("all", target):
            continue
        contents = dict(shared)
        for name in files:
            contents[name] = (ROOT / "installers" / name).read_bytes()
        if target == "Windows":
            contents.update(binaries)
        if target == "macOS":
            contents["homebrew-bootstrap.sha256"] = hashlib.sha256(brew.encode()).hexdigest().encode()
            contents["homebrew-bootstrap.url"] = brew_url.encode()
        entry = files[0]
        instructions = f"Roommate Finder VPN - {target}\n\nExtract this ZIP before setup.\n"
        instructions += (f"Run: bash {entry}\n" if target == "Linux" else f"Open {entry}.\n")
        instructions += ("This package contains one device invitation. Do not share it.\n" if token_file
                         else "Enter your allowlisted developer email address. Paste the token sent to that inbox.\n"
                         "An available token needs no further approval. If none is available, an administrator must approve a new one.\n")
        instructions += ("Approve administrator access. Setup generates your device key locally.\n"
                         "Connect to PostgreSQL at postgres.db.staging:5432 and MongoDB at mongo.db.staging:27017.\n"
                         "Open https://adminer.db.staging/ or https://mongo-express.db.staging/ for the database panels.\n"
                         "The web panels open directly without a username or password. VPN service permissions still apply.\n"
                         "The staging administration panel requires VPN administration permission.\n"
                         "Native database clients still use database credentials.\n"
                         "Windows uses a bundled, signed WireGuard MSI. Linux uses apt or dnf.\n"
                         "macOS uses Homebrew and may need Apple Command Line Tools.\n"
                         "macOS support follows Homebrew's supported OS and CPU versions.\n"
                         "The VPN and enrollment service run on our server. No external VPN account is needed.\n"
                         "If setup fails, keep the local key and retry the same installer.\n")
        instructions += "Setup configures and trusts local HTTPS at https://admin.roommatefinder.local/.\n"
        instructions += "Local Adminer uses https://adminer.db.local/ when the local stack is running.\n"
        instructions += "Local mongo-express uses https://mongo-express.db.local/; MongoDB clients use mongo.db.local on port 27017.\n"
        instructions += "Local PostgreSQL clients use postgres.db.local on port 55431.\n"
        instructions += "Start the normal local development stack to build and start the local panels automatically.\n"
        instructions += "Local services remain on loopback; staging services require the VPN.\n"
        if target == "Windows":
            instructions += "For an existing VPN, run Update-WindowsDns.ps1 from this ZIP to update DNS, certificate trust, and existing local panel TLS.\n"
        else:
            instructions += "Run this installer again to update an existing VPN without replacing its device identity.\n"
        contents["START-HERE.txt"] = instructions.encode()
        path = output / f"RoommateVPN-{target}.zip"
        with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for name, data in contents.items():
                info = zipfile.ZipInfo("RoommateVPN/" + name)
                info.create_system = 3
                info.external_attr = (0o100700 if name.endswith((".sh", ".command")) else 0o100600) << 16
                info.compress_type = zipfile.ZIP_DEFLATED
                archive.writestr(info, data)
        print(f"Built {path.name}")
    manifest = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in output.glob("*.zip")}
    (output / "SHA256SUMS.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--certificate", required=True, type=Path)
    parser.add_argument("--server-settings", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--token-file", type=Path)
    parser.add_argument("--cache", type=Path)
    parser.add_argument("--platform", choices=("all", "Windows", "macOS", "Linux"), default="all")
    args = parser.parse_args()
    build(args.certificate, args.server_settings, args.output, args.token_file, args.cache, args.platform)

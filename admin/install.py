"""Install the public enrollment assets and the private nginx administration panel."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parent


def public_bundle(path):
    """Reject personalized bundles and unexpected files before public distribution."""
    common = {"bootstrap.json", "ca.crt", "START-HERE.txt"}
    platform = path.stem.removeprefix("RoommateVPN-")
    expected = {
        "Windows": {"Install-Windows.cmd", "Install-Windows.ps1", "Windows-SplitDns.ps1",
                    "Update-WindowsDns.ps1", "Setup-DeveloperHttps.ps1", "Trust-AdminCertificate.ps1", "Sync-DeveloperPanel.ps1",
                    "wireguard-amd64.msi", "wireguard-arm64.msi"},
        "macOS": {"Install-macOS.command", "macos-service.sh", "enroll.py", "homebrew-bootstrap.sha256", "homebrew-bootstrap.url", "setup-developer-https.sh", "trust-admin-certificate.sh"},
        "Linux": {"install-linux.sh", "enroll.py", "setup-developer-https.sh", "trust-admin-certificate.sh"},
    }
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        if set(names) != {"RoommateVPN/" + name for name in common | expected[platform]} or len(names) != len(set(names)):
            raise ValueError("Only generic installer bundles can be published")
        bootstrap = json.loads(archive.read("RoommateVPN/bootstrap.json"))
        if set(bootstrap) != {"enrollment_url", "endpoint", "server_public_key", "network", "allowed_ips", "windows_msi_sha256"}:
            raise ValueError("Unexpected bootstrap fields")


def install(installers):
    if ROOT != Path("/opt/roommate-finder/admin"):
        raise SystemExit("Copy admin to /opt/roommate-finder/admin before installation")
    # Publish only platforms with a completed native installation check.
    bundles = [installers / "RoommateVPN-Windows.zip"]
    for bundle in bundles:
        public_bundle(bundle)
    for directory in (ROOT, ROOT / "panel", ROOT / "enrollment"):
        directory.chmod(0o755)
        for asset in directory.iterdir():
            if asset.is_file():
                asset.chmod(0o644)
    downloads = Path("/var/www/roommate-admin-downloads")
    downloads.mkdir(mode=0o755, exist_ok=True)
    hashes = {}
    for bundle in bundles:
        target = downloads / bundle.name
        shutil.copyfile(bundle, target)
        target.chmod(0o644)
        hashes[bundle.name] = hashlib.sha256(target.read_bytes()).hexdigest()
    manifest = downloads / "SHA256SUMS.json"
    manifest.write_text(json.dumps(hashes, indent=2) + "\n")
    manifest.chmod(0o644)
    changes = {
        Path("/etc/nginx/snippets/roommate-admin-public.conf"): ROOT / "nginx/public.conf",
        Path("/etc/nginx/conf.d/roommate-admin.conf"): ROOT / "nginx/private.conf",
        Path("/etc/nginx/conf.d/roommate-landing.conf"): ROOT.parent / "infrastructure/LandingPage/nginx.conf",
    }
    previous = {path: path.read_bytes() if path.exists() else None for path in changes}
    try:
        for target, source in changes.items():
            shutil.copyfile(source, target)
            target.chmod(0o644)
        subprocess.run(["nginx", "-t"], check=True, timeout=15)
        subprocess.run(["systemctl", "reload", "nginx"], check=True, timeout=20)
    except Exception:
        for path, content in previous.items():
            if content is None:
                path.unlink(missing_ok=True)
            else:
                path.write_bytes(content)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--installers", required=True, type=Path)
    install(parser.parse_args().installers)

"""Install a pinned, checksum-verified Gitleaks binary and repository hooks."""

import argparse
import hashlib
import io
import os
from pathlib import Path
import platform
import subprocess
import sys
import tarfile
import urllib.request
import zipfile

VERSION = "8.30.1"
CHECKSUMS = {
    "darwin_arm64.tar.gz": "b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5",
    "darwin_x64.tar.gz": "dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709",
    "linux_arm64.tar.gz": "e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080",
    "linux_x64.tar.gz": "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb",
    "windows_arm64.zip": "b95f5e4f5c425cedca7ee203d9afd29597e692c4924a12ed42f970537c72cc0f",
    "windows_x64.zip": "d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e",
}
ROOT = Path(__file__).resolve().parents[2]


def tool_path(root=ROOT):
    name = "gitleaks.exe" if os.name == "nt" else "gitleaks"
    return root / ".secrets/security-tools" / f"gitleaks-{VERSION}" / name


def install_scanner():
    system = platform.system().lower()
    machine = platform.machine().lower()
    arch = {"amd64": "x64", "x86_64": "x64", "aarch64": "arm64"}.get(machine, machine)
    suffix = f"{system}_{arch}.{'zip' if system == 'windows' else 'tar.gz'}"
    if suffix not in CHECKSUMS:
        raise RuntimeError(f"Unsupported Gitleaks platform: {system}/{machine}")
    name = f"gitleaks_{VERSION}_{suffix}"
    destination = tool_path()
    destination.parent.mkdir(parents=True, exist_ok=True)
    archive = destination.parent / name
    if not archive.exists():
        url = f"https://github.com/gitleaks/gitleaks/releases/download/v{VERSION}/{name}"
        with urllib.request.urlopen(url, timeout=30) as response:
            data = response.read(40 * 1024 * 1024 + 1)
        if len(data) > 40 * 1024 * 1024:
            raise RuntimeError("Gitleaks download exceeds the size limit.")
        archive.write_bytes(data)
    data = archive.read_bytes()
    if hashlib.sha256(data).hexdigest() != CHECKSUMS[suffix]:
        raise RuntimeError(f"Checksum mismatch. Remove {archive} and run the installer again.")
    if suffix.endswith(".zip"):
        with zipfile.ZipFile(io.BytesIO(data)) as bundle:
            binary = bundle.read(destination.name)
    else:
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as bundle:
            member = bundle.extractfile(destination.name)
            if member is None:
                raise RuntimeError("Gitleaks archive does not contain the binary.")
            binary = member.read()
    destination.write_bytes(binary)
    destination.chmod(0o755)
    subprocess.run([str(destination), "version"], check=True, timeout=10)


def install_hooks():
    git = ["git", "-C", str(ROOT)]
    current = subprocess.run(
        [*git, "config", "--get", "core.hooksPath"], capture_output=True, text=True, timeout=10
    )
    if current.returncode not in (0, 1):
        raise RuntimeError("Cannot read the Git hook configuration.")
    if current.stdout.strip() not in ("", ".githooks"):
        raise RuntimeError("Another hooksPath is active. Integrate the security hooks before replacing it.")
    if not current.stdout.strip():
        for name in ("pre-commit", "pre-push"):
            old_hook = subprocess.check_output(
                [*git, "rev-parse", "--git-path", f"hooks/{name}"], text=True, timeout=10
            ).strip()
            if (ROOT / old_hook).is_file():
                raise RuntimeError(f"An existing {name} hook requires manual integration.")
    for name in ("pre-commit", "pre-push"):
        (ROOT / ".githooks" / name).chmod(0o755)
    subprocess.run([*git, "config", "--local", "core.hooksPath", ".githooks"], check=True, timeout=10)
    print("Enabled the repository pre-commit and pre-push secret checks.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-hooks", action="store_true", help="Install only the scanner, for CI.")
    args = parser.parse_args()
    install_scanner()
    if not args.no_hooks:
        install_hooks()


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, subprocess.SubprocessError) as error:
        print(f"Security setup failed: {error}", file=sys.stderr)
        sys.exit(2)

"""Set up a cloned Roommate Finder workspace for local development."""

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import sysconfig
import tarfile
import tempfile
import urllib.request


ROOT = Path(__file__).resolve().parent
REGISTRY = "https://registry.npmjs.org"


def run(command, *, cwd=ROOT, capture=False, timeout=1200):
    result = subprocess.run(command, cwd=cwd, check=True, timeout=timeout, text=True,
                            stdout=subprocess.PIPE if capture else None)
    return result.stdout.strip() if capture else None


def tool_version(name, cwd):
    executable = shutil.which(name)
    if executable:
        try:
            output = subprocess.check_output([executable, "--version"], cwd=cwd, text=True,
                                             stderr=subprocess.DEVNULL, timeout=30)
        except (OSError, subprocess.CalledProcessError):
            return None
        match = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", output.strip())
        if match:
            return tuple(map(int, match.groups()))
    return None


def required_versions():
    manifest = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    node = re.fullmatch(r">=(\d+)\.(\d+)\.(\d+)", manifest["engines"]["node"])
    pnpm = re.fullmatch(r"pnpm@(\d+)\.(\d+)\.(\d+)", manifest["packageManager"])
    if not node or not pnpm:
        raise ValueError("Expected a minimum Node.js version and an exact pnpm version in package.json.")
    return tuple(map(int, node.groups())), tuple(map(int, pnpm.groups()))


def pnpm_home():
    if os.environ.get("PNPM_HOME"):
        return Path(os.environ["PNPM_HOME"])
    if sys.platform == "win32":
        return Path(os.environ["LOCALAPPDATA"]) / "pnpm"
    if os.environ.get("XDG_DATA_HOME"):
        return Path(os.environ["XDG_DATA_HOME"]) / "pnpm"
    if sys.platform == "darwin":
        return Path.home() / "Library/pnpm"
    return Path.home() / ".local/share/pnpm"


def install_pnpm(version, temporary):
    arch = {"amd64": "x64", "x86_64": "x64", "arm64": "arm64", "aarch64": "arm64"}.get(
        platform.machine().lower())
    if sys.platform not in ("win32", "darwin", "linux") or not arch:
        raise RuntimeError(f"Install pnpm {version} for {sys.platform}/{platform.machine()} and rerun setup.")
    target = f"{sys.platform}-{arch}"
    if sys.platform == "linux" and "musl" in (sysconfig.get_config_var("MULTIARCH") or platform.libc_ver()[0]):
        target += "-musl"
    package = f"@pnpm/exe.{target}"
    # Read pnpm's generated resolution entry before pnpm or a YAML library is available.
    lockfile = (ROOT / "pnpm-lock.yaml").read_text(encoding="utf-8")
    entry = re.escape(f"  '{package}@{version}':")
    checksum = re.search(rf"^{entry}\n    resolution: \{{integrity: (sha512-[A-Za-z0-9+/=]+)\}}$", lockfile, re.M)
    if not checksum:
        raise ValueError(f"Missing SHA-512 for {package}@{version} in pnpm-lock.yaml.")
    url = f"{REGISTRY}/{package}/-/exe.{target}-{version}.tgz"
    archive = temporary / "pnpm.tgz"
    digest = hashlib.sha512()
    with urllib.request.urlopen(url, timeout=60) as response, archive.open("wb") as output:
        for block in iter(lambda: response.read(1024 * 1024), b""):
            output.write(block)
            digest.update(block)
    if checksum[1] != "sha512-" + base64.b64encode(digest.digest()).decode("ascii"):
        raise ValueError("The downloaded pnpm archive failed its SHA-512 check.")

    binary = temporary / ("pnpm.exe" if sys.platform == "win32" else "pnpm")
    with tarfile.open(archive, "r:gz") as bundle:
        member = bundle.getmember("package/" + binary.name)
        if not member.isfile():
            raise ValueError("Expected a regular pnpm executable in the archive.")
        with bundle.extractfile(member) as source, binary.open("wb") as output:
            shutil.copyfileobj(source, output)
    binary.chmod(0o755)
    run([str(binary), "pm", "setup", "--force"], cwd=temporary)


def use_pnpm_bin():
    directory = pnpm_home() / "bin"
    os.environ["PATH"] = str(directory) + os.pathsep + os.environ.get("PATH", "")
    print(f"Open a new terminal after setup. If it still selects an older tool, put {directory} first on PATH.",
          flush=True)


def ensure_javascript(temporary):
    minimum_node, wanted_pnpm = required_versions()
    version = ".".join(map(str, wanted_pnpm))
    # Probe outside the checkout so a package-manager shim cannot mask its version with the project's pin.
    installed_pnpm = tool_version("pnpm", temporary)
    if installed_pnpm != wanted_pnpm:
        print(f"Installing pnpm {version} for this user...", flush=True)
        install_pnpm(version, temporary)
        use_pnpm_bin()
        if tool_version("pnpm", temporary) != wanted_pnpm:
            raise RuntimeError(f"Could not find pnpm {version} after installation. Check PNPM_HOME and PATH.")
    pnpm = shutil.which("pnpm")
    node = tool_version("node", temporary)
    if not node or node < minimum_node or not tool_version("npm", temporary):
        if installed_pnpm == wanted_pnpm:
            run([pnpm, "pm", "setup", "--force"], cwd=temporary)
            use_pnpm_bin()
            node = tool_version("node", temporary)
        if not node or node < minimum_node:
            print(f"Installing Node.js {minimum_node[0]}.x for this user...", flush=True)
            run([pnpm, "runtime", "set", "node", str(minimum_node[0]), "--global"], cwd=temporary)
            if (tool_version("node", temporary) or ()) < minimum_node:
                raise RuntimeError("Node.js still does not meet the version required by package.json.")
        # pnpm-managed Node distributions omit npm. Several workspace test scripts use it.
        if not tool_version("npm", temporary):
            run([pnpm, "add", "--global", "npm@11"], cwd=temporary)
            if not tool_version("npm", temporary):
                raise RuntimeError("Could not find npm after installation. Check the pnpm global bin directory.")
    return pnpm


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--yes", action="store_true", help="Accept the Docker installation prompt.")
    args = parser.parse_args()
    if sys.version_info < (3, 10):
        raise RuntimeError("Use Python 3.10 or later to run setup.py.")
    if not shutil.which("git"):
        raise RuntimeError("Install Git and rerun setup.py from a clone.")
    if Path(run(["git", "rev-parse", "--show-toplevel"], capture=True, timeout=10)).resolve() != ROOT:
        raise RuntimeError("Run setup.py from a Roommate Finder Git clone.")
    with tempfile.TemporaryDirectory(prefix="roommate-setup-") as directory:
        pnpm = ensure_javascript(Path(directory))
    docker_setup = [sys.executable, str(ROOT / "infrastructure/Development/setup_docker.py")]
    run([*docker_setup, "--yes"] if args.yes else docker_setup)
    run([sys.executable, str(ROOT / "tools/security/install.py")])
    print("Installing workspace dependencies from pnpm-lock.yaml...", flush=True)
    run([pnpm, "install", "--frozen-lockfile"])
    print("Setup complete. Start Docker with Linux containers, then run pnpm build and pnpm dev.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, KeyError, ValueError, RuntimeError, tarfile.TarError, subprocess.SubprocessError) as error:
        sys.exit(f"Developer setup failed: {error}")

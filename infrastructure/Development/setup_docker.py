"""Check Docker and Compose, or install Docker with explicit permission."""

import argparse
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request


INSTALL_URL = "https://get.docker.com"
INSTALL_GUIDE = "https://docs.docker.com/engine/install/"


def run_command(command, *, timeout=30, capture=False):
    """Run an argument list without a shell and report bounded failures."""
    try:
        result = subprocess.run(
            command, check=False, timeout=timeout, text=True,
            capture_output=capture,
        )
    except subprocess.TimeoutExpired as error:
        raise RuntimeError(
            f"Command exceeded {timeout} seconds: {command[0]}. "
            "Check its status before retrying."
        ) from error
    except OSError as error:
        raise RuntimeError(f"Cannot run {command[0]}: {error}") from error
    if result.returncode:
        detail = (result.stderr or result.stdout or "").strip() if capture else ""
        raise RuntimeError(
            f"Command failed with exit code {result.returncode}: {command[0]}"
            + (f"\n{detail}" if detail else "")
        )
    return (result.stdout or "").strip()


def find_docker():
    executable = shutil.which("docker")
    if executable:
        return executable
    candidates = []
    if platform.system() == "Windows":
        for variable, suffix in (
            ("ProgramFiles", "Docker/Docker/resources/bin/docker.exe"),
            ("LOCALAPPDATA", "Programs/DockerDesktop/resources/bin/docker.exe"),
        ):
            if os.environ.get(variable):
                candidates.append(Path(os.environ[variable]) / suffix)
    elif platform.system() == "Darwin":
        candidates = [
            Path("/Applications/Docker.app/Contents/Resources/bin/docker"),
            Path.home() / ".docker/bin/docker",
        ]
    else:
        candidates = [Path("/usr/bin/docker"), Path("/usr/local/bin/docker")]
    return next((str(path) for path in candidates if path.is_file()), None)


def linux_distribution():
    release = Path("/etc/os-release")
    if release.is_file():
        for line in release.read_text(encoding="utf-8").splitlines():
            if line.startswith("ID="):
                return line[3:].strip().strip("\"'")
    return "unknown"


def installation_plan():
    """Resolve prerequisites without downloads or machine changes."""
    system = platform.system()
    if system == "Windows":
        winget = shutil.which("winget")
        if not winget:
            raise RuntimeError(
                "Install Microsoft's App Installer (WinGet), then rerun this script. "
                "Alternatively, install Docker Desktop from https://docs.docker.com/desktop/setup/install/windows-install/"
            )
        return "WinGet: install Docker.DockerDesktop (including package agreements)", [
            winget, "install", "--id", "Docker.DockerDesktop", "--exact",
            "--source", "winget", "--accept-package-agreements",
            "--accept-source-agreements", "--disable-interactivity",
        ]
    if system == "Darwin":
        brew = shutil.which("brew")
        if not brew:
            brew = next((str(path) for path in (
                Path("/opt/homebrew/bin/brew"), Path("/usr/local/bin/brew")
            ) if path.is_file()), None)
        if not brew:
            raise RuntimeError(
                "Install Homebrew from https://brew.sh, then rerun this script. "
                "Alternatively, install Docker Desktop from https://docs.docker.com/desktop/setup/install/mac-install/"
            )
        return "Homebrew: install the docker-desktop cask", [
            brew, "install", "--cask", "docker-desktop",
        ]
    if system == "Linux":
        distribution = linux_distribution()
        if distribution not in {"ubuntu", "debian", "fedora", "centos", "rhel"}:
            raise RuntimeError(
                f"Automatic installation is not configured for {distribution}. "
                f"Install Docker Engine and the Compose plugin: {INSTALL_GUIDE}"
            )
        shell = shutil.which("sh")
        if not shell:
            raise RuntimeError("The Docker Linux installer requires sh.")
        command = [shell]
        if os.geteuid() != 0:
            sudo = shutil.which("sudo")
            if not sudo:
                raise RuntimeError("The Docker Linux installer requires root or sudo.")
            command.insert(0, sudo)
        return (
            f"Download {INSTALL_URL} and run it as root to install Docker Engine "
            "and Compose. It adds Docker's package repository and can start its system service",
            command,
        )
    raise RuntimeError(f"Unsupported operating system: {system}. See {INSTALL_GUIDE}")


def install_docker(assume_yes=False):
    description, command = installation_plan()
    print(f"Docker is missing. Installation plan: {description}.", flush=True)
    print("Installation can request administrator permission or a sudo password.")
    if not assume_yes:
        try:
            answer = input("Install Docker now? [y/N] ").strip().lower()
        except EOFError:
            answer = ""
        if answer not in {"y", "yes"}:
            raise RuntimeError("Installation cancelled. Use --yes to grant installation permission without this prompt.")
    if platform.system() == "Linux":
        # Download only after consent. Do not pipe network content into a shell.
        with tempfile.TemporaryDirectory(prefix="roommate-docker-") as directory:
            installer = Path(directory) / "get-docker.sh"
            try:
                with urllib.request.urlopen(INSTALL_URL, timeout=30) as response:
                    installer.write_bytes(response.read())
            except OSError as error:
                raise RuntimeError(f"Could not download {INSTALL_URL}: {error}") from error
            run_command([*command, str(installer)], timeout=1200)
    else:
        run_command(command, timeout=1200)
    print("Installation finished. Docker Desktop can require first-run setup or a restart.")


def ensure_docker(*, assume_yes=False, check_only=False):
    docker = find_docker()
    if not docker:
        if check_only:
            raise RuntimeError("Docker is not installed. Run setup_docker.py to install it.")
        install_docker(assume_yes)
        docker = find_docker()
        if not docker:
            raise RuntimeError(
                "The installer completed, but Docker was not found. "
                "Finish installation, reopen your terminal, and rerun this script."
            )
    run_command([docker, "--version"], capture=True)
    try:
        version = run_command([docker, "compose", "version", "--short"], capture=True)
    except RuntimeError as error:
        raise RuntimeError(
            "Docker is installed, but the Compose plugin is unavailable. "
            "Finish Docker Desktop setup or install the Docker Compose plugin.\n"
            "https://docs.docker.com/compose/install/\n" + str(error)
        ) from error
    match = re.search(r"(\d+)\.(\d+)(?:\.(\d+))?", version)
    if not match or tuple(map(int, match.groups(default="0"))) < (2, 20, 3):
        raise RuntimeError("Docker Compose 2.20.3 or later is required. Update your Compose plugin or Docker Desktop.")
    return docker


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    permission = parser.add_mutually_exclusive_group()
    permission.add_argument("-y", "--yes", action="store_true", help="Permit Docker installation without the confirmation prompt.")
    permission.add_argument("--check", action="store_true", help="Check Docker and Compose without installing anything.")
    args = parser.parse_args(argv)
    try:
        docker = ensure_docker(assume_yes=args.yes, check_only=args.check)
    except RuntimeError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nCancelled.", file=sys.stderr)
        return 130
    print(f"Docker and Compose are installed: {docker}")
    print("This check does not require a running engine. Start Docker before starting the databases.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

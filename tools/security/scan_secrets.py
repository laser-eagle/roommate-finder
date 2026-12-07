"""Scan the exact Git index, commit-eligible working files, or Git history."""

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tempfile

from install import ROOT, tool_path

PRIVATE_DIRECTORIES = {".ssh", ".aws", ".gnupg", ".secrets", ".terraform"}
PRIVATE_EXTENSIONS = {".pem", ".ppk", ".key", ".p12", ".pfx", ".jks", ".keystore", ".tfstate", ".tfvars"}
PRIVATE_NAMES = {"id_rsa", "id_dsa", "id_ecdsa", "id_ed25519", ".netrc", "_netrc", ".pypirc", ".npmrc"}
TEMPLATES = {".env.example", ".env.sample", ".env.template"}
CONFIG = ROOT / ".gitleaks.toml"
LOCATION_RELEASE = Path("services/web/public/locations/2026-11-18.0")
LOCATION_REVIEWS = Path(__file__).with_name("reviewed-location-shards.sha256")


def git(*args, root=ROOT, data=None):
    result = subprocess.run(
        ["git", "-C", str(root), *args], input=data, capture_output=True, timeout=30
    )
    if result.returncode:
        # Git errors can contain source lines or credential-bearing URLs.
        raise RuntimeError("Git could not read the repository. Check ownership and repository access.")
    return result.stdout


def blocked_path(name):
    path = PurePosixPath(name.lower())
    if PRIVATE_DIRECTORIES.intersection(path.parts):
        return True
    if path.name in PRIVATE_NAMES or path.suffix in PRIVATE_EXTENSIONS:
        return True
    if path.name.startswith(".env") and path.name not in TEMPLATES:
        return True
    if re.search(r"\.tfstate(?:\.|$)|\.tfvars\.json$", path.name):
        return True
    return name.lower().startswith("infrastructure/development/_provisioning/local/")


def index_entries(root):
    entries = []
    for row in git("ls-files", "--stage", "-z", root=root).split(b"\0"):
        if not row:
            continue
        metadata, raw_name = row.split(b"\t", 1)
        mode, oid, stage = metadata.split()
        if stage != b"0":
            raise RuntimeError("Resolve Git conflicts before the secret scan.")
        if mode == b"160000":
            raise RuntimeError("Submodules require a separate secret scan.")
        entries.append((os.fsdecode(raw_name), oid.decode()))
    return entries


def index_contents(entries, root):
    if not entries:
        return []
    data = git("cat-file", "--batch", root=root, data="".join(f"{oid}\n" for _, oid in entries).encode())
    offset = 0
    contents = []
    for name, _ in entries:
        end = data.index(b"\n", offset)
        size = int(data[offset:end].split()[-1])
        offset = end + 1
        contents.append((name, data[offset:offset + size]))
        offset += size + 1
    return contents


def working_contents(root):
    names = git("ls-files", "--cached", "--others", "--exclude-standard", "-z", root=root).split(b"\0")
    contents = []
    for name in sorted(set(names)):
        if not name:
            continue
        relative = os.fsdecode(name)
        source = root / relative
        if source.is_symlink():
            contents.append((relative, os.fsencode(os.readlink(source))))
        elif source.is_file():
            contents.append((relative, source.read_bytes()))
    return contents


def snapshot_config(snapshot):
    catalog = snapshot / LOCATION_RELEASE
    if not catalog.is_dir():
        return CONFIG

    names = []
    for line in LOCATION_REVIEWS.read_text(encoding="ascii").splitlines():
        digest, name = line.split()
        if not re.fullmatch(r"(?:cities|prefixes)-[0-9]+\.gz", name):
            raise ValueError("Invalid shard name in the location review.")
        shard = catalog / name
        if shard.is_file() and hashlib.sha256(shard.read_bytes()).hexdigest() == digest:
            names.append(re.escape(name))
    if not names:
        return CONFIG

    # Gitleaks can report snapshot files with native or slash-separated paths.
    def path_pattern(path):
        return r"[/\\]".join(re.escape(part) for part in path.as_posix().split("/"))

    path = rf"^(?:{path_pattern(snapshot)}[/\\])?{path_pattern(LOCATION_RELEASE)}[/\\](?:{'|'.join(names)})$"
    uuid_prefix = r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-"
    # One Gitleaks read boundary ends inside the final ID for a "kapi" lookup.
    matches = [rf'^[^"\r\n]+","{uuid_prefix}[0-9a-f]{{12}}"$', rf'^kapi","{uuid_prefix}[0-9a-f]{{11}}$']
    config = snapshot.parent / "reviewed-locations.toml"
    config.write_text(
        CONFIG.read_text(encoding="utf-8") + '\n[[allowlists]]\n'
        'description = "Reviewed Overture lookup names followed by location IDs"\n'
        'targetRules = ["generic-api-key"]\ncondition = "AND"\nregexTarget = "match"\n'
        + f"paths = [{json.dumps(path)}]\nregexes = {json.dumps(matches)}\n",
        encoding="utf-8",
    )
    return config


def run_scan(mode, root=ROOT, scanner=None):
    scanner = scanner or tool_path()
    if not scanner.is_file():
        raise RuntimeError("Gitleaks is missing. Run python tools/security/install.py before committing.")
    contents = []
    if mode == "staged":
        contents = index_contents(index_entries(root), root)
    elif mode == "worktree":
        contents = working_contents(root)
    violations = [name for name, _ in contents if blocked_path(name)]
    for name in violations:
        print(f"Blocked credential file: {name}")
    if violations:
        return 1
    # A private temporary folder prevents exported index contents from becoming
    # commit candidates. No secret text is printed, even on scanner errors.
    with tempfile.TemporaryDirectory(prefix="roommate-secret-scan-") as temporary:
        temp = Path(temporary)
        snapshot = temp / "snapshot"
        snapshot.mkdir()
        report = temp / "report.json"
        if mode == "history":
            command = ["git", str(root), "--log-opts=--all --reflog --full-history"]
        else:
            for name, data in contents:
                destination = snapshot / name
                if not destination.resolve().is_relative_to(snapshot):
                    raise RuntimeError("Unsafe Git path in the secret scan.")
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(data)
            command = ["dir", str(snapshot)]
        command += [
            "--config", str(CONFIG if mode == "history" else snapshot_config(snapshot)),
            "--ignore-gitleaks-allow", "--gitleaks-ignore-path", str(temp / "no-ignores"),
            "--redact=100", "--no-banner", "--no-color", "--log-level", "error",
            "--max-archive-depth", "3", "--timeout", "60",
            "--report-format", "json", "--report-path", str(report),
        ]
        result = subprocess.run([str(scanner), *command], capture_output=True, timeout=70)
        if result.returncode not in (0, 1) or not report.is_file():
            raise RuntimeError("The secret scan failed. No commit or push is allowed until the scan succeeds.")
        findings = json.loads(report.read_text(encoding="utf-8")) or []
        for finding in findings:
            name = finding["File"].replace(str(snapshot), "").replace(snapshot.as_posix(), "").lstrip("/\\")
            commit = finding.get("Commit", "")[:12]
            print(f"Secret detected: {name}:{finding['StartLine']} ({finding['RuleID']}) {commit}".rstrip())
        if findings or result.returncode:
            return 1
    print(f"Secret scan passed ({mode}).")
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("staged", "worktree", "history"), nargs="?", default="staged")
    args = parser.parse_args()
    return run_scan(args.mode)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError):
        print("Secret check failed. Check Git access and run python tools/security/install.py.", file=sys.stderr)
        sys.exit(2)

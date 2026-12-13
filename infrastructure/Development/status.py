"""Report container state and health for all three local databases."""

import argparse
import json
import sys

from setup_docker import ensure_docker, run_command
from start import ROOT, SERVICES, project_arguments


def parse_containers(output):
    """Accept Compose versions that emit JSON arrays or JSON Lines."""
    if not output.strip():
        return []
    try:
        try:
            records = json.loads(output)
        except json.JSONDecodeError:
            records = [json.loads(line) for line in output.splitlines() if line.strip()]
        if isinstance(records, dict):
            records = [records]
        if not isinstance(records, list) or any(not isinstance(item, dict) for item in records):
            raise ValueError("Expected container objects.")
        for item in records:
            if not isinstance(item.get("State"), str) or not item["State"]:
                raise ValueError("Missing container state.")
            if not isinstance(item.get("Name"), str) or not item["Name"]:
                raise ValueError("Missing container name.")
            if item.get("Health") is not None and not isinstance(item["Health"], str):
                raise ValueError("Invalid container health.")
        return records
    except ValueError as error:
        raise RuntimeError(f"Could not read Docker Compose status: {error}") from error


def status_row(service, *, container="-", state="unknown", health="unknown", error=None):
    return {"service": service, "container": container, "state": state, "health": health, "error": error}


def collect_status(root):
    try:
        docker = ensure_docker(check_only=True)
    except RuntimeError as error:
        return [status_row(service, error=str(error)) for service in SERVICES]
    rows = []
    for service in SERVICES:
        try:
            _, arguments = project_arguments(root, services=(service,))[0]
            output = run_command([
                docker, *arguments, "ps", "--all", "--format", "json",
                "--orphans=false",
            ], capture=True)
            containers = parse_containers(output)
            if not containers:
                rows.append(status_row(service, state="not created", health="-"))
            for container in containers:
                state = container["State"]
                health = (container.get("Health") or "not reported") if state == "running" else "-"
                rows.append(status_row(
                    service, container=container["Name"], state=state, health=health,
                ))
        except RuntimeError as error:
            rows.append(status_row(service, error=str(error)))
    return rows


def print_table(rows):
    columns = ("service", "container", "state", "health")
    widths = {key: max(len(key), *(len(row[key]) for row in rows)) for key in columns}
    print("  ".join(key.upper().ljust(widths[key]) for key in columns))
    print("  ".join("-" * widths[key] for key in columns))
    for row in rows:
        print("  ".join(row[key].ljust(widths[key]) for key in columns))
        if row["error"]:
            print(f"{row['service']}: {row['error']}", file=sys.stderr)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true", help="Print a JSON array instead of a table.")
    args = parser.parse_args(argv)
    try:
        rows = collect_status(ROOT)
        if args.json:
            print(json.dumps(rows, indent=2))
        else:
            print_table(rows)
        return 0 if all(
            row["state"] == "running" and row["health"] == "healthy" and not row["error"]
            for row in rows
        ) else 1
    except KeyboardInterrupt:
        print("\nStatus check cancelled.", file=sys.stderr)
        return 130


if __name__ == "__main__":
    sys.exit(main())

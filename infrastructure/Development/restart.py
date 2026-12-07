"""Restart all three local databases while retaining their containers and data."""

import argparse
import sys

from setup_docker import ensure_docker, run_command
from start import DATABASE_SERVICES, ROOT, project_arguments, wait_timeout


def restart_services(root, *, timeout=30):
    projects = project_arguments(root)
    docker = ensure_docker(check_only=True)
    # Check every project before restarting any containers.
    for service, arguments in projects:
        containers = run_command([
            docker, *arguments, "ps", "--all", "--quiet", "--orphans=false", *DATABASE_SERVICES[service],
        ], capture=True)
        if not containers.strip():
            raise RuntimeError(
                f"No existing container for {service}. Run start.py first. "
                "No services were restarted by this script."
            )

    failures = []
    for service, arguments in projects:
        print(f"Restarting {service}...", flush=True)
        try:
            run_command([
                docker, *arguments, "restart", "--timeout", str(timeout), *DATABASE_SERVICES[service],
            ], timeout=timeout + 30)
        except RuntimeError as error:
            failures.append(service)
            print(f"Could not restart {service}: {error}", file=sys.stderr)
    if failures:
        raise RuntimeError(
            f"Failed to restart: {', '.join(failures)}. "
            "Check Docker engine access and the Compose output, then retry."
        )
    print("MongoDB, Neo4j, and PostgreSQL were restarted. Containers and data volumes are retained.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--timeout", type=wait_timeout, default=30, metavar="SECONDS",
        help="Shutdown grace period per service (1-3600, default: 30).",
    )
    args = parser.parse_args(argv)
    try:
        restart_services(ROOT, timeout=args.timeout)
    except RuntimeError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nCancelled. Some services may not have restarted. Data volumes are retained.", file=sys.stderr)
        return 130
    return 0


if __name__ == "__main__":
    sys.exit(main())

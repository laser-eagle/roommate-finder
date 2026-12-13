"""Stop all three local databases while retaining their containers and data."""

import argparse
import sys

from setup_docker import ensure_docker, run_command
from start import DATABASE_SERVICES, ROOT, project_arguments, wait_timeout


def stop_services(root, *, timeout=30):
    projects = project_arguments(root)
    docker = ensure_docker(check_only=True)
    failures = []
    for service, arguments in projects:
        print(f"Stopping {service}...", flush=True)
        try:
            run_command([
                docker, *arguments, "stop", "--timeout", str(timeout), *DATABASE_SERVICES[service],
            ], timeout=timeout + 30)
        except RuntimeError as error:
            failures.append(service)
            print(f"Could not stop {service}: {error}", file=sys.stderr)
    if failures:
        raise RuntimeError(
            f"Failed to stop: {', '.join(failures)}. "
            "Check Docker engine access and the Compose output, then retry."
        )
    print("MongoDB, Neo4j, and PostgreSQL are stopped. Containers and data volumes are retained.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--timeout", type=wait_timeout, default=30, metavar="SECONDS",
        help="Shutdown grace period per service (1-3600, default: 30).",
    )
    args = parser.parse_args(argv)
    try:
        stop_services(ROOT, timeout=args.timeout)
    except RuntimeError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nCancelled. Some services can still be running. Data volumes are retained.", file=sys.stderr)
        return 130
    return 0


if __name__ == "__main__":
    sys.exit(main())

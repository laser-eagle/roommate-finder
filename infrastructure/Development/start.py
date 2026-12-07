"""Start the local databases and admin panels from any working directory."""

import argparse
from pathlib import Path
import sys

from setup_docker import ensure_docker, run_command


ROOT = Path(__file__).resolve().parent
DATABASE_SERVICES = {
    "MongoDB": ("mongodb", "mongo-express"),
    "Neo4J": ("neo4j",),
    "PostGreSQL": ("postgresql", "adminer"),
}
SERVICES = tuple(DATABASE_SERVICES)


def wait_timeout(value):
    try:
        seconds = int(value)
    except ValueError as error:
        raise argparse.ArgumentTypeError("Use a whole number of seconds.") from error
    if not 1 <= seconds <= 3600:
        raise argparse.ArgumentTypeError("Use a timeout between 1 and 3600 seconds.")
    return seconds


def project_arguments(root, services=SERVICES):
    projects = []
    for service in services:
        directory = root / service
        compose = directory / "compose.yaml"
        environment = directory / ".env"
        if not compose.is_file():
            raise RuntimeError(f"Missing Compose file: {compose}")
        if not environment.is_file():
            raise RuntimeError(
                f"Missing {environment}. Copy that folder's .env.example to .env and set its password."
            )
        projects.append((service, [
            "compose", "--project-name", "roommate_finder", "--project-directory", str(directory),
            "--env-file", str(environment), "--env-file", str(root / "compose.local.env"), "-f", str(compose),
        ]))
    return projects


def start_services(root, *, assume_yes=False, timeout=180):
    projects = project_arguments(root)
    docker = ensure_docker(assume_yes=assume_yes)
    for service, arguments in projects:
        print(f"Checking {service}...", flush=True)
        try:
            run_command([docker, *arguments, "config", "--quiet"])
        except RuntimeError as error:
            raise RuntimeError(
                f"Configuration check failed for {service}. No services were started by this script.\n{error}"
            ) from error
    try:
        engine_type = run_command([docker, "info", "--format", "{{.OSType}}"], timeout=15, capture=True)
    except RuntimeError as error:
        raise RuntimeError(
            "Cannot access the Docker engine. Start Docker Desktop or the Docker service. "
            "On Linux, check your Docker socket permissions or rootless setup.\n" + str(error)
        ) from error
    if engine_type != "linux":
        raise RuntimeError("These databases require Linux containers. Switch Docker Desktop to Linux containers.")
    for service, arguments in projects:
        print(f"Starting {service}...", flush=True)
        try:
            run_command([
                docker, *arguments, "up", "-d", "--wait", "--wait-timeout", str(timeout),
            ], timeout=timeout + 600)
        except RuntimeError as error:
            raise RuntimeError(
                f"Startup failed for {service}. Services already started remain running.\n{error}"
            ) from error
    print("MongoDB, Neo4j, and PostgreSQL are healthy and running.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("-y", "--yes", action="store_true", help="Permit Docker installation without the confirmation prompt if Docker is missing.")
    parser.add_argument("--wait-timeout", type=wait_timeout, default=180, metavar="SECONDS", help="Health timeout per service (1-3600, default: 180).")
    args = parser.parse_args(argv)
    try:
        start_services(ROOT, assume_yes=args.yes, timeout=args.wait_timeout)
    except RuntimeError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nCancelled. Services already started remain running.", file=sys.stderr)
        return 130
    return 0


if __name__ == "__main__":
    sys.exit(main())

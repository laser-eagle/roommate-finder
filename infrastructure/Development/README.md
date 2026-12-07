# Local databases

Local containers share the `roommate_finder` Compose project. The combined configuration uses the same Adminer and mongo-express definitions as the staging server.
Use Python 3.9 or later and Docker with Linux containers and Compose 2.20.3 or later.
The Python scripts use only the standard library.
In the commands below, use `python3` if your environment does not provide `python`.
All published ports bind to `127.0.0.1`.

The shared testing and staging server runs MongoDB and PostgreSQL. [Server access and initialization](SERVER.md)

The [Developer panel](https://admin.roommatefinder.local/) shows local service ports, tool links, and request traces.
`pnpm dev` starts the panel in Docker. `pnpm dev:stop` stops its container with the rest of the stack.
Use `pnpm dev:panel` to build and start only the panel. Use `pnpm dev:panel:stop` to stop it.
The panel does not require host Python. [Environment panels](../../admin/README.md)
VPN setup and panel startup map its hostname to `127.0.0.1` and trust a local certificate. First setup can require administrator access.

The same setup adds local database hostnames. Open [Adminer](https://adminer.db.local/) or [mongo-express](https://mongo-express.db.local/).
Database clients use `postgres.db.local:55431` or `mongodb://mongo.db.local` with the existing credentials. MongoDB uses default port `27017`.
These names resolve to `127.0.0.1`. The developer HTTPS container forwards Adminer to port `8080` and mongo-express to port `8081`.
The local server certificate covers the database tools. HTTP redirects to HTTPS. [Local HTTPS and Firefox certificate warnings](../../docs/local-development.md#firefox-certificate-warning)
Inside Adminer, keep the server field set to `postgresql`, its Docker network address.

| Folder | Image | Local endpoint | Default user | Database |
| --- | --- | --- | --- | --- |
| `MongoDB` | `mongo:8.0` | `mongo.db.local:27017` | `roommate` | `roommate_finder` |
| `Neo4J` | `neo4j:2026.10.2` (Community) | `bolt://neo4j.db.local:7687` | `neo4j` | `neo4j` |
| `PostGreSQL` | `postgres:18` | `postgres.db.local:55431` | `roommate` | `roommate_finder` |

The `roommatefinder-postgres` container is the local PostgreSQL server for this project. The service templates use its published port for both initialization and runtime connections.

Run `pnpm db:init` from the repository root to start the three database containers and initialize fresh service schemas. [Database initialization](../../packages/persistence/README.md#initialize-a-fresh-prototype-database)

Run `pnpm db:rebuild` to erase the local database data and initialize fresh schemas. [Rebuild details](../../packages/persistence/README.md#rebuild-local-databases)

## Check or install Docker

From the repository root, run:

```sh
python infrastructure/Development/setup_docker.py
```

The script checks Docker and Compose. If Docker is missing, it describes the installation and asks for permission.
An empty answer or unavailable input cancels installation.

To permit installation without that prompt, run:

```sh
python infrastructure/Development/setup_docker.py --yes
```

To check installation without any changes or prompts, run:

```sh
python infrastructure/Development/setup_docker.py --check
```

| Platform | Installation method | Prerequisite |
| --- | --- | --- |
| Windows | Docker Desktop through WinGet | Microsoft's App Installer and Docker Desktop system requirements |
| macOS | Docker Desktop through Homebrew | Homebrew and a supported macOS version |
| Ubuntu, Debian, Fedora, CentOS, RHEL | Docker Engine and Compose through `https://get.docker.com` | A supported distribution version, `sh`, and root or `sudo` |

Unsupported platforms receive manual installation instructions.
Missing WinGet or Homebrew also produces setup instructions.
The Linux installer downloads only after permission. It adds Docker's package repository and can start its system service.
The scripts do not change Docker group membership or remove conflicting packages.

`--yes` grants installation permission, including package agreements. Administrator, sudo, and Docker Desktop setup prompts can still occur.
Installation has a 20-minute timeout. Downloads and installation require internet access.
After installation, finish Docker Desktop setup and start it with Linux containers.
On Linux, start the Docker service and configure socket access or rootless Docker for your account.
If a restart is required, restart the machine before you run the startup script.

The installation check does not require a running engine.
A missing Compose plugin produces an error with setup instructions, without reinstalling Docker.

## Start a service

1. Open a terminal in the service folder, such as `infrastructure/Development/MongoDB`.
2. For the first setup, copy `.env.example` to `.env` in that folder.

3. For PostgreSQL or MongoDB, set the password in `.env`. Local Neo4j requires no password.
   MongoDB also requires a separate admin password and two random session secrets.
4. If a default port is in use, change its value in `.env`.
5. Check the configuration:

   ```sh
   docker compose --project-name roommate_finder --env-file .env --env-file ../compose.local.env config --quiet
   ```

6. Start the service and wait for its health check:

   ```sh
   docker compose --project-name roommate_finder --env-file .env --env-file ../compose.local.env up --wait --wait-timeout 180
   ```

Repeat these steps in each service folder to run all three databases individually.
Each database has dedicated volumes. The services share the project's network.

The root `.gitignore` excludes `.env` files and permits `.env.example` files.
PostgreSQL and MongoDB passwords have no defaults. Compose rejects missing or empty passwords for those databases.
For a literal `$` in a password, enclose the value in single quotes in `.env`.
These accounts have administrative access for local development.

## Start all services

First, create each service's `.env` file and set its passwords and secrets as described above.
Start Docker with Linux containers.
From the repository root, run:

```sh
python infrastructure/Development/start.py
```

The script resolves service paths from its own folder, so it also works from other working directories.
It requires all three `.env` files, then runs the Docker installation check.
If Docker is missing, it offers installation with the same permission prompt.
Use `--yes` to grant installation permission without that prompt:

```sh
python infrastructure/Development/start.py --yes
```

It checks all three configurations and engine access before it starts any service.
It starts each service in sequence and waits for its health check.
The default health timeout is 180 seconds per service.
To use a longer timeout, run:

```sh
python infrastructure/Development/start.py --wait-timeout 300
```

The script exits with code `1` on failure and leaves previously started services running.
An interruption returns code `130`. Each startup command allows ten extra minutes for image downloads beyond the health timeout.
After you correct the error, run the script again.

## Stop all services

From the repository root, run `pnpm dev:stop` to stop the full development stack, including the PM2 apps, databases, admin panels, and Mailpit. The database data and Mailpit inbox remain available for the next `pnpm dev`.

To stop the databases and their admin panels on their own, run:

```sh
python infrastructure/Development/stop.py
```

The script stops the databases and their admin panels. Containers, networks, and database volumes remain available for the next startup.
It uses the same Compose files and `.env` files as `start.py` and works from any working directory.
Docker must be installed and its engine accessible. The stop script does not install Docker.

The default shutdown grace period is 30 seconds per service. To allow more time, run:

```sh
python infrastructure/Development/stop.py --timeout 60
```

If one stop command fails, the script still attempts the remaining services and exits with code `1`.
An interruption returns code `130`. Run `start.py` again to restart the databases with their existing data.

## Restart all services

From the repository root, run:

```sh
python infrastructure/Development/restart.py
```

The script checks for existing database containers, then restarts the databases and their admin panels.
It preserves the existing containers and database volumes. Both stopped and running containers can restart.
If a container is missing, run `start.py` first.

It uses the same Compose files and `.env` files as `start.py` and works from any working directory.
Docker must be installed and its engine accessible. The restart script does not install Docker.
The default shutdown grace period is 30 seconds per service. To allow more time, run:

```sh
python infrastructure/Development/restart.py --timeout 60
```

If one restart command fails, the script still attempts the remaining services and exits with code `1`.
An interruption returns code `130`.
Restart does not apply changes to Compose configuration or environment variables. Use `start.py` to apply those changes.
The restart command does not wait for database health checks. Run `python infrastructure/Development/status.py` to check health.

## Check status and health

From the repository root, run:

```sh
python infrastructure/Development/status.py
```

The script prints each service's container name, state, and health in a table.
The report includes both admin panels and stopped database containers. It reports `not created` when a database configuration has no container.
Running containers show Docker's health result: `healthy`, `unhealthy`, or `starting`.
`not reported` means Docker returned no health result. Health displays as `-` for containers that are not running.

The script uses the same Compose files and `.env` files as `start.py` and works from any working directory.
If a check fails, that service displays `unknown` with an error, and the script continues with the other services.
It checks the current Docker context without installing software or changing containers or data.

For JSON output, run:

```sh
python infrastructure/Development/status.py --json
```

The JSON array contains `service`, `container`, `state`, `health`, and `error` fields.
Exit code `0` means every service is running and healthy.
Exit code `1` means at least one service is missing, stopped, unhealthy, still starting, or unavailable for inspection.
A missing health result also returns code `1`. An interruption returns code `130`.
The report is a snapshot of Docker's latest health results. It does not wait for health checks or run new database queries.

## Web admin panels

The database panels start with the local database stack and wait for a healthy database.
They bind to `127.0.0.1` and use the `unless-stopped` restart policy.
The first MongoDB startup builds the admin image and requires access to Docker Hub, GitHub, and npm.

| Service | Panel | Default URL | Login |
| --- | --- | --- | --- |
| MongoDB | mongo-express | `http://127.0.0.1:8081` | `MONGODB_ADMIN_USERNAME` and `MONGODB_ADMIN_PASSWORD` |
| Neo4j | Neo4j Browser | [Open Neo4j Browser](https://neo4j-browser.db.local/) | No authentication, loopback access |
| PostgreSQL | Adminer | `http://127.0.0.1:8080` | The PostgreSQL database credentials |
| Local registration email | Mailpit | [Open Mailpit](http://127.0.0.1:38025) | No login, loopback access |

The Mailpit panel shows emails from local sign-ups and automated browser tests. The inbox persists in a Docker volume.
Run `pnpm mailpit:start` from the repository root to start the panel on its own. The full `pnpm dev` command also starts it.

For Adminer, select **PostgreSQL**, use server `postgresql`, and enter the configured database name.
The default database and username are `roommate_finder` and `roommate`.
The server name refers to the PostgreSQL container on the project network.

MongoDB requires these additional `.env` values:

- `MONGODB_ADMIN_PASSWORD`: a separate password for the browser login.
- `MONGODB_ADMIN_COOKIE_SECRET`: a random value for signed cookies.
- `MONGODB_ADMIN_SESSION_SECRET`: a different random value for sessions.

To generate each password or secret, run:

```sh
python -c "import secrets; print(secrets.token_hex(24))"
```

Set `MONGODB_ADMIN_PORT` or `POSTGRES_ADMIN_PORT` to change a panel port.
The panels use the existing database credentials and support database administration.
For the remote server, use the SSH tunnel in [SERVER.md](SERVER.md).

## Connect

Use the endpoint in the table and the credentials from the corresponding `.env` file.
The endpoints apply to applications on the host computer.

For MongoDB, use `roommate_finder` as the application database and `admin` as the authentication database (`authSource=admin`).
MongoDB creates the application database on its first write.

For Neo4j, open [Neo4j Browser](https://neo4j-browser.db.local/). The page supplies its secure Browser connection automatically.
Native clients use `bolt://neo4j.db.local:7687`, with the configured Bolt port if changed.
Run `pnpm dev:panel` to apply hostname, certificate, and proxy changes to an existing local setup.
The Browser connects through `bolt+s://neo4j-browser.db.local:443`. This WebSocket endpoint is for browser clients.
Local Neo4j uses `NEO4J_AUTH=none` and needs no username or password.
If the Browser displays a connection form, leave the credentials blank and click **Connect**.
Schema clients use `NEO4J_AUTH=none`. Service runtime clients use `NEO4J_RUNTIME_AUTH=none` with their Neo4j URL.
An old `NEO4J_PASSWORD` entry in `Neo4J/.env` is unused.
The panel launcher reads custom Neo4j ports from that file.
[Neo4j Browser connection parameters](https://neo4j.com/docs/browser/operations/browser-url-parameters/) describe the supplied connection URL.

For PostgreSQL, use the database name from `POSTGRES_DB`.

## Manage a service

Run these commands from the repository root:

```sh
docker compose -f infrastructure/Development/compose.yaml ps --all
docker compose -f infrastructure/Development/compose.yaml logs --tail 100 adminer
docker compose -f infrastructure/Development/compose.yaml stop adminer
docker compose -f infrastructure/Development/compose.yaml start adminer
```

Named volumes store database data.
The restart policy starts the containers with Docker unless you explicitly stopped them.
Environment credentials initialize empty databases only. Changes to `.env` do not change existing database passwords.
For an existing database, change its password through the database before you update `.env`.

### Reuse existing local volumes

Before moving an older local stack into `roommate_finder`, stop the old containers and keep their volumes. Set the volume names in each database folder's `.env`.

| Database | Volume name variables | Set to `true` |
| --- | --- | --- |
| PostgreSQL | `POSTGRES_DATA_VOLUME` | `POSTGRES_EXTERNAL_VOLUMES` |
| MongoDB | `MONGODB_DATA_VOLUME`, `MONGODB_CONFIG_VOLUME` | `MONGODB_EXTERNAL_VOLUMES` |
| Neo4j | `NEO4J_DATA_VOLUME`, `NEO4J_LOGS_VOLUME` | `NEO4J_EXTERNAL_VOLUMES` |

## Image references

- [MongoDB official image](https://hub.docker.com/_/mongo)
- [mongo-express source and configuration](https://github.com/mongo-express/mongo-express)
- [Adminer container documentation](https://github.com/docker-library/docs/tree/master/adminer)
- [PostgreSQL official image](https://hub.docker.com/_/postgres) (PostgreSQL 18 uses `/var/lib/postgresql` for its volume.)
- [Neo4j Docker documentation](https://neo4j.com/docs/operations-manual/current/docker/introduction/)
- [Docker Desktop WinGet manifest](https://github.com/microsoft/winget-pkgs/tree/master/manifests/d/Docker/DockerDesktop)
- [Docker Desktop Homebrew cask](https://formulae.brew.sh/cask/docker-desktop)
- [Docker development installer](https://docs.docker.com/engine/install/ubuntu/#install-using-the-convenience-script)

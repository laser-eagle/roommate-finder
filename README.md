# roommate-finder

Senior Project for CECS 491

# Description

Roommate Finder provides a hub for people looking for roommates, and people looking for rooms.

Open the [local documentation portal](https://docs.roommatefinder.local/) to search service references, view flowcharts, and read application guides. The [documentation index](docs/README.md) is also available in the repository.

# Architecture

Roommate Finder is built as a monorepo, intended for deployment to a single server.

The [service design index](docs/service-design/README.md) lists the services, their ports, and their local `_design` ERDs.
See the [ownership register](docs/service-design/ownership.md) for data boundaries and the [requirements map](docs/service-design/requirements-coverage.md) for all 46 SRS features.
Gateway exposes [HTTP registration](docs/service-design/registration.md) through Accounts. Accounts provisions personal profiles with Protobuf Connect. [Database initialization](packages/persistence/README.md) defines each service's storage.
PostgreSQL schemas and initialization use TypeORM with a separate DataSource for each owner.
Backend services connect through [owned persistence providers](packages/persistence/runtime.md) registered in NestJS.
Their runtime credentials are separate from schema administration credentials. Other domain APIs, activation, and workers remain scaffolded.
This project is in prototype mode. Current schema definitions initialize fresh storage.

# Development setup

After cloning the repository, run this command from the repository root with Git and Python 3.10 or later on your PATH. On macOS and Linux, use `python3` if that is the name of your Python interpreter.

```sh
python setup.py
```

Setup checks the Node.js minimum and exact pnpm version in `package.json`, installs missing or incompatible tools for your user account, checks Docker and Compose, enables the Gitleaks pre-commit and pre-push hooks, and installs workspace dependencies from `pnpm-lock.yaml`. You can rerun it after an interrupted installation.

If Docker is missing, setup offers to install it using WinGet on Windows, Homebrew on macOS, or Docker's installer on supported Linux distributions. The installer can request administrator access. If Docker is already installed and Compose needs an update, setup prints the required version. [Docker setup and supported platforms](infrastructure/Development/README.md#check-or-install-docker)

If setup installed command-line tools, open a new terminal to pick up PATH changes. Start Docker with Linux containers, then build and start the app from the repository root.

```sh
pnpm build
pnpm dev
```

`pnpm dev` starts PostgreSQL, MongoDB, Neo4j, the database admin panels, and Mailpit. It initializes the service schemas and starts Gateway, Authentication, Authorization, Accounts, Profiles, GeoIP, and Graph from their existing `dist` directories. For visitor location estimates, install the database on the GeoIP host. [GeoIP setup](services/geoip/README.md) · [Graph](services/graph/README.md) · [Local web app](https://roommatefinder.local/)

Open the [Mailpit admin panel](http://127.0.0.1:38025) to read local sign-up verification emails. Run `pnpm mailpit:start` to start Mailpit on its own.

Open the [Developer panel](https://admin.roommatefinder.local/) for local service status, tool links, and request traces.
`pnpm dev` starts this panel in Docker. Host Python is not required for the panel.
`pnpm dev:panel` builds and starts only the panel. `pnpm dev:panel:stop` stops it.
VPN installation and updates configure local HTTPS. Panel startup also checks the hostname and certificate, with administrator approval when needed.
The shared panel is labeled **Testing/Staging**. **Production** is not implemented yet. [Panel setup and hostname migration](admin/README.md)

After changing backend code, rebuild the affected service with a command such as `pnpm --filter accounts build`. PM2 watches each service’s `dist` directory and restarts the service when its build output changes. Vite reloads web changes as you edit.

Use `pnpm exec pm2 status` and `pnpm exec pm2 logs` from the repository root to run the workspace’s PM2 CLI. PM2 uses the names `authentication`, `profiles`, `accounts`, `gateway`, `geoip`, and `web`, among others. Docker manages `developer-panel`. Run `pnpm dev:stop` to stop the PM2 apps, local databases, admin panels, and Mailpit. The next `pnpm dev` reuses your database data and Mailpit inbox.

Run these commands to check the workspace.

```sh
pnpm check:persistence
pnpm test:persistence
```

The backend services depend on `@roommate/persistence`. Accounts, Authentication, and Profiles each expose a service-owned contracts package. Service builds and development commands generate contracts from the provider’s proto directory.
Their entities, custom persistence operations, schema setup, and tests remain under each service's `src` folder.
The [workspace guide](packages/persistence/README.md) covers service commands, fresh database setup, and packaging.
For the frontend, use `pnpm --filter web build` or `pnpm --filter web dev`.

Use Docker for local development. Use the shared server for testing and staging. [Local database setup](infrastructure/Development/README.md) · [Shared server guide](infrastructure/Development/SERVER.md)

Create an internal HTTP service with `pnpm service:new <name>`, then run `pnpm install` to link its workspace dependencies and `pnpm --filter <name>... build` to build it. The scaffold includes a service-owned proto directory and an `@roommate-contracts/<name>` workspace package. The service build generates its exports, and `pnpm --filter <name> start:dev` regenerates them when its schemas change. The scaffold copies its resource policy to `src/service.policy.yaml`. Each YAML document names one resource and lists its action rules. The root endpoint permits `ServiceInfo/read` for a signed Gateway service context. The service enforces the policy with CASL. The Nest build includes the policy in the compiled service. Configure `SERVICE_CONTEXT_PUBLIC_KEYS` with the public PEM for each trusted signer. A service that makes outbound calls also needs its own `SERVICE_CONTEXT_PRIVATE_KEY`.

See [Secret checks](tools/security/README.md) for scan commands and credential handling.

# Shared persistence package

`@roommate/persistence` provides NestJS connections, SQL validation helpers, document/graph adapters, and fresh database initialization.
Each service owns its current entities, custom operations, validators, and schema manifest under `src/persistence`.
Services import this package through `workspace:*`. Runtime code does not discover or import another service.

This project is a prototype.
Edit the current schema directly. There are no versioned migrations, upgrade journals, historical snapshots, or data handoff scripts.

Gateway and Web own no domain database. The [service index](../../docs/service-design/README.md) links the ERDs.
The [ownership register](../../docs/service-design/ownership.md) defines authoritative records and external references.

## Build and verify

Use Node.js 24.11 or later and the pnpm version in the root `packageManager` field.
Run these commands from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm check:persistence
pnpm test
```

The build compiles the shared package and services in dependency order.
The workspace uses one generated lockfile, which is exempt from the 550-line limit by the repository owner's decision.
Dependency lifecycle scripts remain disabled by workspace policy. Test preparation downloads the pinned MongoDB binary when absent.

Persistence tests use temporary PostgreSQL and MongoDB engines. They do not use service `.env` credentials.
Graph tests use a driver contract double; they do not execute Cypher on a live Neo4j server.
The offline check compares ERDs with current schemas, ownership, entity coverage, and documentation links.

## Current schema definitions

- PostgreSQL: service-local `EntitySchema<Row>` mappings and a named DataSource. Optional `postgresql/bootstrap.ts` installs current triggers, special indexes, and catalog seed data that EntitySchema cannot express.
- MongoDB: `mongodb/collections.json` selects current validators and indexes. Each owner has one `roommate_<service>` database.
- Neo4j: `neo4j/schema.ts` defines current namespaced constraints and indexes; `neo4j/contract.json` defines graph records.

The asset builder copies JSON files and emits a compiled manifest with local JavaScript paths.
There are no stored checksums or schema versions to advance. Profile `schema_version` fields describe their data contracts, not database upgrade history.

## Initialize a fresh prototype database

Start Docker. Run the local initializer from the repository root.

```sh
pnpm db:init
```

The command builds the workspace and starts the local databases and admin panels in `roommate_finder`. It generates passwords for missing local `.env` files in `infrastructure/Development`. It uses the project's Docker connection settings to initialize all service schemas. [Local database configuration](../../infrastructure/Development/README.md)

You can rerun `pnpm db:init` after a successful or interrupted local initialization. It reuses PostgreSQL schemas that match the entity definitions. It checks existing MongoDB validators and creates missing collections and indexes.

To initialize a single service, build the workspace first. Set the administrative connection variables in the service's `.env` or process environment. Then run its `db:init` command from the repository root.

```sh
pnpm --filter accounts db:plan
pnpm --filter accounts db:init
pnpm --filter accounts db:init --store postgresql
```

`db:plan` is offline. `db:init` connects only to explicitly configured stores.
Process variables take precedence over the optional `.env` file. All selected stores require configuration before any connection opens.

| Store | Initialization variables |
| --- | --- |
| PostgreSQL | `POSTGRES_URL` |
| MongoDB | `MONGODB_URL` |
| Neo4j | `NEO4J_URL`, `NEO4J_USER`, `NEO4J_PASSWORD`; optional `NEO4J_DATABASE` |

Local Neo4j requires no credentials. Set `NEO4J_AUTH=none` for schema commands or `NEO4J_RUNTIME_AUTH=none` for service connections.
The corresponding URL remains required. Without this explicit setting, the username and password remain required.
The local initializer sets `NEO4J_AUTH=none` automatically.

The per-service and shared test initializers require fresh PostgreSQL schemas and empty MongoDB databases. PostgreSQL tables, constraints, guards, and catalog seeds commit together.
Neo4j creates named constraints and indexes with `IF NOT EXISTS` and verifies their definitions. It creates no history nodes.
Setup across stores is not atomic. No initializer deletes data or upgrades an existing database.
After model changes, recreate disposable prototype storage explicitly. HTTP startup never creates or changes schema objects.

## Rebuild local databases

Run `pnpm db:rebuild` from the repository root to start with empty local databases. **This deletes all data in Roommate Finder's local PostgreSQL, MongoDB, and Neo4j databases.** The command replaces the database volumes and initializes the service schemas with the existing local connection settings.

## Initialize a shared test or staging database

Connect to the shared server over the VPN or an SSH tunnel. Create `.env.test` at the repository root with the test database's administrative connection settings. [Shared server access](../../infrastructure/Development/SERVER.md)

For PostgreSQL, set `POSTGRES_URL` to a URL that names the existing test database. For MongoDB, point `MONGODB_URL` at the test instance. MongoDB uses fixed service database names on that instance. If you configure Neo4j, include `NEO4J_DATABASE` with the test database name.

```sh
pnpm db:init:test
```

The command uses only the connection settings in `.env.test`. It initializes every service that owns a configured store. To use a different configuration file, pass its path with `--config`.

## Rebuild staging PostgreSQL

**`pnpm db:rebuild:staging` permanently erases all data in the PostgreSQL database named by `POSTGRES_URL` in `.env.test`.** The command creates a fresh database, initializes the current service schemas, and restores grants for existing service runtime roles. [Staging server access](../../infrastructure/Development/SERVER.md#rebuild-staging-postgresql)

## Runtime access

Run the PostgreSQL role provisioner from the service directory after initialization:

```sh
node --env-file-if-exists=.env dist/persistence/initialize.js grant-runtime --store postgresql
```

It creates a role without login credentials and grants access to that owner's domain tables.
Assign the runtime login to this role separately. MongoDB role definitions are in `mongodb/runtime-role.json`.
The [runtime guide](runtime.md) describes injection, separate credentials, transactions, and shutdown.
`pnpm --filter accounts start:dev` prepares schema assets after each Nest compilation.
Compiled services use `node dist/main.js` after a successful build.

For a portable service directory, run this command after the workspace build:

```sh
pnpm --filter accounts --prod deploy --legacy --ignore-scripts ./artifacts/accounts
```

Services and the shared package publish `dist` as package content. Runtime credentials come from environment configuration.

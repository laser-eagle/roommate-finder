# Households database

The [ERD](../../_design/households.erd.md) defines the owned records.
The schema manifest selects current service-local schemas and stores.
The HTTP service connects to these stores before it starts listening. Shutdown closes its connection pools.

## Runtime repositories

Shared connection lifecycle and validation helpers come from `@roommate/persistence` through a `workspace:*` dependency.
Entities, custom operations, and schema definitions belong to this service under `src/persistence`.

PostgreSQL uses native TypeORM repositories and service-local record types.
The [DatabaseModule](database.module.ts) exports TypeORM providers for the named service DataSource.
Its AppModule imports `DatabaseModule.register()`. Runtime credentials must use the separate variables in the service's `.env.example`.
The [runtime guide](../../../../packages/persistence/runtime.md) describes configuration, repository operations, transactions, and shutdown.
Startup requires initialized stores and owner-scoped grants. It never changes schemas.
Domain endpoints, authorization, remote-owner checks, and event workers remain separate work.

## Initialize fresh storage

Install and build the [workspace package](../../../../packages/persistence/README.md) once.
Set the connection variables described there, then run these commands from this service directory:

```sh
pnpm db:plan
pnpm db:init
```

The commands load the optional service `.env`. Existing environment variables take precedence.
The planner is offline. The other commands connect only to the explicitly configured endpoints.

## Physical models

- **postgresql**: `households`. [Schema manifest](manifest.json).
  Tables: `household`, `household_member`, `household_rule`, `household_task`, `task_assignee`, `move_checklist`, `checklist_item`, `condition_record`, `condition_attachment`, `shared_expense`, `expense_share`, `reimbursement`.

## Local context keys

These physical columns enforce same-owner relationships with composite foreign keys:
- `task_assignee`: `household_id`.
- `checklist_item`: `household_id`.
- `condition_record`: `household_id`.
- `expense_share`: `household_id`.

## TypeORM models

The [DataSource](postgresql/data-source.ts) exposes this service's [EntitySchema options](postgresql/entities/index.ts).
Automatic schema changes at startup are disabled. The service's schema contains all local foreign-key targets.
The optional [runtime role provisioner](postgresql/provision-runtime.ts) grants access only to this service's domain tables.
The shared guide documents repository usage, runtime provisioning, and fresh prototype setup.

## Storage conventions

- Current TypeORM entities define the PostgreSQL schema. Tables use explicit keys and restrictive foreign-key deletion behavior.
- TypeORM returns PostgreSQL `bigint` and `numeric` fields as strings to preserve precision.
- UUID references across services or stores have no SQL foreign keys. The owning API checks their existence and authorization.
- SQL timestamps use `timestamptz`; MongoDB timestamps use BSON Date. Date-only fields use SQL `date` or ISO date strings.
- Integer money fields use PostgreSQL `bigint` or MongoDB BSON int/long. A three-letter currency accompanies monetary values.
- MongoDB numeric values above the 32-bit range require driver `Long` values. Generic JSON fields retain their documented flexible shape.
- JSON documents use strict validators. Nullable fields can be absent or null unless a conditional rule requires them.
- Initialization does not seed accounts, passwords, credentials, business records, or file bytes.
- Authorization, remote references, state transitions, retention, and projection delivery still require domain APIs and workers.

A physical `ledger_revision` column serializes changes to parent ledger records before deferred balance checks.

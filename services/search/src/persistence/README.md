# Search database

The [ERD](../../_design/search.erd.md) defines the owned records.
The schema manifest selects current service-local schemas and stores.
The HTTP service connects to these stores before it starts listening. Shutdown closes its connection pools.

## Runtime repositories

Shared connections and base repositories come from `@roommate/persistence` through a `workspace:*` dependency.
Entities, concrete repositories, and schema definitions belong to this service under `src/persistence`.

The [injectable repository facade](repositories.ts) and service-local record types expose only this service's owned records.
The [DatabaseModule](database.module.ts) exports `SearchRepositories` for NestJS injection.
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

- **mongodb**: `roommate_search`. [Schema manifest](manifest.json).
  Each root document maps its ERD primary key to `_id`; there is no duplicate primary-key field.
  `SAVED_SEARCH` maps to [`saved_search`](mongodb/schemas/saved_search.json).
  `SEARCH_CRITERION` is embedded at `saved_search.criteria`.
  `SEARCH_SCHEDULE` is embedded at `saved_search.schedule`.
  `SEARCH_RUN` maps to [`search_run`](mongodb/schemas/search_run.json).
  `SEARCH_ATTEMPT` maps to [`search_attempt`](mongodb/schemas/search_attempt.json).
  `MATCH_RESULT` maps to [`match_result`](mongodb/schemas/match_result.json).
  `CANONICAL_HOUSING_TARGET` maps to [`canonical_housing_target`](mongodb/schemas/canonical_housing_target.json).
  `LISTING_SEARCH_PROJECTION` maps to [`listing_search_projection`](mongodb/schemas/listing_search_projection.json).
  `SEARCH_CHANGE_SIGNAL` maps to [`search_change_signal`](mongodb/schemas/search_change_signal.json).
  `SEARCH_DESTINATION` maps to [`search_destination`](mongodb/schemas/search_destination.json).
  `COMMUTE_ESTIMATE` maps to [`commute_estimate`](mongodb/schemas/commute_estimate.json).
- **neo4j**: `search`. [Schema manifest](manifest.json).
  [Graph contract](neo4j/contract.json) lists namespaced labels, relationships, and writer invariants.
  Neo4j Community enforces uniqueness and indexes. Projection writers enforce required fields, types, and endpoint checks.

## Storage conventions

- This service owns no PostgreSQL schema or TypeORM DataSource. Its manifest selects only its assigned stores.
- UUID references across services or stores have no foreign keys. The owning API checks their existence and authorization.
- MongoDB timestamps use BSON Date. Date-only fields use ISO date strings.
- Integer money fields use MongoDB BSON int/long. A three-letter currency accompanies monetary values.
- MongoDB numeric values above the 32-bit range require driver `Long` values. Generic JSON fields retain their documented flexible shape.
- JSON documents use strict validators. Nullable fields can be absent or null unless a conditional rule requires them.
- Initialization does not seed accounts, passwords, credentials, business records, or file bytes.
- Authorization, remote references, state transitions, retention, and projection delivery still require domain APIs and workers.

Location documents can contain `point: {type: "Point", coordinates: [longitude, latitude]}`.
A 2dsphere index covers `location.point`. Unknown coordinates omit the point.

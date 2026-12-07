# Messaging database

The [ERD](../../_design/messaging.erd.md) defines the owned records.
The schema manifest selects current service-local schemas and stores.
The HTTP service connects to these stores before it starts listening. Shutdown closes its connection pools.

## Runtime repositories

Shared connections and base repositories come from `@roommate/persistence` through a `workspace:*` dependency.
Entities, concrete repositories, and schema definitions belong to this service under `src/persistence`.

The [injectable repository facade](repositories.ts) and service-local record types expose only this service's owned records.
The [DatabaseModule](database.module.ts) exports `MessagingRepositories` for NestJS injection.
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

- **mongodb**: `roommate_messaging`. [Schema manifest](manifest.json).
  Each root document maps its ERD primary key to `_id`; there is no duplicate primary-key field.
  `CONVERSATION` maps to [`conversation`](mongodb/schemas/conversation.json).
  `CONVERSATION_MEMBER` maps to [`conversation_member`](mongodb/schemas/conversation_member.json).
  `MESSAGE` maps to [`message`](mongodb/schemas/message.json).
  `MESSAGE_ATTACHMENT` is embedded at `message.attachments`.
  `MESSAGE_RECEIPT` maps to [`message_receipt`](mongodb/schemas/message_receipt.json).

## Storage conventions

- This service owns no PostgreSQL schema or TypeORM DataSource. Its manifest selects only its assigned stores.
- UUID references across services or stores have no foreign keys. The owning API checks their existence and authorization.
- MongoDB timestamps use BSON Date. Date-only fields use ISO date strings.
- Integer money fields use MongoDB BSON int/long. A three-letter currency accompanies monetary values.
- MongoDB numeric values above the 32-bit range require driver `Long` values. Generic JSON fields retain their documented flexible shape.
- JSON documents use strict validators. Nullable fields can be absent or null unless a conditional rule requires them.
- Initialization does not seed accounts, passwords, credentials, business records, or file bytes.
- Authorization, remote references, state transitions, retention, and projection delivery still require domain APIs and workers.

Direct conversations add `direct_account_ids` and `direct_pair_key` as a sorted UUID pair and its colon-joined value.
The validator checks their agreement. A unique partial index prevents duplicate direct conversations.

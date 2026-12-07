# Accounts

Accounts owns account identity, email addresses, roles, and registration. Gateway forwards `/api/account/emails` and its subpaths to Accounts. See the [Accounts API](account.openapi.json) for requests and responses.

Gateway also forwards `POST /api/registration` to Accounts. Accounts provisions a personal profile through Protobuf Connect.

See the [registration guide](../../docs/service-design/registration.md) for the public request, service configuration, retries, and current limitations. Each provider owns its Protobuf schema and contracts package.

See the [owned persistence definitions](src/persistence/README.md) for models, entities, and fresh database setup.

Build from the workspace root with `pnpm build`. Start this service with `pnpm --filter accounts start:prod`. Its `.env.example` lists configuration; runtime startup never changes schemas.

Registration creates a pending account. Verifying the signup email activates it. Verifying an additional address makes that address eligible to become primary.

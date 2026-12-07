# Profiles

Owns personal profiles, full names, education, employment, housing preferences, and compatibility answers in PostgreSQL. Provides the authenticated Protobuf Connect method `EnsurePersonalProfile` for account provisioning.

Use `PATCH /api/profile/name` through Gateway to update the signed-in user's name. See the [Profiles API](profile.openapi.json) for the request and response.

See the [registration guide](../../docs/service-design/registration.md) for the public request, service configuration, retries, and current limitations. Each provider owns its Protobuf schema and contracts package.

See the [owned persistence definitions](src/persistence/README.md) for models, entities, and fresh database setup.

Build from the workspace root with `pnpm build`. Start this service with `pnpm --filter profiles start:prod`. Its `.env.example` lists configuration; runtime startup never changes schemas.

`GET /` remains the scaffold response. Registration creates pending account and credential records. Activation and login remain unimplemented.

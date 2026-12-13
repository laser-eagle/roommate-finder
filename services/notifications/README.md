# Notifications service

Notification preferences, reminders, digests, and delivery attempts.

The NestJS scaffold exposes `GET /` with `{"service":"notifications","status":"scaffold"}`.
The HTTP service connects to its owned databases before listening. Domain APIs and workers remain unimplemented.
The [runtime guide](../../packages/persistence/runtime.md) defines required credentials and repository injection.
Native schemas and initialization are available in [database](src/persistence/README.md).
The [ERD](_design/notifications.erd.md) defines the planned data model and its ownership boundaries.

## Local use

Run these commands from this service directory with Node.js 24 and pnpm:

```sh
pnpm install
pnpm run build
pnpm run start:prod
```

For development, run `pnpm run start:dev`.
The default address is `http://localhost:3007`.
The optional `.env` file and environment variables can set `HOST` and `PORT`.
Existing environment variables take precedence over `.env` values.
The same `.env` location applies to source and compiled entry points.

Dependencies match the existing NestJS backends. No credentials or database configuration are included.
The [service index](../../docs/service-design/README.md) lists all services and their ports.

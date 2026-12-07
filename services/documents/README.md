# Documents service

File metadata, protected storage, recipient grants, and access audit.

The signed document upload and binding download routes use the [Storage service](../storage/README.md#documents-and-the-object-api).

The NestJS scaffold exposes `GET /` with `{"service":"documents","status":"scaffold"}`.
The HTTP service connects to its owned databases before listening. Scan processing and grant issuance remain separate workflows.
The [runtime guide](../../packages/persistence/runtime.md) defines required credentials and repository injection.
TypeORM models, and store definitions are available in [database](src/persistence/README.md).
The [ERD](_design/documents.erd.md) defines the planned data model and its ownership boundaries.

## Local use

Run these commands from this service directory with Node.js 24 and pnpm:

```sh
pnpm install
pnpm run build
pnpm run start:prod
```

For development, run `pnpm run start:dev`.
The default address is `http://localhost:3011`.
The optional `.env` file and environment variables can set `HOST` and `PORT`.
Existing environment variables take precedence over `.env` values.
The same `.env` location applies to source and compiled entry points.

Dependencies match the existing NestJS backends. No credentials or database configuration are included.
The [service index](../../docs/service-design/README.md) lists all services and their ports.

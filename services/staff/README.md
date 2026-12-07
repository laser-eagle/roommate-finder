# Staff

Staff assignments scoped to organizations or properties.

TypeScript NestJS service with a local TypeORM DataSource, current schema definitions and injectable repositories. Runtime startup requires the connections in `.env.example` and never changes schemas.

- [ERD](_design/staff.erd.md)
- [Persistence](src/persistence/README.md)
- [Shared runtime guide](../../packages/persistence/runtime.md)

Use the root pnpm workspace. The service supports `build`, `start`, `start:dev`, `start:prod`, `db:plan` and `db:init`.

The HTTP endpoints remain scaffolds. Domain authorization and cross-service reference validation belong in the application workflows, which are not implemented yet.

# Staff persistence

Staff assignments scoped to organizations or properties.

PostgreSQL schema: `staff`. The [ERD](../../_design/staff.erd.md) defines the current tables and references. EntitySchemas, models, and repositories reside under this directory. `DatabaseModule.register()` exports TypeORM providers for native repository injection.

Foreign keys stay within this schema. Cross-service IDs retain their original values and column names. Callers must validate membership, role, and organization context before authorizing operations. A repository operation alone does not perform that validation.

Initialize fresh storage with `db:init`. Provision the runtime role with `initialize.js grant-runtime --store postgresql`. Runtime accounts must not own tables or hold schema administration privileges.


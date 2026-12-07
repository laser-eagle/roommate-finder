# Organizations persistence

Organizations, organization memberships, and business profiles.

PostgreSQL schema: `organizations`. The [ERD](../../_design/organizations.erd.md) defines the current tables and references. EntitySchemas, models, and repositories reside under this directory. `DatabaseModule.register()` exports TypeORM providers for native repository injection.

Foreign keys stay within this schema. Cross-service IDs retain their original values and column names. Callers must validate membership, role, and organization context before authorizing operations. A repository operation alone does not perform that validation.

Initialize fresh storage with `db:init`. Provision the runtime role with `initialize.js grant-runtime --store postgresql`. Runtime accounts must not own tables or hold schema administration privileges.

MongoDB database: `roommate_organizations`; collection: `business_profile`. Its validator and indexes preserve the original business profile contract. Apply `mongodb/runtime-role.json` to the Organizations runtime identity.

The remaining [repository adapters](repositories.ts) cover MongoDB and graph behavior only.

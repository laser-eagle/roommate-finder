# Record identifiers

Accounts, Profiles, and Authentication use two identifiers for records that have an independent UUID identity:

| Field | PostgreSQL type | TypeScript type | Purpose |
| --- | --- | --- | --- |
| `id` | Generated `integer` primary key | `number` | Local joins, debugging, and internal database operations |
| `uuid` | Unique, required `uuid` | Node `UUID` | Public identity and references between services |

Numeric IDs are local to their owning table. The positive integer range ends at 2,147,483,647 and fits exactly in JavaScript numbers. Sequence gaps after failures are normal. IDs do not represent row counts.

UUIDs are randomly generated. Accounts reserves UUIDs before provisioning other services so retries can reuse them. A service resolves incoming UUIDs to its own numeric rows; it never assumes another service's numeric IDs match its own.

## Relationships

- `accounts.account_email.account_id` references `accounts.account.id`.
- `accounts.account.primary_email_id` selects an email assignment belonging to that same account. Deferred numeric foreign keys preserve atomic account/email creation.
- Profiles owns the association through the required, unique `profiles.personal_profile.account_uuid`. Education and employment use the local numeric `personal_profile_id`.
- `auth.auth_principal.account_uuid` references Accounts by UUID. Password credentials, OAuth identities, sessions, and recovery records use the local numeric `principal_id`.
- `auth.password_credential.registration_uuid` identifies the Accounts registration operation.
- Registration roles, challenges, and provisioning steps use the local numeric `registration_id`. The request reserves `account_uuid` and `email_uuid` before those records exist.

Natural keys such as role codes, questionnaire versions, and question codes retain their domain meaning. Association records can retain composite keys and do not need an extra public UUID when they have no independent public identity. Other services retain their current identifier models until their domains are revised.

## API contracts

Protobuf has no native UUID scalar. Wire fields contain validated UUID strings with descriptive names such as `account_uuid`; generated JSON uses `accountUuid`. Numeric database IDs are not included in registration or provisioning responses.

The registration response contains `uuid` for the registration request, `accountUuid`, `personalProfileUuid`, and `status`. A UUID is an identifier, not a secret or authorization token. Public endpoints must still check permissions.

Use native TypeORM repositories. Use numeric IDs for local key-based operations and validated UUIDs for boundary lookups. The shared update validator rejects changes to both primary keys and public UUID identity.

## Prototype schema policy

Current models initialize fresh storage. There are no migrations, old-field aliases, or data handoff scripts. UUID uniqueness, numeric foreign keys, email-history guards, and runtime sequence permissions are part of the current schemas.

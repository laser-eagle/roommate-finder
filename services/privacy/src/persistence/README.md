# Privacy persistence

Profile visibility, contact visibility, message policy, and directional account blocks.

Profiles, Messaging, Community, and Search must enforce current privacy and blocks before disclosure or interaction. Cached projections cannot grant access after revocation. Notification preferences remain in Notifications. Privacy does not own credentials, moderation decisions, or deletion requests.

Owned records: `privacy_setting`, `account_block`.

See the [ERD](../../_design/privacy.erd.md), [runtime guide](../../../../packages/persistence/runtime.md).

Run `db:plan` and `db:init` after building to initialize fresh prototype storage. Runtime uses separate credentials and never changes schemas.

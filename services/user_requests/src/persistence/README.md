# UserRequests persistence

User data requests and per-service fulfillment progress. The current request type is account data deletion.

User Requests coordinates fulfillment. Each domain owner deletes or retains its own data and acknowledges the stable operation key. Accounts remains authoritative for account status. Authentication handles session revocation. Do not mark a request complete until every required step is acknowledged or has an accepted retention reason. Export and correction requests are future extensions, not implemented request types.

Owned records: `data_deletion_request`, `deletion_step`.

See the [ERD](../../_design/user_requests.erd.md), [runtime guide](../../../../packages/persistence/runtime.md).

Run `db:plan` and `db:init` after building to initialize fresh prototype storage. Runtime uses separate credentials and never changes schemas.

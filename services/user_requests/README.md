# UserRequests service

User data requests and per-service fulfillment progress. The current request type is account data deletion.

Default port: 3020.

The NestJS HTTP API remains a scaffold. Domain APIs and workers are not implemented.

See [persistence](src/persistence/README.md), [ERD](_design/user_requests.erd.md), and [implementation](_imp/UserRequests.imp.md).

Use the root pnpm workspace. Commands: `build`, `start`, `start:dev`, `start:prod`, `db:plan`, `db:init`.

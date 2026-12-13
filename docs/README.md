# Developer documentation

Run `pnpm docs:generate` from the workspace root to refresh the service references and this index.

Documentation services can read the [JSON catalog](catalog.json). Resolve each `href` relative to the catalog in the repository.

## Services

| Service | Documentation |
| --- | --- |
| accounts | [Overview](../services/accounts/README.md) · [OpenAPI contract](../services/accounts/account.openapi.json) · [Storage](../services/accounts/src/persistence/README.md) |
| analytics | [Overview](../services/analytics/README.md) · [Storage](../services/analytics/src/persistence/README.md) |
| applications | [Overview](../services/applications/README.md) · [Storage](../services/applications/src/persistence/README.md) |
| authentication | [Overview](../services/authentication/README.md) · [How browser authentication works](../services/authentication/docs/flowcharts/authentication-process.md) · [Password sign-in](../services/authentication/docs/flowcharts/password-sign-in.mmd) · [Session lookup](../services/authentication/docs/flowcharts/session-lookup.mmd) · [Sign-out](../services/authentication/docs/flowcharts/sign-out.mmd) · [Storage](../services/authentication/src/persistence/README.md) |
| authorization | [Authorization API reference](../services/authorization/docs/api.md) · [OpenAPI contract](../services/authorization/docs/authorization.openapi.json) · [How Authorization decides whether an operation can run](../services/authorization/docs/flowcharts/authorization-process.md) · [Authorization flow](../services/authorization/docs/flowcharts/authorization-process.mmd) |
| community | [Overview](../services/community/README.md) · [Storage](../services/community/src/persistence/README.md) |
| documents | [Overview](../services/documents/README.md) · [Storage](../services/documents/src/persistence/README.md) |
| gateway | [Overview](../services/gateway/README.md) · [OpenAPI contract](../services/gateway/account.openapi.json) · [Storage](../services/gateway/src/persistence/README.md) |
| geoip | [Overview](../services/geoip/README.md) |
| graph | [Overview](../services/graph/README.md) |
| households | [Overview](../services/households/README.md) · [Storage](../services/households/src/persistence/README.md) |
| listings | [Overview](../services/listings/README.md) · [Storage](../services/listings/src/persistence/README.md) |
| messaging | [Overview](../services/messaging/README.md) · [Storage](../services/messaging/src/persistence/README.md) |
| notifications | [Overview](../services/notifications/README.md) · [Storage](../services/notifications/src/persistence/README.md) |
| organizations | [Overview](../services/organizations/README.md) · [Storage](../services/organizations/src/persistence/README.md) |
| privacy | [Overview](../services/privacy/README.md) · [Storage](../services/privacy/src/persistence/README.md) |
| profiles | [Overview](../services/profiles/README.md) · [OpenAPI contract](../services/profiles/profile.openapi.json) · [Storage](../services/profiles/src/persistence/README.md) |
| rentals | [Overview](../services/rentals/README.md) · [Storage](../services/rentals/src/persistence/README.md) |
| search | [Overview](../services/search/README.md) · [Storage](../services/search/src/persistence/README.md) |
| staff | [Overview](../services/staff/README.md) · [Storage](../services/staff/src/persistence/README.md) |
| teams | [Overview](../services/teams/README.md) · [Storage](../services/teams/src/persistence/README.md) |
| trust | [Overview](../services/trust/README.md) · [Storage](../services/trust/src/persistence/README.md) |
| user_requests | [Overview](../services/user_requests/README.md) · [Storage](../services/user_requests/src/persistence/README.md) |
| web | [Overview](../services/web/README.md) · [Roommate Finder - Listing Detail UI Specification](../services/web/docs/web.ui.md) · [Storage](../services/web/src/persistence/README.md) |

## Application guides

- [Project overview](../README.md)
- [Environment panels](../admin/README.md)
- [Project Features.pdf](Project%20Features.pdf)
- [conceptual-data-table.docx](conceptual-data-table.docx)
- [Roommate Finder: Conceptual Data Relationships](conceptual-data-table.md)
- [Run Roommate Finder locally](local-development.md)
- [Service entity relationship diagrams](service-design/README.md)
- [Authorization policies](service-design/authorization.md)
- [Record identifiers](service-design/identifiers.md)
- [Service data ownership](service-design/ownership.md)
- [Account registration](service-design/registration.md)
- [SRS feature ownership and design coverage](service-design/requirements-coverage.md)
- [Source review and design decisions](service-design/source-review.md)
- [implementation template](templates/implementation.template.md)
- [implementation log template](wip/implementation-log.template.md)
- [Local databases](../infrastructure/Development/README.md)
- [Shared testing and staging server](../infrastructure/Development/SERVER.md)
- [Server landing page](../infrastructure/LandingPage/README.md)
- [Roommate Finder mail](../infrastructure/Mail/README.md)
- [VPN token mail](../infrastructure/VPN/MAIL-SETUP.md)
- [Development VPN](../infrastructure/VPN/README.md)
- [Roommate Finder Mail panel](../infrastructure/Webmail/README.md)
- [Database tools gateway](../packages/mongo-express-gateway/README.md)
- [Shared persistence package](../packages/persistence/README.md)
- [NestJS persistence](../packages/persistence/runtime.md)
- [Housing location catalog](../tools/locations/README.md)
- [Secret checks](../tools/security/README.md)
- [Record Roommate Finder workflows in Win11VM](../tools/workflow-videos/README.md)

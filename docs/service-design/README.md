# Service entity relationship diagrams

These diagrams define the data ownership of the workspace services.
They use the CECS 491A requirements, design document, developer guide, and prototype materials.
Review date: November 19, 2026.

Each service stores its ERD in its own `services/<service>/_design/` folder.
This shared documentation folder contains the service index, source review, and requirements coverage.

Gateway and Accounts expose [registration](registration.md), with Protobuf Connect provisioning in Profiles. Graph serves projected resource relationships. Storage runs the object API and coordinates enrolled devices.
PostgreSQL owners use service-local TypeORM EntitySchemas and DataSources. MongoDB and Neo4j retain native definitions.
The web application uses sample data and browser state. These diagrams describe prototype storage; no database has been deployed to testing.

The authorization guide describes service-owned YAML rules, signed request contexts, and CASL decisions. [Authorization policies](authorization.md)

## Service index

| Service | Diagram | Default port | Responsibility | Storage |
| --- | --- | --- | --- | --- |
| Accounts | [ERD](../../services/accounts/_design/accounts.erd.md) | 3004 | Account identity, email history, platform roles, and registration | PostgreSQL |
| Profiles | [ERD](../../services/profiles/_design/profiles.erd.md) | 3018 | Profiles, preferences, answers, references, and bookmarks | PostgreSQL |
| Privacy | [ERD](../../services/privacy/_design/privacy.erd.md) | 3019 | Visibility, contact rules, and blocks | PostgreSQL |
| User Requests | [ERD](../../services/user_requests/_design/user_requests.erd.md) | 3020 | Data requests and deletion coordination | PostgreSQL |
| Organizations | [ERD](../../services/organizations/_design/organizations.erd.md) | 3015 | Organizations, memberships, and business profiles | PostgreSQL and MongoDB |
| Teams | [ERD](../../services/teams/_design/teams.erd.md) | 3016 | Teams, memberships, roles, and permissions | PostgreSQL |
| Staff | [ERD](../../services/staff/_design/staff.erd.md) | 3017 | Scoped staff assignments | PostgreSQL |
| Authentication | [ERD](../../services/authentication/_design/authentication.erd.md) | 3001 | Credentials, sessions, recovery, and login security | PostgreSQL |
| Listings | [ERD](../../services/listings/_design/listings.erd.md) | 3003 | Housing inventory, occupancy, listings, saved homes, and publication operations | PostgreSQL and MongoDB |
| Community | [ERD](../../services/community/_design/community.erd.md) | 3005 | Connections, feeds, groups, and shared shortlists | PostgreSQL, MongoDB, and Neo4j projections |
| Messaging | [ERD](../../services/messaging/_design/messaging.erd.md) | 3006 | Conversations, members, messages, and receipts | MongoDB |
| Notifications | [ERD](../../services/notifications/_design/notifications.erd.md) | 3007 | Preferences, reminders, digests, and delivery | MongoDB |
| Households | [ERD](../../services/households/_design/households.erd.md) | 3008 | Planning, membership, checklists, and shared expenses | PostgreSQL |
| Applications | [ERD](../../services/applications/_design/applications.erd.md) | 3009 | Applications, reviews, prospects, inquiries, and tours | PostgreSQL and MongoDB |
| Rentals | [ERD](../../services/rentals/_design/rentals.erd.md) | 3010 | Leases, renewals, landlord payments, and resident services | PostgreSQL |
| Documents | [ERD](../../services/documents/_design/documents.erd.md) | 3011 | File versions, protected storage, grants, and access audit | MongoDB, PostgreSQL, and protected file storage |
| Trust | [ERD](../../services/trust/_design/trust.erd.md) | 3012 | Verification, reports, moderation, and appeals | PostgreSQL |
| Analytics | [ERD](../../services/analytics/_design/analytics.erd.md) | 3013 | Activity events and derived reports | MongoDB |
| Search | [ERD](../../services/search/_design/search.erd.md) | 3014 | Saved searches, scheduling, matching, maps, and commute estimates | MongoDB and Neo4j projections |
| GeoIP | [Service](../../services/geoip/README.md) | 3023 | Approximate network location for Gateway | Read-only DB-IP City Lite MMDB |
| Storage | [Service and agent](../../services/storage/README.md) | 3024 | Immutable object storage, node enrollment, backups, and recovery | SQLite, local disks, Garage or S3 |
| Gateway | [ERD](../../services/gateway/_design/gateway.erd.md) | 3000 | Request routing and identity context | No owned domain database |
| Graph | [ERD](../../services/graph/_design/graph.erd.md) | 3021 | Resource and relationship queries, projection workers | PostgreSQL queue and Neo4j |
| Web | [ERD](../../services/web/_design/web.erd.md) | Vite default | Response views and temporary browser state | No owned domain database |

Gateway and web have context ERDs because neither currently owns server-side business records.
Each context diagram names the actual or proposed owner of its data.
The other diagrams separate local relationships from references across service and database boundaries.

## Reading the diagrams

Each service document includes editable Mermaid `erDiagram` blocks. Some services also include SVG previews.
The SVG files also open directly in a browser without Mermaid support.
Multiple panels keep larger service models readable. Repeated entity names within one service represent the same entity.
The previews use Mermaid 11.12.0. After changing a source block, export its SVG again to keep both versions consistent.

| Notation | Meaning |
| --- | --- |
| `PK` | Primary key, or logical identifier for a document or view |
| `FK` | Foreign key within the same service and PostgreSQL schema |
| `UK` | Unique value. Composite uniqueness appears in the accompanying rules |
| `_REF` entity | External record shown for context. The service does not own another copy |
| `_ref` attribute | Reference checked through the owning service or document store, without a SQL foreign key |
| `||` | Exactly one |
| `o|` | Zero or one |
| `o{` | Zero or many |
| `|{` | One or many |
| Solid relationship | Identifying relationship, where the parent contributes to the child key |
| Dotted relationship | Non-identifying relationship. This alone does not indicate remote storage |

An attribute comment states when a value can be null. Other listed attributes are required in the proposed model.
Lifecycle rules can require values only at a specific status transition.
Diagrams show the main fields. Physical schemas define exact types, lengths, indexes, deletion rules, and audit fields.

## Shared design rules

- Accounts owns the canonical account identifiers, email assignments, primary email selection, account status, and role assignments.
- Authentication owns password hashes and session credentials. Accounts registration does not retain passwords or password hashes.
- Each service writes only its own records, even when services share one PostgreSQL server.
- PostgreSQL foreign keys stop at the service boundary. MongoDB references require application checks.
- Stable UUIDs link records across services and stores. MongoDB can use the logical document ID as `_id`.
- Monetary amounts use integer minor units and an explicit currency. Unknown amounts remain null rather than zero.
- Timestamps use UTC. Daily schedules also retain an IANA time zone and the selected local time.
- MongoDB documents include a schema version. Updates that affect projections also include a record version.
- Neo4j contains relationship projections for discovery. It cannot override current permissions, blocks, or privacy settings.
- Source services commit changes with durable events before dependent services update projections.
- Event consumers record event IDs and versions to reject duplicate or stale updates.

The event design is a proposal from Developer Guide section 4.5.
Physical outbox and consumer schemas depend on each store's transaction support and remain outside these domain ERDs.
An event record and its primary change must commit atomically before this approach can provide reliable synchronization.

## Ownership and requirements

The [ownership register](ownership.md) assigns every domain to one service and records the changes from the initial models.
The [requirements map](requirements-coverage.md) links all 46 SRS features to their owners and main entities.
Search owns saved searches and matching. Trust owns verification. Notifications owns all alert preferences and delivery.
Documents owns file bytes and grants, while each domain retains its attachment context.

[Source review](source-review.md) records the remaining product-policy and hosted-service conflicts.
The user selected the ten additional service boundaries. Schemas and runtime repositories exist. Domain APIs and workers remain unimplemented.

## Implementation status

The ten new services contain NestJS scaffolds, environment templates, package scripts, implementation records, and ERDs.
Their root endpoint returns the service name and `status: scaffold`.
Root responses retain their current behavior. All domain services now require owned database connections before listening.
Gateway routing, frontend integration, domain authorization, and workers remain future work.
The local `_imp` records distinguish schema work from pending domain behavior.
[Database setup tools](../../packages/persistence/README.md) explain installation, execution, validation, and recovery.

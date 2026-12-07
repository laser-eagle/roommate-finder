# Service data ownership

Each domain record has one authoritative service. Other services retain IDs or explicitly labeled projections.
The workspace contains twenty-three backend services and the web application.
The service boundaries are adopted for this design. Schemas and runtime repositories implement the storage boundaries. Accounts registration and Profiles provisioning are implemented; other domain APIs remain planned.
Each PostgreSQL owner has its own TypeORM DataSource and EntitySchemas. Foreign keys never cross an ownership boundary.

## Authoritative records

| Owner | Records |
| --- | --- |
| Accounts | Canonical accounts, email assignments, account roles, signup requests, activation challenges, and provisioning progress |
| Profiles | Full names, personal profiles, housing preferences, compatibility answers, references, and private saved profiles |
| Privacy | Visibility, contact rules, and account blocks |
| User Requests | Data deletion requests and per-owner fulfillment steps |
| Organizations | Organizations, organization memberships, and business profiles |
| Teams | Teams, team memberships, organization-scoped roles, permissions, and role permissions |
| Staff | Scoped staff assignments using organization membership and team role references |
| Authentication | Authentication principals, password hashes, sessions, recovery requests, and login security events |
| Listings | Properties, portfolios, buildings, units, rooms, occupancy, waitlists, advertised listings, media associations, revisions, private saved listings, and publication operations |
| Community | Connections, property follows, groups, memberships, posts, comments, reactions, collaborative shortlists, votes, and social graph projections |
| Messaging | Conversations, participation history, messages, attachment references, and message receipts |
| Notifications | Global and per-search notification preferences, channel endpoints, reminders, digests, notifications, delivery attempts, and acknowledgments |
| Households | Household membership, rules, tasks, move checklists, condition records, shared expenses, shares, and roommate reimbursements |
| Applications | Reusable application content, immutable submissions, joint applicants, review history, information requests, prospects, inquiries, follow-ups, tours, and calendar records |
| Rentals | Leases, parties, signing records, renewals, landlord charges, payments, allocations, receipts, maintenance, and announcements |
| Documents | File assets, immutable file versions, protected bytes, context bindings, recipient grants, scan results, and sensitive-access audit records |
| Trust | All verification types, verification evidence references, review history, reports, moderation actions, appeals, and enforcement receipts |
| Analytics | Deduplicated analytics events, processing checkpoints, and aggregate metric buckets |
| Search | Saved criteria, schedules, runs, attempts, match results, listing indexes, canonical result grouping, destinations, commute estimates, and compatibility projections |
| GeoIP | IP location estimates and the local read-only DB-IP City Lite database |
| Gateway | Routing and request context only. No domain database |
| Graph | Projection queue, stream checkpoints, and derived authorization relationships from owner-declared mappings |
| Web | UI views and temporary browser state only. No server-side domain database |

## Ownership changes from the initial diagrams

- Student verification moves from Accounts to Trust's general verification-case model.
- Notification preferences move from Accounts to Notifications, including per-search settings previously embedded in saved searches.
- Saved searches, criteria, schedules, attempts, results, and matching move from Listings to Search.
- Listings media stores immutable Documents references instead of storage keys or authoritative file metadata.
- User Requests coordinates account deletion through a recorded step for each affected owner.
- Listings retains occupancy. Rentals owns leases and requests occupancy reconciliation through versioned events.

## Cross-service relationships

| Source | Consumer | Contract responsibility |
| --- | --- | --- |
| Accounts registration | Profiles | Authenticated Protobuf Connect provisioning by reserved account UUID |
| Accounts | All domain services | Stable identity, account status, and account roles |
| Privacy | Profiles, Messaging, Community, Search | Current visibility, contact restrictions, and blocks |
| Organizations | Teams and Staff | Organization identity and membership status |
| Teams | Staff | Role capabilities and organization context |
| Staff | Listings, Applications, and Rentals | Organization or property access scope, checked with current membership and role |
| User Requests deletion request | Every affected owner | Idempotent cleanup or approved retention acknowledgment, including files and graph projections |
| Listings listing revision | Search | Versioned advertised facts and publication status for rebuildable search projections |
| Profiles profile update | Search | Authorized profile features and source versions for compatibility evaluation |
| Community relationship update | Search | Authorized social context. Community remains the social relationship owner |
| Search change signal | Notifications | Stable business-change key, result reference, recipient, score, and permitted summary |
| Applications approval | Rentals | Approved application reference and applicant snapshot references for an authorized lease workflow |
| Rentals lease lifecycle | Listings and Applications | Occupancy reconciliation and prospect-stage projection |
| Domain resource and recipient authorization | Documents | Context binding and grant request. Documents enforces expiry, revocation, and file availability |
| Trust action | Target owner | Versioned restriction or removal, followed by an enforcement receipt |
| Authentication, Accounts, Trust | Notifications | Protected challenge delivery. The originating service owns proof and token hashes |
| Domain events | Analytics | Minimal event facts without credentials, private content, or verification evidence |

The table defines responsibilities. The [registration guide](registration.md) describes the implemented HTTP endpoint and Profiles Protobuf method; other listed contracts remain planned.
Future event contracts need an event ID, source, resource ID, source version, occurrence time, and correlation or operation key.
Consumers reject duplicate events and stale versions. Sensitive reads also check current permissions against authoritative records.

## Storage and consistency

SQL foreign keys refer only to records within one service's PostgreSQL schema.
References across services or stores use stable IDs and explicit owner checks, even when services share a database server.
MongoDB relationships use document validation, unique indexes, and application checks. They do not imply SQL foreign keys.
Embedded array items belong to their containing document. Their parent relationship is implicit in the document structure.

Community owns authoritative social records and their Neo4j social projections.
Search owns compatibility nodes and relationships and reads authorized Community context.
Separate graph labels and relationship namespaces prevent either owner from overwriting the other's records.
Graph data never overrides Privacy blocks, private membership, or source deletion.

Source changes require an atomic durable event mechanism before asynchronous projections can be reliable.
Graph captures account and personal profile writes with transactional PostgreSQL triggers. It projects both `owns` and `owned_by` from the profile’s `account_uuid`.
The [Graph service](../../services/graph/README.md) documents query, replay, and reconciliation behavior.

## Files payments and notifications

Documents owns bytes and immutable versions. Each domain owns the purpose and authorization context of its attachment.
An application snapshot, signed lease, or verification case cannot silently change when a newer file version appears.
Recipient access requires both current domain authorization and an active Documents grant when the binding is private.

Households records roommate expenses and reimbursements. Rentals records landlord obligations and payment allocations.
A household expense can reference a rental charge without creating a second landlord charge or a second payment.
Manual records do not prove that money moved through the application.

Notifications owns global and per-search delivery settings. Search owns scheduling and relevance criteria.
A recurring search emits a new alert candidate only for an eligible business change, not for an unchanged retry or daily run.
Quiet hours and delivery retries cannot alter the source business transaction.

## Remaining product decisions

The self-hosted guide conflicts with SRS requirements for hosted channels, automated verification, managed signing, and payment collection.
The new services own those domains, but ownership does not resolve those feature-scope conflicts.
Scoring weights, routing data, public access, retention periods, and lifecycle policies remain explicit implementation prerequisites.

Profiles stores all personal profile records in PostgreSQL. Accounts does not own `full_name` or other profile fields. No MongoDB profile store exists.

Each account requires one personal profile. Profiles stores the association in the required, unique `personal_profile.account_uuid` field. Registration provisions the profile before Accounts inserts the account. Role assignments and rental participation remain separate from the personal profile.

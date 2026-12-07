# SRS feature ownership and design coverage

This map uses all 46 features in SRS section 7.1. Every feature now has an assigned owner.
The listed models describe design coverage, not implemented functionality or passed acceptance tests.
Physical current schemas exist. Domain APIs, authorization, and worker behavior remain future implementation work.

| SRS ID | Feature | Service owners | Main records or behavior |
| --- | --- | --- | --- |
| 1 | Household Planning Tools | [households](../../services/households/_design/households.erd.md) | Household, member, rule, task, assignee |
| 2 | Housing Preference Profiles | [profiles](../../services/profiles/_design/profiles.erd.md) | Housing preference table |
| 3 | Professional Business Profiles | [organizations](../../services/organizations/_design/organizations.erd.md), [listings](../../services/listings/_design/listings.erd.md), [trust](../../services/trust/_design/trust.erd.md) | Business profile, organization, portfolio, business verification |
| 4 | Personal Profiles | [profiles](../../services/profiles/_design/profiles.erd.md), [accounts](../../services/accounts/_design/accounts.erd.md) | Relational personal profile and account identity |
| 5 | Move-in and Move-out Checklists | [households](../../services/households/_design/households.erd.md), [documents](../../services/documents/_design/documents.erd.md) | Checklist, item, condition record, file version |
| 6 | Multiple Listing Types | [listings](../../services/listings/_design/listings.erd.md), [households](../../services/households/_design/households.erd.md) | Listing, property, unit, room, household reference |
| 7 | Accessible, Mobile-friendly Interface | [web](../../services/web/_design/web.erd.md) | UI behavior and response views. No extra durable entity |
| 8 | Activity Feed | [community](../../services/community/_design/community.erd.md), [documents](../../services/documents/_design/documents.erd.md), [trust](../../services/trust/_design/trust.erd.md) | Post, comment, reaction, attachment, moderation action |
| 9 | Connections and Following | [community](../../services/community/_design/community.erd.md) | Connection, connection event, property follow, social projection |
| 10 | Detailed Listing Pages | [listings](../../services/listings/_design/listings.erd.md), [households](../../services/households/_design/households.erd.md), [documents](../../services/documents/_design/documents.erd.md), [trust](../../services/trust/_design/trust.erd.md) | Listing content, costs, media references, household facts, badges |
| 11 | Multi-role Accounts | [accounts](../../services/accounts/_design/accounts.erd.md), [authentication](../../services/authentication/_design/authentication.erd.md), [registration](../../services/accounts/_design/registration.erd.md) | Account role, auth principal, signup request |
| 12 | References and Endorsements | [profiles](../../services/profiles/_design/profiles.erd.md), [trust](../../services/trust/_design/trust.erd.md) | Profile reference, report, moderation action, appeal |
| 13 | Roommate Compatibility Profiles | [profiles](../../services/profiles/_design/profiles.erd.md), [search](../../services/search/_design/search.erd.md) | Versioned profile answers and compatibility evaluation |
| 14 | Favorites and Private Notes | [profiles](../../services/profiles/_design/profiles.erd.md), [listings](../../services/listings/_design/listings.erd.md) | Saved profile and saved listing with private notes |
| 15 | Side-by-side Comparisons | [web](../../services/web/_design/web.erd.md), [listings](../../services/listings/_design/listings.erd.md), [search](../../services/search/_design/search.erd.md) | Derived comparison rows from listing facts and estimates |
| 16 | Multichannel Alerts | [notifications](../../services/notifications/_design/notifications.erd.md) | Notification, endpoint, delivery, attempt, digest. External channels remain conditional |
| 17 | Reusable Rental Applications | [applications](../../services/applications/_design/applications.erd.md), [documents](../../services/documents/_design/documents.erd.md) | Reusable profile, immutable snapshot, applicant, application document |
| 18 | Community Groups | [community](../../services/community/_design/community.erd.md), [trust](../../services/trust/_design/trust.erd.md) | Group, member, post, community role, moderation action |
| 19 | Listing Management Dashboard | [listings](../../services/listings/_design/listings.erd.md), [documents](../../services/documents/_design/documents.erd.md) | Listing operation, item outcome, import source version |
| 20 | Shared Expense Tracking | [households](../../services/households/_design/households.erd.md), [notifications](../../services/notifications/_design/notifications.erd.md) | Expense, fixed shares, reimbursement, reminder |
| 21 | Resident Service Portal | [rentals](../../services/rentals/_design/rentals.erd.md), [listings](../../services/listings/_design/listings.erd.md), [documents](../../services/documents/_design/documents.erd.md), [notifications](../../services/notifications/_design/notifications.erd.md) | Maintenance request, update, attachment, announcement, audience |
| 22 | Secure Document Sharing | [documents](../../services/documents/_design/documents.erd.md) | File version, context binding, recipient grant, access audit |
| 23 | Multiple Saved Searches | [search](../../services/search/_design/search.erd.md) | Saved search with independent target and criteria |
| 24 | Student Identity Verification | [trust](../../services/trust/_design/trust.erd.md), [documents](../../services/documents/_design/documents.erd.md), [notifications](../../services/notifications/_design/notifications.erd.md) | Student verification case, challenge, evidence, review, expiry |
| 25 | Transparent Cost Breakdowns | [listings](../../services/listings/_design/listings.erd.md) | Cost component, category, frequency, currency, estimate flag |
| 26 | Advanced Search Filters | [search](../../services/search/_design/search.erd.md), [listings](../../services/listings/_design/listings.erd.md) | Criteria and indexed listing projections |
| 27 | Analytics and Administrative Tools | [analytics](../../services/analytics/_design/analytics.erd.md), [trust](../../services/trust/_design/trust.erd.md), [accounts](../../services/accounts/_design/accounts.erd.md) | Analytics event, metric bucket, moderation queues, administrative scope |
| 28 | Collaborative Searches | [community](../../services/community/_design/community.erd.md), [search](../../services/search/_design/search.erd.md) | Shared search, member preferences, shortlist, comment, vote |
| 29 | Team Roles and Permissions | [organizations](../../services/organizations/_design/organizations.erd.md), [teams](../../services/teams/_design/teams.erd.md), [staff](../../services/staff/_design/staff.erd.md) | Organization member, team, team member, team role, permission, scoped assignment |
| 30 | Unit and Vacancy Management | [listings](../../services/listings/_design/listings.erd.md), [rentals](../../services/rentals/_design/rentals.erd.md) | Building, unit, room, occupancy, waitlist, lease event |
| 31 | Map and Commute Search | [search](../../services/search/_design/search.erd.md), [listings](../../services/listings/_design/listings.erd.md) | Location projection, destination, route estimate, data version |
| 32 | Private and Group Messaging | [messaging](../../services/messaging/_design/messaging.erd.md), [privacy](../../services/privacy/_design/privacy.erd.md), [documents](../../services/documents/_design/documents.erd.md) | Conversation, member, message, receipt, attachment, block check |
| 33 | Reporting and Moderation | [trust](../../services/trust/_design/trust.erd.md) | Report, case, action, appeal, enforcement receipt |
| 34 | Privacy and Security Controls | [privacy](../../services/privacy/_design/privacy.erd.md), [user_requests](../../services/user_requests/_design/user_requests.erd.md), [accounts](../../services/accounts/_design/accounts.erd.md), [authentication](../../services/authentication/_design/authentication.erd.md), [documents](../../services/documents/_design/documents.erd.md), [trust](../../services/trust/_design/trust.erd.md) | Privacy, block, session, grant, deletion request and per-owner step |
| 35 | Notification Preferences | [notifications](../../services/notifications/_design/notifications.erd.md) | Global and per-search preferences, quiet hours, thresholds, digests |
| 36 | Prospective Renter Management | [applications](../../services/applications/_design/applications.erd.md) | Prospect, inquiry, stage event, follow-up, staff note |
| 37 | Required Criteria versus Preferences | [search](../../services/search/_design/search.erd.md) | Criterion priority and preference weight |
| 38 | Search History and Reliability | [search](../../services/search/_design/search.erd.md), [notifications](../../services/notifications/_design/notifications.erd.md) | Run, attempt, historical result, delivery and acknowledgment |
| 39 | Tour Scheduling | [applications](../../services/applications/_design/applications.erd.md), [notifications](../../services/notifications/_design/notifications.erd.md) | Slot, appointment, attendee, calendar invitation, reminder |
| 40 | Application Review Workflow | [applications](../../services/applications/_design/applications.erd.md), [documents](../../services/documents/_design/documents.erd.md) | Review, information request, response, status event, authorized document |
| 41 | Daily Search Scheduling | [search](../../services/search/_design/search.erd.md) | Local schedule, IANA zone, pause state, occurrence key |
| 42 | Explainable Match Scores | [search](../../services/search/_design/search.erd.md), [profiles](../../services/profiles/_design/profiles.erd.md), [community](../../services/community/_design/community.erd.md) | Compatibility edge, versioned criteria, result explanation, social context |
| 43 | Identity and Listing Verification | [trust](../../services/trust/_design/trust.erd.md), [accounts](../../services/accounts/_design/accounts.erd.md), [listings](../../services/listings/_design/listings.erd.md), [documents](../../services/documents/_design/documents.erd.md) | Typed verification case, evidence, reviewer, expiry, badge view |
| 44 | Lease and Renewal Workflows | [rentals](../../services/rentals/_design/rentals.erd.md), [documents](../../services/documents/_design/documents.erd.md), [notifications](../../services/notifications/_design/notifications.erd.md) | Lease, party, signing request, renewal offer and response. Managed signing remains conditional |
| 45 | New and Updated Listing Detection | [search](../../services/search/_design/search.erd.md), [listings](../../services/listings/_design/listings.erd.md), [notifications](../../services/notifications/_design/notifications.erd.md) | Listing revision, canonical grouping, change signal, stable alert key |
| 46 | Rent Collection and Payment Records | [rentals](../../services/rentals/_design/rentals.erd.md), [notifications](../../services/notifications/_design/notifications.erd.md) | Charge, payment, allocation, adjustment, receipt. Real payment processing remains conditional |

## Remaining requirements decisions

The [ownership register](ownership.md) specifies authoritative records and cross-service coordination.
The [source review](source-review.md) retains conflicts concerning public browsing, hosted providers, activation, retention, and matching policies.
Assigned ownership does not resolve those conflicts or reduce the SRS scope silently.

Features 7 and 15 primarily describe UI behavior derived from source records.
Features 16, 24, 31, 43, 44, and 46 depend on delivery, verification, routing, signing, or payment policies that remain unresolved.
The self-hosted baseline supports in-app notifications, authorized review, manual payment records, and uploaded signed documents.
It does not implement every hosted integration described in the earlier SRS.

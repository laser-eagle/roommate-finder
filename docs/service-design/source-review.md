# Source review and design decisions

The review uses the course folder below and the current repository:

```text

C:\Users\Robert\Documents\Rocks\Thinkin Rocks\2026 - 3 - Fall\CECS 491A

D:\Dev\Projects\Roommate Finder

```

The initial review found six service directories. The user subsequently selected ten additional service boundaries, including Search.

The [service index](README.md) lists the current services.

Infrastructure databases, mail, VPN, and administrative deployment tools are supporting systems, not additional application domain services in this package.

## Source catalog

| Source | Location | Design evidence |

| --- | --- | --- |

| Developer Guide | [Developer Guide Document.docx](<C:/Users/Robert/Documents/Rocks/Thinkin Rocks/2026 - 3 - Fall/CECS 491A/Developer Guide Document.docx>) | Sections 2.4, 3.4, 4.1-4.5, 6.1-6.9, and 7.3 define storage responsibilities and unresolved decisions |

| SRS | [Software Requirements Specification](<C:/Users/Robert/Documents/Rocks/Thinkin Rocks/2026 - 3 - Fall/CECS 491A/Archive/Software Requirements Specification Assignment(1).docx>) | Use cases, 46 features in section 7.1, constraints, and conceptual relationships in section 8 |

| SDD | [Roommate Finder Design Document.docx](<C:/Users/Robert/Documents/Rocks/Thinkin Rocks/2026 - 3 - Fall/CECS 491A/Archive/Roommate Finder Design Document.docx>) | Section 4.1 and Figure 9 supply the original logical ERD |

| Prototype | [Prototype Document.docx](<C:/Users/Robert/Documents/Rocks/Thinkin Rocks/2026 - 3 - Fall/CECS 491A/Prototype Document.docx>) | Frontend-only state, feature coverage, and proposed household expense records in section 3.5 |

| User Manual | [User Manual Document.docx](<C:/Users/Robert/Documents/Rocks/Thinkin Rocks/2026 - 3 - Fall/CECS 491A/User Manual Document.docx>) | User workflows for signup, roles, verification, housing, and privacy |

| Test Specification | [Test Specification Document.pdf](<C:/Users/Robert/Documents/Rocks/Thinkin Rocks/2026 - 3 - Fall/CECS 491A/Test Specification Document.pdf>) | Access, money, listing consistency, and verification acceptance expectations |

| Early feature list | [Project Features.pdf](<C:/Users/Robert/Documents/Rocks/Thinkin Rocks/2026 - 3 - Fall/CECS 491A/Archive/Project Features.pdf>) | Original 45-feature scope, before the SRS renumbering |

| Early feature table | [Project Features Table.pdf](<C:/Users/Robert/Documents/Rocks/Thinkin Rocks/2026 - 3 - Fall/CECS 491A/Archive/Project Features Table.pdf>) | Original feature groups and estimates |

| Existing conceptual model | [Conceptual data table](../conceptual-data-table.md) | Supporting domain terminology, without physical storage or service boundaries |

The review also inspected the presentation text and contribution-evaluation materials.

Those materials provide context but do not define additional service schemas.

Archived guide copies and temporary build outputs do not override the root developer guide.

The original SDD ERD and all four reproduced developer-guide panels received direct image inspection.

Word and PDF text extraction supplied the feature and storage requirements.

Section names provide Word references because pagination can change between document renderings.

## Existing implementation

The five original backend services return `Hello World!`. The ten new backends return their service name and `status: scaffold`.

The local `_imp` files describe startup, environment loading, ports, and starter endpoints.

The initial review found no domain migrations or database entities.

Native schemas and initialization now exist under each domain service's `src/persistence` folder.

The web account and listing types are presentation models.

Saved homes use `sessionStorage`. These behaviors do not establish backend persistence or access enforcement.

The course prototype describes more screens than this checkout contains, so it cannot substitute for inspection of the current code.

The implementation guide requires unknown decisions to remain explicit.

Every ERD remains a proposed model. All domains now have an assigned owner in the requirements map.

No source document names an exact boundary between Accounts, Authentication, Registration, and Listings.

## Conflicts and adopted assumptions

| Subject | Evidence and conflict | Treatment in these ERDs |

| --- | --- | --- |

| Authentication | Guide sections 2.2 and 3.2 mention Firebase. Sections 2.4, 3.4, 6.1, and 7.3 explicitly require local credentials and sessions | Model self-hosted Authentication and record Firebase as conflicting older text |

| Hosted services | SRS and prototype include hosted authentication, maps, payments, signing, and multichannel delivery. Guide section 3.4 excludes hosted application services | Do not assume provider records. Keep affected delivery and payment scope unresolved |

| Feature numbering | Early materials list 45 features. SRS section 7.1 lists 46, including student verification and revised numbering | Use SRS feature numbers in the coverage matrix |

| Signup verification | SRS UC-1.1 and the manual require email verification. The guide leaves self-hosted activation unresolved | Include conditional proof records without assuming a provider or claiming email ownership |

| Student verification | SRS UC-3.3 uses campus email or third-party checks. Guide section 6.9 proposes administrator review | Model review evidence, reviewer, expiry, and method. Delivery and proof rules remain open |

| Public browsing | SDD and manual permit visitors. SRS UC-3.1 and UC-2.2 require login | Public requests can lack sessions. The endpoint access policy remains open |

| Application status | SDD uses confirmed for submission. SRS and guide use Submitted | Reserve Submitted for the future application model. No application owner exists yet |

| Joint applications | SRS Feature 17 requires joint applications. UC-2.3 leaves their phase open | The future application ERD must address multiple applicants explicitly |

| Storage boundaries | SDD draws logical relationships as if they share one model. Guide sections 4.2-4.5 allocate data across three stores | Use SQL FKs only within one service and store. Mark external references separately |

| Property ownership | SDD connects properties to organizations. Individual landlord accounts also appear in requirements | Propose organization or individual ownership, with exactly one ownership context |

| Graph storage | Guide names Neo4j projections but no graph service. The initial repository had no matching service | Community owns social projections. Search owns compatibility projections. Preserve domain IDs and source versions |

| Scope of services | Course documents discuss domains and proposed API groups. The initial repository had six service directories | The user adopted ten initial additional boundaries and later split Organizations, Teams, Staff, Profiles, Privacy, and User Requests from Accounts. The ownership register defines all twenty-one |

## Source relationships preserved

- One account can have many role assignments and at most one profile of each defined type.

- Student verification records retain the subject and optional reviewing account.

- Organizations have members and properties. Staff permissions refine the original membership role.

- A property can have many listings. Units and rooms refine its advertised inventory.

- Accounts save listings and searches. Saved notes belong to their author.

- Passwords and sessions are extensions from the revised developer guide, rather than fields copied from the original ERD.

- The source conversation, community, application, and roommate-match entities remain required, with owners and ERDs linked in the requirements map.

## Decisions required before implementation

1. Implement the adopted [ownership boundaries](ownership.md) through versioned APIs, schemas, and event contracts.

2. Resolve activation, recovery, first-admin creation, and hosted-service conflicts across the course documents.

3. Select physical schemas, indexes, transaction boundaries, and cross-service event contracts.

4. Define deletion and retention for accounts, documents, security events, and historical search data.

5. Define scoring, missing-answer treatment, time-zone transitions, duplicate listings, and scheduling limits.

6. Define property ownership, room capacity, publication target rules, and scoped permission checks.

These are future implementation decisions. The ERDs remain usable for review without treating unresolved details as existing behavior.


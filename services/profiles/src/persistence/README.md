# Profiles persistence

Full names and personal profile content, housing preferences, compatibility answers, references, and private saved profiles.

Search consumes authorized, versioned answers and owns derived scores. Trust owns moderation decisions about references. Privacy owns visibility and blocking. Saved notes remain private to their author. Account UUIDs require remote existence and authorization checks.

Owned records: `profile_reference`, `saved_profile`, `personal_profile`, `housing_preference`, `compatibility_profile`, `profile_education`, `profile_employment`, `compatibility_questionnaire`, `compatibility_question`, `compatibility_option`, `compatibility_answer`.

See the [ERD](../../_design/profiles.erd.md), [runtime guide](../../../../packages/persistence/runtime.md).

Run `db:plan` and `db:init` after building to initialize fresh prototype storage. Runtime uses separate credentials and never changes schemas.

## PostgreSQL ownership

All profile models use the `profiles` PostgreSQL schema. Runtime startup requires only `POSTGRES_RUNTIME_URL`.
`personal_profile.full_name` is the sole profile name. Accounts owns no name fields.
The three root profile types have stable UUIDs and unique account references. History rows use their own UUIDs; questionnaire records and answers use composite keys.

Core fields use typed SQL columns and database constraints. The existing flexible lists use JSONB arrays with array constraints.
Interests and housing preference lists remain JSONB arrays. Education, employment, and compatibility answers use related SQL records.
No profile is stored as a whole JSON document. SQL bigint values, including money and versions, use decimal strings in the TypeScript API.


## Record lifecycle and validation

The personal, housing, and compatibility records have creation and update timestamps. Inserts default both timestamps to the database time.
Writers set `updated_at` and increment `version` together when editing; updates must use the expected version to reject stale writes.
The database rejects update timestamps before creation, blank supplied full names, blank reference text or relationship types, and non-array saved-profile labels.
A missing full name remains null. A name is self-reported and does not imply identity verification.
Education, employment, and compatibility records use explicit field contracts and local foreign keys.
Privacy owns visibility and blocking, Trust owns verification and moderation, Documents owns file assets, and Search owns derived matches.

## Personal profile history

`personal_profile` is the person-level root for every account, independent of their current activity or roles.
Each root can own many `profile_education` and `profile_employment` entries. No entries means no history supplied; profile creation does not require either history.
Education records identify the institution, optional qualification and field of study. Employment records identify the organization, job title, and optional employment type.
Both histories have optional start/end dates, an explicit current flag, optional description, timestamps, and a revision.
Dates represent known calendar dates; leave unknown dates null rather than inventing them. Current entries cannot have an end date; known end dates cannot precede known start dates.
These records are self-reported. They neither establish identity nor prove credentials or employment. Trust retains verification ownership.

## Compatibility questionnaire contract

`compatibility_questionnaire` identifies an edition by its positive version number and title.
`compatibility_question` belongs to an edition and defines a question code, prompt, category, display order, and completion requirement.
`compatibility_option` belongs to a specific edition and question; it defines a choice code, label, and display order.
`compatibility_answer` stores one selected choice per profile/question, with timestamps and revision. An unanswered question has no answer row.
The initial contract is single choice, including categorical choices and labeled scales. Free text, numeric input, and multiple selections are not supported by this contract.
Composite foreign keys require the answer's profile, question, and choice to use the same edition. An option from another question is invalid.
The runtime role can read questionnaire definitions but cannot write them. Definitions are administered separately; changes in meaning require a new edition.
No questionnaire content is invented or seeded. Product owners must define the actual questions and choices before collecting answers.
Draft profiles may omit required questions. A future completion workflow must enforce question requirements; a database insert does not claim completion.
Changing editions requires replacing existing answers and changing the profile edition within one transaction. Preserve the old edition in any downstream snapshot that needs historical meaning.
Search owns scoring and uses the profile revision plus questionnaire edition; updating child answers must also increment the parent profile revision in the same application transaction.

## Repository and deletion behavior

Each entity uses a native TypeORM repository. Transaction callbacks obtain repositories from their supplied EntityManager.
Local foreign keys restrict deletion of referenced records. The deletion workflow must remove history and answers before their parents; no cross-service cascade is implied.
Tests cover multiple history entries, date and text validation, stale revisions, missing parents, invalid choices, mixed editions, duplicate answers, transaction rollback, and catalog runtime grants.

## One personal profile per account

Every account requires one personal profile. Profiles stores the association in the required, unique `personal_profile.account_uuid` field.
The association remains the same when a person rents, seeks a roommate, owns housing, or manages property. Profiles has no renter discriminator or fixed profile-role field.
Account role assignments and domain participation represent those activities. Housing and compatibility records are optional extensions rather than prerequisites for a person's profile.
`PersonalProfileRepository.ensureForAccount` creates a minimal profile without requiring a name, education, or employment. Repeated calls return the existing profile without overwriting its contents.
Accounts' internal `AccountProvisioner` ensures that profile first, then writes the pending account and primary email atomically. Retries reuse stable account/email UUIDs and reject conflicting payloads.
The databases remain separate: these constraints enforce required references and local uniqueness, not cross-service existence. Creation uses the internal provisioning flow with the authenticated Profiles Connect adapter.
The authenticated Connect transport is implemented. Credential provisioning is implemented in Authentication. Activation workers remain unimplemented. A failure before account creation can leave a profile reserved for retry; cleanup must check Accounts before removing it. Ordinary profile editing must not unlink or delete the account's profile.

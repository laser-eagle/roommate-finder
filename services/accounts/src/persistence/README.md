# Accounts persistence

Canonical account identity, email verification state, account lifecycle, and account roles.

Accounts owns lifecycle state. User Requests coordinates deletion. Accounts applies its own lifecycle transition and cleanup. Authentication retains credentials and sessions. PostgreSQL is the only database dependency. HTTP startup also requires the internal service token and Profiles URL.

Owned records: `account`, `account_email`, `role`, `account_role`, `registration_request`, `requested_role`, `activation_challenge`, `provisioning_step`.

The role catalog permits renter, roommate seeker, landlord, and property manager. Administrative identities are managed separately.

See the [ERD](../../_design/accounts.erd.md), [runtime guide](../../../../packages/persistence/runtime.md).

Run `db:plan` and `db:init` after building to initialize fresh prototype storage. Runtime uses separate credentials and never changes schemas.

`full_name` belongs to Profiles. Accounts records contain no profile content.

## Multiple emails and history

`account.primary_email_id` references the primary `account_email.id`. Address text and verification belong to each assignment.
The schema supports several current addresses and retains removed addresses with `deleted_at`.
Changing the primary and removing its predecessor use one repository transaction. Account creation and its first email also use one transaction.
`AccountEmailRepository.remove(emailId, manager?)` soft deletes. `findActive(accountId, options?)` excludes historical records. Native `find` with `sqlPage` supports explicit history queries.

Current addresses are globally unique after lowercase and whitespace normalization. Removed records cannot be edited or restored.
An address can be assigned again through a new record, without inheriting historical verification.
A non-deleted account cannot select a removed or foreign email. The database serializes concurrent selection and removal.

Runtime grants exclude physical email deletion. Deletion or anonymization under an approved retention policy requires a separate administrative operation.
Authentication must not use removed addresses as active login or recovery destinations. Historical addresses support restricted review, not automatic proof of identity.

- [x] Store addresses and verification on each email assignment.
- [x] Retain previous assignments after soft deletion and re-addition.
- [x] Reject primary emails from another account or from removed assignments.
- [ ] Implement authorized email-management endpoints and verification delivery.

## Select a primary and remove its predecessor

The replacement must already belong to the same account and remain current. The database verifies both conditions at commit.
The caller must authorize this operation and enforce the email-verification policy before this transaction.

```ts
await source.transaction(async manager => {
  const accounts = manager.getRepository(AccountEntity);
  const result = await accounts.update(
    { ...primaryKey(accounts, { id: accountId }), version },
    { primary_email_id: replacementEmailId, updated_at: new Date(), version: version + 1 },
  );
  if (result.affected !== 1) throw new Error('Account changed; reload it.');
  await emailOperations.remove(previousEmailId, manager);
});
```

A new assignment requires a new numeric `id` and public `uuid`. Re-adding a removed address never restores the old assignment or its verification.

## Required personal profile

Profiles owns the association through the required, unique `personal_profile.account_uuid`. Every account requires a personal profile, regardless of its roles.
The internal `AccountProvisioner.createPending` calls the Profiles provisioning contract before inserting the account and its primary email in one local transaction. Profiles failures and mismatched responses prevent account creation.
The provisioner returns the profile UUID from Profiles for the `personalProfileUuid` field in the registration response. Retries return the same UUID and preserve profile details and account state.
Accounts rejects conflicting IDs or email details. A failed local transaction can leave a profile for a later retry.
The registration endpoint invokes the provisioner through an authenticated Protobuf Connect client. Authentication creates a password credential or OAuth identity through a second Connect call. The account stays pending until email verification succeeds.
Direct SQL and low-level repositories cannot validate another service's database. Creation workflows must use this boundary; deletion and reassignment require coordinated lifecycle handling.

## Registration ownership

Accounts owns the request, requested roles, activation challenges, and provisioning steps. The active endpoint stores reserved IDs and a payload fingerprint, creates a personal profile, and writes pending account state. Accounts stores the verification token digest and records its delivery and consumption. Successful verification updates the original primary email and the account in one transaction. See the [registration guide](../../../../docs/service-design/registration.md) for the API and failure contract.

# AccountProfile

## Metadata

- Status: `in-progress`
- Scope: Personal details for the signed-in account
- Updated: 2026-12-12
- File: `AccountProfile.tsx` (uses `AccountEmails.tsx`)

## Purpose and requirements

- [x] Show the session account's full name, or "Unavailable" when it has none.
- [x] Offer Edit name, which opens an inline name form prefilled with the current name.
- [x] Require a nonblank name of at most 200 characters; disable Save name while blank or saving.
- [x] Save the name through the Gateway (`account.profile.setFullName`), refresh the session, close the form, and announce "Name saved."
- [x] Show a save failure as an alert and keep the form open; Cancel closes it without saving.
- [x] Show the account's email addresses through AccountEmails (add, edit primary, make primary, resend verification).

## Usage and design

```tsx
<AccountProfile account={identity} />
```

`account` is the session `Account`. The component owns only edit state (editing flag, draft name, saving, message, error); the server owns the saved name.
The name input receives focus when editing starts.
AccountsView renders the Member profile panel (View profile) below this component; see AccountsView.imp.md.

## Decisions

- The prototype's mock display name, city, and introduction fields and the locked/verify-to-edit flow were removed in favor of real account data. Full name stays private; the public preview shows only the first name.

## Testing and acceptance

- [x] The saved name uses the Gateway-confirmed value, and gateway denials map to errors (`Account.test.mjs`).
- [x] Email list loads, mutations, retries, and read-only denials behave as specified (`Account.test.mjs`).
- [ ] Browser check: saving a name updates the displayed name; a rejected save shows the error and keeps the draft.

## Limitations

Avatar uploads and public profile fields beyond the name are not implemented.

# PersonalDetailsAuthDialog

## Metadata

- Status: `blocked`
- Updated: 2026-12-12
- Scope: step-up verification dialog (email code) for sensitive account edits
- Files: `PersonalDetailsAuthDialog.tsx`, `personalDetailsAuth.mock.ts`, `personalDetailsAuth.test.mjs`

## Purpose and requirements

- [x] Explain why verification is required and show the destination email.
- [x] Require an explicit Send code action before collecting a code.
- [x] Collect a six-digit code with numeric keyboard and one-time-code autocomplete.
- [x] Reject expired codes and stop verification after three incorrect attempts.
- [x] Offer a new challenge after expiry or failed attempts.
- [x] Call `onVerified` only on successful verification; dismissal never calls it.
- [x] Keep fixture details and implementation notices outside customer-facing copy.
- [ ] Be used by a page for a sensitive edit.
- [ ] Use server-issued challenges, real delivery, session binding, and rate limits.

## Usage and design

```tsx
<PersonalDetailsAuthDialog email={email} onVerified={grantEditing} onClose={dismiss} />
```

No page currently renders this dialog. The account page's verify-to-edit flow was removed when Personal details moved to real account data (see Decisions).

The dialog owns the current challenge, code, attempts, and feedback. Reopening starts at the send-code step.
PreviewDialog supplies focus containment, Escape dismissal, and opener focus restoration.
The code field receives focus when the challenge begins. Errors use an alert region.

The fixture adapter accepts only `482631`. It sends no email and is not secure authentication.
Challenges expire after five minutes and allow three incorrect attempts. New challenges reset the attempt count.
`canEditPersonalDetails(expiresAt)` checks a local edit-authorization window; it has no current caller in a page.

## Decisions

- **Removed from the account page.** The merged account redesign saves the name and emails through the Gateway with server-side authorization, so the fixture lock/unlock flow was dropped. The component is retained for possible future step-up verification; it should be deleted if no consumer adopts it.

## Testing and acceptance

- [x] Wrong and incomplete codes do not authorize editing.
- [x] Even a correct code is rejected at challenge expiry or after attempt exhaustion.
- [x] Zero, expired, and missing edit authorization fail write eligibility.

## Production requirements and open questions

- [ ] Should step-up verification be required for email or name changes, or should this component be deleted?
The server must bind challenges and recent-auth grants to the signed-in account and operation, and enforce expiry, replay prevention, retries, resend throttling, and authorization on writes.

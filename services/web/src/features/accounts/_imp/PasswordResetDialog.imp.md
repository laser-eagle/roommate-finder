# PasswordResetDialog

## Metadata

- Status: `blocked`
- Scope: in-page password reset request dialog (unused)
- Updated: 2026-12-12
- File: `PasswordResetDialog.tsx`

## Purpose and usage

Show a reset-link request and confirmation for a known email address.
The component receives `email` and `onClose`.

```tsx
<PasswordResetDialog email={accountEmail} onClose={closeDialog} />
```

No page currently renders this dialog. The account page's Password reset action was removed; password recovery is served by PasswordRecoveryView at `/forgot-password` and `/reset-password`.

## Requirements and design

- [x] Identify the destination email before the user submits.
- [x] Explain that the current password works until the user chooses a new one.
- [x] Provide Cancel and Send reset link actions.
- [x] Change the heading to Check your email after submission.
- [x] Show email instructions and a Done action in the confirmation state.
- [x] Collect no passwords or other credentials.
- [ ] Send a real reset request (or be deleted in favor of PasswordRecoveryView).

The component owns a local sent flag. Closing the dialog removes that state.
Reopening starts at the request screen. The confirmation replaces the form and focuses Done.
PreviewDialog provides modal semantics, focus containment, Escape, and opener focus restoration.

## Decisions

- **Superseded by PasswordRecoveryView.** The merged account redesign routes password recovery through the Gateway-backed `/forgot-password` page, so the simulated dialog was removed from Security & privacy.

## Testing and acceptance

- [x] Send reset link shows the email confirmation and focuses Done.
- [x] Done closes the dialog. Reopening restores the request screen.
- [x] The dialog fits at 320px without horizontal overflow.

## Limitations and open questions

The dialog performs no network requests, sends no email, and changes no credentials.
- [ ] Delete this component, or reuse it with a real request?

# AccountSecurity

## Metadata

- Status: `in-progress`
- Scope: Security & privacy section
- Updated: 2026-12-12
- File: `AccountSecurity.tsx`

## Purpose and requirements

- [x] Show the sign-in email of the session account.
- [x] Show Student verification: a Verify student status button, or the verified-student badge with the school and expiration once verified.
- [x] Provide a "Show my profile" visibility switch with save and discard actions.
- [x] Identify full name, email address, and housing preferences as private information.
- [x] Show the current session ("This browser", Active now).
- [x] Offer Sign out of all devices behind a confirmation dialog.

## Usage and design

```tsx
<AccountSecurity email={identity.email} visible={draft.privacy.profileVisible} dirty={dirty}
  onChange={setVisible} onSave={save} onDiscard={discard}
  student={student} onVerifyStudent={openStudentDialog} />
```

Served at `/account/security`. The parent owns visibility, student state, and StudentVerificationDialog.
The switch calls `onChange` without saving. Form submission calls `onSave`; AccountSaveBar offers Discard.
Sign out of all devices opens a PreviewDialog ("Sign out of all devices?") with Cancel and confirm. Confirming calls session `logout('all-devices')`, shows "Signing out…", and on success navigates to `/listings` (replace). A failure shows the error message as an alert and re-enables the button.
The current-session row is static; it does not list other devices.

## Decisions

- The prototype's in-page Password reset action was removed; password recovery is served by PasswordRecoveryView at `/forgot-password`.

## Testing and acceptance

- [x] Discard restores the saved visibility setting.
- [x] Verifying student status shows the badge with school and expiry.
- [ ] Sign out of all devices: Cancel keeps the session; confirm signs out and leaves the account page; failure shows an alert.

## Limitations

Profile visibility and student verification are local prototype state. Other active sessions are not listed.

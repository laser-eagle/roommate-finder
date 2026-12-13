# AccountsView

## Metadata

- Status: `in-progress`
- Milestone: signed-in account page
- Updated: 2026-12-12
- Routes: `/account/personal`, `/account/preferences`, `/account/notifications`, `/account/security`, `/account/moderation`
- Files: `AccountsView.tsx`, `AccountsView.css`, `AccountProfileDialog.tsx`, `AccountModeration.tsx`, `accounts.mock.ts`, `useAccountRoute.ts`

## Purpose and scope

Provide the signed-in member's account page: personal details, housing preferences, email notifications, security and privacy, and moderation decisions.
Personal details (name and email addresses) come from the real session `Account` and are saved through the Gateway. Housing, notification, privacy, student verification, references, and moderation remain local prototype state seeded from `accounts.mock.ts`.

## Requirements

- [x] Render only for a signed-in session; App guards `/account/*` with `RequireSession` and keys the view by account UUID.
- [x] Show a left `account-nav` list of the five sections, each with an icon and a distinct URL, marking the current one with `aria-current`.
- [x] Show a second "More" nav group linking to My applications (`/applications`), Household planning (`/household`), Manager workspace (`/managers`), and Admin tools (`/admin/reports`).
- [x] Show the section label as the page `<h1>` and its `description` from `accountSections` below it (Personal details has none).
- [x] Resolve `/account` and trailing slashes to canonical section paths with a replace navigation that keeps search and hash.
- [x] Show "Account page not found" with a link to Personal details for an unknown section.
- [x] Set the document title to `{section} | Roommate Finder` and restore it on unmount.
- [x] Personal details: render AccountProfile with the session account, then a "Member profile" panel whose View profile button opens AccountProfileDialog.
- [x] Keep unsaved housing, notification, and privacy drafts when switching sections; save or discard only the current section.
- [x] Announce saves, discards, student verification, and appeals in a dismissible status region; clear it and close dialogs on section navigation.
- [x] Security & privacy: pass the sign-in email, profile visibility, `student`, and `onVerifyStudent` to AccountSecurity; open StudentVerificationDialog and store its result.
- [x] Moderation: show a decision on the user's content with an appeal form; a reason is required, and submitting shows "Appeal submitted · Under review" and a notice (SRS Feature 33).
- [x] Keep full name, email addresses, and housing preferences outside the public profile preview.
- [ ] Persist housing, notification, and privacy settings on the server.
- [ ] Send appeals to the admin Appeals queue and show the admin's outcome.
- [ ] Show the admin tools link only to admin accounts.

## Usage

```tsx
<AccountsView key={account.accountUuid} identity={account} />
```

`identity` is the session `Account` from `useSession()`. The header Account link targets `/account/personal`.
`useAccountRoute(onNavigate)` returns the current section id (or `undefined`), canonicalizes the path with `useNavigate`, and calls `onNavigate` on every pathname change.

## Design and state

| Unit | Responsibility |
| --- | --- |
| AccountsView | Section selection, saved and draft settings, notices, dialogs, student and appeal state |
| useAccountRoute | Canonical section paths through React Router |
| AccountProfile | Real name editing and AccountEmails for the session account |
| AccountPreferences | Housing preferences and notification forms |
| AccountSecurity | Sign-in email, student verification, profile visibility, session, sign out of all devices |
| AccountModeration | Moderation decision and appeal form |
| AccountProfileDialog | Public profile preview, references, Request a reference |
| StudentVerificationDialog | Campus email code or verification-service flow |
| AccountControls | Shared save bar and accessible switch |
| accounts.mock.ts | Section list and descriptions, settings types, initial settings, sample reference |

`AccountSettings` holds `housing`, `notifications`, and `privacy` only. AccountsView owns separate saved and draft copies; Save replaces one saved section and Discard restores one draft section. Personal details and moderation are not editable sections and have no save bar.
`SettingsSection` names the four settings sections; `AccountSection` adds `moderation`.
All local state (settings, student verification, appeal) resets when the view unmounts or the page reloads.

### AccountProfileDialog

Props: `name`, `visible`, `student`, `onClose`. AccountsView passes the session full name, the saved (not draft) visibility, and the student result.
The preview shows only the first word of the name (or "Member"), its initial as an avatar, and the student badge with school and expiry when verified. Copy explains whether signed-in members can see the profile.
The dialog owns its view (`profile`, `request`, `sent`). The profile view lists references with the shared ReferenceList without Report actions. Request a reference shows an Email field, Send request, and Back to profile; the form uses `noValidate`, so empty submissions continue to Request sent. Nothing is sent.

### AccountModeration

Props: `appealed`, `onAppeal`. Shows the sample decision from `admin/moderation.data.ts` (content, type, report number, reason, date). The appeal textarea (max 1000) requires a nonblank reason, else shows an alert. After appeal, AccountsView holds `appealed` until unmount and the form is replaced by a status.

The shared PreviewDialog provides focus containment, Escape dismissal, and opener focus restoration.

## Decisions

- **Real personal details.** The account page uses the session `Account` for name and emails. The prototype's mock display name, city, and bio, and the verify-to-edit flow (PersonalDetailsAuthDialog), were removed from the page. The in-page password reset dialog was removed; password recovery lives at `/forgot-password`.
- **Prototype features kept.** Moderation, student verification, the Member profile preview with references, and the More links were merged onto the redesigned page.

## Testing and acceptance

- [x] Account sections share the signed-in session and navigate in one document (`tests/navigation.spec.ts`).
- [x] Section changes preserve drafts; Discard restores the saved value.
- [x] The profile dialog lists the sample reference; Request a reference shows the form, Send request the confirmation, and Back to profile returns.
- [ ] The profile dialog shows only the first name of the session account.
- [x] An empty appeal shows the reason error; a valid appeal shows the under-review status and notice.

## Limitations and open questions

- Housing, notification, privacy, student, and appeal state reset on reload or when leaving the account pages.
- Profile visibility is a local setting; server access rules remain future work.
- The More links appear for every signed-in user regardless of permissions.

## Completion checklist

- [x] Components and implementation files exist.
- [ ] Settings persistence, appeal delivery, and permission-aware links are complete.

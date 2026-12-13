# Roommate Finder web

This React and TypeScript app presents the planned customer interface with representative placeholder data.
The visual system follows the listing specification in `docs/web.ui.md`.
Feature scope follows `../../docs/Project Features.pdf`.
Sign-up, email verification, and password sessions use Gateway. Listings and account preferences still use local preview data.

Customer screens use product copy, real field labels, and intended action states.
Keep construction notices, simulation warnings, and implementation details in developer documentation.
Use neutral media placeholders when an asset is missing. Use empty states only when data or filters make them relevant.

## Preview

From the workspace root, run:

```powershell
pnpm install
pnpm --filter web dev --host 127.0.0.1 --port 5174
```

Open `http://127.0.0.1:5174/listings`.

## Test sign-up

Start Docker. From the workspace root, run `pnpm install` and `pnpm build` for the initial setup. Run `pnpm dev` to start the local databases, Mailpit, Gateway and its registration services, and the web app.

Open `https://roommatefinder.local/signup` or select **Sign up** in the site navigation. Enter a new test email, full name, and password. Select any reasons that apply or leave them blank, then select **Create account**. Open the message in Mailpit at `http://127.0.0.1:38025`. Follow the verification link and select **Activate account**. Find the saved account in the `accounts` schema of the local `roommate_finder` database. [Local database and Adminer details](../../docs/service-design/registration.md#local-development-with-docker-and-pm2)

Vite removes the `/api` prefix from `/api/registration` and `/api/auth` requests. It forwards these requests to Gateway at `http://127.0.0.1:3100` by default.

To use a different Gateway origin, set `REGISTRATION_GATEWAY_URL` in `services/web/.env.local`. When you host the built app, forward these API requests to Gateway on the same public origin. Remove the `/api` prefix before forwarding each request.

## Sign in and sign out

Open `https://roommatefinder.local/login` and use the email and password from signup. Email verification is independent of sign-in. The circular account badge links to personal details. Signed-in users see **Saved**, **For managers**, and **Sign out**. Guests see **Sign in** and **Sign up** instead.

## Routes and interactions

React Router handles internal links, programmatic redirects, and browser history. The site header and signed-in session stay mounted while the active page changes.

- `/` opens the welcome page. Guests see Sign up and Log in actions, which open `/signup` and `/login`. Signed-in users see Browse homes.
- `/listings` filters and sorts three homes by location, housing type, total monthly cost, and availability. It also has Commute fields and a List | Map toggle; the map is a blank placeholder and commute times are not calculated. Saved searches opens three sample saved searches with Run now, Edit (including Required/Preferred criteria with importance), Pause/Resume, and Show history (runs, delivery status, and New / Price changed / Availability changed labels); `type`, `max`, and `neighborhood` query parameters prefill the filters.
- `/listings/{id}` shows the matching home, costs, household details, and contact dialogs. Managed listings link to their business profile. Apply opens `/listings/{id}/apply`, a rental application with a joint-application option. Report listing opens a report form (reason, details, screenshots) and confirms with a report number and Under review status.
- `/household` shows the household agreement (add, edit, remove, check off, share) and move-in/move-out checklists (dates, tasks, key handoffs, documents, condition photos, meter readings), shared expenses (equal splits, balances, recorded payments, reminders), rent payments (charges, full or partial payments, reminders, receipts), the lease (terms, signatures, signed copy, renewal date, key-date reminders), and maintenance (announcements, new requests, request status and updates, confirm fix or not fixed). Nothing is charged or sent. The Account sidebar links to it.
- `/applications` lists the renter's sample applications with statuses; View details shows status history and landlord messages. The Account sidebar links to it.
- `/applications` also lists shared documents with who can see each one and when access expires; Revoke access asks for confirmation, then marks the recipient revoked.
- `/business/pine-street-homes` shows the sample business profile with contact details, properties, staff, and a verified badge. The manager workspace sidebar links to it. Guests can open it.
- `/saved` shows session favorites. Saving and removing homes updates the shared header count. It links to the shared shortlist.
- `/shortlist` shows a sample roommate group's shared shortlist with each member's Yes/No vote and comments. Your vote can be set locally.
- On `/listings` and `/saved`, checking Compare on two to four homes shows Compare (n), which opens a side-by-side comparison of cost, features, availability, commute, and preference fit.
- `/roommates` filters profiles, shows household preferences and references, and supports a local connection-request state and a Write a reference form.
- `/account/*`, `/saved`, `/shortlist`, `/applications`, `/household`, `/admin/*`, `/managers/*`, and `/listings/{id}/apply` require sign-in. Guests see the login form, which returns them to the page afterward.
- `/community` filters posts and supports local publishing, comments, likes, and group membership.
- `/managers` provides listing filters, draft creation, editing, status changes, inquiries, and tours.
- `/managers?view=workspace` provides the second manager layout: a compact inventory table, vacancy filters, bulk pause/resume, and dedicated inquiry and tour queues. Workspace / Overview links switch layouts.
- `/managers/listings` is the workspace inventory path. Occupancy and activity filters toggle on/off, combine, and reset through Clear filters.
- `/managers/vacant` and `/managers/notices` show detailed unit preparation, lifecycle dates, asking rents, and leasing activity.
- `/managers/inquiries/pending` and `/managers/tours/pending` show work requiring a reply or confirmation; parent paths show all activity.
- `/managers/applications` lists rental applications. Review opens details, documents, and team feedback, with Add note, Request info, Decline, and Approve.
- `/managers/leases` lists leases with terms and signing status. Review shows signers, the signed copy, and the renewal offer; Sign lease completes a lease the renters have signed.
- `/managers/maintenance` lists maintenance requests and building announcements. Review opens request details and updates, with Assign staff, Schedule repair, Post update, and Mark resolved.
- `/managers/team` lists team members with roles, permissions, and property access. Add member sends an invitation with a role or custom permissions; Remove asks for confirmation.
- Manager summary links open these pages. Internal Back/Forward and Back to listings preserve inventory filters and local record updates.
- `/account/personal` lets a signed-in user edit their name and add an email address. Verify an added address before you make it primary. View profile opens the public profile preview, which lists the user's references and has a Request a reference form.
- `/account/preferences`, `/account/notifications`, and `/account/security` open their corresponding settings sections. `/account/moderation` shows a moderation decision on the user's post with an appeal form.
- The Account sidebar's More group links to My applications, Household planning, the manager workspace, and the admin tools.
- `/admin/reports` is the admin review queue for reported content, with Dismiss report. `/admin/appeals` lists appeals of moderation decisions, with Uphold decision and Reverse decision. `/admin/analytics` shows sample platform analytics for the last 30 days: listing performance, response times, successful matches, automated-search failures, and notification delivery.
- `/account` opens the personal section; section links use canonical account paths.
- `/signup` submits a registration through Gateway and directs users to their email.
- `/forgot-password` requests a password reset email. Its link opens `/reset-password` to choose a new password.
- `/listings/ballard-room` opens the original Ballard detail. Unknown listing paths show the unavailable-listing state.

Saved home IDs persist in session storage, using the current saved-homes list.
Account section links preserve local settings and drafts and support Back/Forward.
Manager workspace routes also retain local record state during internal navigation.
Other interaction state resets on refresh or navigation outside the current feature.
Tours, connection requests, posts, and messages use local previews.

The signed-in account screen displays the actual name and email as read-only fields. Housing and other preferences remain browser previews.

Student verification in Security & privacy accepts campus emails ending in `@csulb.edu`. Its fixture code is `731905`; no email is delivered. Verify with a verification service succeeds without a code.

Add `?review=1` to a listing detail URL to inspect loading, missing-photo, cost, permission, and failure states.
Normal customer routes do not show these review controls.

The photo uses the bedroom region of the supplied `docs/web.ui.png` reference.
An SVG viewport crops its display without changing the original file.
The separate missing-photo scenario demonstrates the fallback.
Production needs a standalone image at a higher resolution.

## Component specifications

The screen specification is [ListingDetailView.imp.md](src/features/listing-detail/_imp/ListingDetailView.imp.md).
The cost rule is [CostBreakdown.imp.md](src/features/listing-detail/_imp/CostBreakdown.imp.md).
The manager specification is [ManagersView.imp.md](src/features/managers/_imp/ManagersView.imp.md).
The account specification is [AccountsView.imp.md](src/features/accounts/_imp/AccountsView.imp.md).
The discovery specification is [DiscoveryView.imp.md](src/features/discovery/_imp/DiscoveryView.imp.md).

Component specifications sit in `_imp` directories beside their source files:

- `src/components/SiteHeader/_imp`
- `src/components/PreviewDialog/_imp`
- `src/features/listing-detail/components/_imp`
- `src/features/discovery/_imp`
- `src/features/accounts/_imp`
- `src/features/managers/_imp`

Each specification distinguishes completed mock behavior from pending production requirements.
The production work includes inventory, authentication, favorites, matching, permissions, tours, and messaging.

## Checks

```powershell
pnpm --filter web... build
pnpm --filter web lint
pnpm --filter web test
pnpm --filter web test:e2e
```

Tests use the built-in Node test runner and TypeScript stripping available in Node 22.17 or newer.
They cover cost integrity, missing values, local dates, fixture isolation, and personal-details authorization failures and expiry.
Fonts load from Google Fonts. Serif and sans-serif fallbacks remain available without network access.

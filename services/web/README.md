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

- `/listings` filters and sorts three homes by location, housing type, total monthly cost, and availability.
- `/listings/{id}` shows the matching home, costs, household details, and contact dialogs.
- `/saved` shows session favorites. Saving and removing homes updates the shared header count.
- `/roommates` filters profiles, shows household preferences, and supports a local connection-request state.
- `/community` filters posts and supports local publishing, comments, likes, and group membership.
- `/managers` provides listing filters, draft creation, editing, status changes, inquiries, and tours.
- `/managers?view=workspace` provides the second manager layout: a compact inventory table, vacancy filters, bulk pause/resume, and dedicated inquiry and tour queues. Workspace / Overview links switch layouts.
- `/managers/listings` is the workspace inventory path. Occupancy and activity filters toggle on/off, combine, and reset through Clear filters.
- `/managers/vacant` and `/managers/notices` show detailed unit preparation, lifecycle dates, asking rents, and leasing activity.
- `/managers/inquiries/pending` and `/managers/tours/pending` show work requiring a reply or confirmation; parent paths show all activity.
- Manager summary links open these pages. Internal Back/Forward and Back to listings preserve inventory filters and local record updates.
- `/account/personal` lets a signed-in user edit their name and add an email address. Verify an added address before you make it primary.
- `/account/preferences`, `/account/notifications`, and `/account/security` open their corresponding settings sections.
- `/account` opens the personal section; section links use canonical account paths.
- `/signup` submits a registration through Gateway and directs users to their email.
- `/forgot-password` requests a password reset email. Its link opens `/reset-password` to choose a new password.
- `/` opens the original Ballard detail. Unknown listing paths show the unavailable-listing state.

Saved home IDs persist in session storage, using the current saved-homes list.
Account section links preserve local settings and drafts and support Back/Forward.
Manager workspace routes also retain local record state during internal navigation.
Other interaction state resets on refresh or navigation outside the current feature.
Tours, connection requests, posts, and messages use local previews.

The signed-in account screen displays the actual name and email as read-only fields. Housing and other preferences remain browser previews.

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

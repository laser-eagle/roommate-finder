# SiteHeader

## Metadata

- Status: `complete`
- Updated: 2026-12-12
- Files: `SiteHeader.tsx`, `SiteHeader.css`

## Purpose

Provide the marketplace identity, the main destinations, and session-aware account access.

## Requirements

- [x] Always show Homes, Roommates, and Community.
- [x] For signed-in users, show For managers, Saved (heart and count), Sign out, and an Account avatar link.
- [x] For guests, show Sign in and Sign up once the session has loaded; show neither while it is loading.
- [x] Use React Router `<Link>` for internal navigation.
- [x] Indicate the current destination with `aria-current="page"`.
- [x] Link the wordmark to the welcome page at `/`.
- [x] Show a compact menu below 960px.
- [x] Expose expanded state and a skip link.
- [x] Close the menu with Escape and return focus to its button; close it when a link is chosen or the location changes.
- [x] Sign out leaves private pages for `/listings` and reports failure inline.

## Usage

```tsx
<SiteHeader savedCount={savedHomes.savedIds.length} />
```

App renders it once above its routes; pages do not render it.
`savedCount` controls the heart fill and the saved-home count.
Session state comes from `useSession()`.

Links: `/listings`, `/roommates`, `/community`, `/managers`, `/saved`, `/account/personal`.
Sign in and Sign up use `authPageHref('/login' | '/signup')`, which adds `?next=` with the current app page when there is one.

Active states:

- Homes on `/listings`, `/listings/*`, and the create-listing paths.
- Roommates and Community on their exact paths.
- For managers on `/managers` and every subpath.
- Saved on `/saved` and `/shortlist`.
- Account on `/account` and every section path.
- Sign in on `/login`; Sign up on `/signup`.

## Behavior and design

Desktop navigation fits beside the wordmark in an 82px header.
The mobile header has a 68px minimum height. Its menu expands within document flow; the Account avatar stays visible beside the menu button with its label hidden.
The menu uses disclosure semantics, not application-menu roles. Open state is tied to the current `location.key`, so navigation closes it.
Sign out calls the session `logout()`, shows "Signing out…" while pending, and navigates to `/listings` (replace) when the current path is private per `isPrivatePath`. A failure shows "Could not sign out. Try again." as an alert.
The shared decorative `Icon` helper supplies the heart, menu, close, and person symbols.

## Testing and acceptance

- [x] All destinations remain reachable at 320px.
- [x] Escape closes the compact menu and restores focus.
- [x] Guests see Sign in and Sign up; signed-in users see Saved, For managers, Sign out, and Account.
- [x] Saved count appears after a local save.

## Limitations and open questions

Saved count comes from local saved homes, not the server.
Saved is not marked active on saved listing detail paths (`/saved/*`).

## Completion checklist

- [x] Responsive, session-aware navigation exists.
- [x] Browser interaction review passes.

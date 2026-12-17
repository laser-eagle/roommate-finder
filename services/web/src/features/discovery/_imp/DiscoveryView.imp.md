# DiscoveryView

## Metadata

- Status: `in-progress`
- Scope: discovery and community interface with placeholder data
- Routes: `/listings`, `/saved`, `/roommates`, `/community`
- Updated: 2026-12-12
- Files: `DiscoveryView.tsx`, `DiscoveryView.css`
- Requirements source: `docs/Project Features.pdf`, items 2–9, 11–14, and 45

## Purpose and requirements

Show the intended customer experience at every main navigation destination.
Representative records supply content while services remain unconnected.

- [x] Render HomesBrowse for listings and saved homes.
- [x] Render RoommatesBrowse for roommate discovery.
- [x] Render CommunityFeed for posts and local groups.
- [x] Set a page-specific document title.
- [x] Use product-facing labels and realistic placeholder records.
- [x] Keep implementation notices and review tools outside normal customer flows.
- [ ] Connect live inventory, accounts, relationships, and community services.

## Usage and design

```tsx
<DiscoveryView page="listings" savedIds={savedIds} toggleSaved={toggleSaved} />
```

`page` accepts listings, saved, roommates, or community. The remaining props are the `SavedHomes` value from useSavedHomes.
App declares the React Router routes and keys each element by page and query string, so a new search remounts the feature with fresh filters.
`/saved` sits behind RequireSession. The other three routes are public.
App renders SiteHeader once and calls useSavedHomes once; this component supplies only the main landmark and the selected feature.
The saved collection is passed through to HomesBrowse. Each feature owns its filters and interaction state.

Cards use shared color and typography tokens. Missing images use neutral graphic placeholders.
Grid columns stack as the viewport narrows. Forms and dialogs use native accessible controls.
The mockup depicts intended product states rather than advertising its implementation stage.

## Acceptance and limitations

- [x] All four destinations contain their own layout and representative content.
- [x] Desktop review passes.
- [x] Mobile review and dialog checks pass.
- [ ] Production service integration is complete.

Placeholders are not real listings, people, messages, or groups.
Connections, posts, comments, and group membership use local state and reset on navigation or refresh.
Saved homes persist in session storage per account (see SavedHomes.imp.md). No external messages or account changes occur.

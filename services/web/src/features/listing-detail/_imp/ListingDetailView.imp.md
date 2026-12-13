# ListingDetailView

## Metadata

- Status: `in-progress`
- Milestone: interactive mockup
- Updated: 2026-12-12
- Source: [Listing detail specification](../../../../docs/web.ui.md)
- Location: `src/features/listing-detail`

## Purpose and scope

Present one room, its household, its costs, and its contact actions.
The current implementation uses fictional data. Production services remain pending.

## Requirements

- [x] Render the same listing model at desktop and mobile widths.
- [x] Keep the headline and subtitle in separate natural-height blocks.
- [x] Include all household facts on mobile.
- [x] Keep the deposit outside the monthly total.
- [x] Provide local save, tour, and message previews.
- [x] Open ReportDialog from Report listing and remember the report number until refresh (see ReportDialog.imp.md).
- [x] Expose loading, missing-listing, uncertainty, and permission scenarios.
- [ ] Load published inventory and viewer projections from services.
- [ ] Apply current authorization, blocking, and household consent rules.
- [x] Display the bedroom photo from the supplied `docs/web.ui.png` reference.

## Design

`ListingDetailView` owns the preview scenario, pending save, save notice, active contact dialog, report dialog, and report number.
App owns the saved collection and passes it in as props.
`listing.mock.ts` provides independent fixture copies. `listing.types.ts` defines the current presentation model.
The shared cost rule provides the monthly total for both panels.

| Unit | Responsibility |
| --- | --- |
| ListingHeading | Breadcrumb, title, subtitle, favorite control |
| ListingPhotoGallery | Single photo or missing-photo state |
| InquiryCard | Price, availability, lease, contact permission, verification |
| AboutHomeSection | Description and household facts |
| MatchExplanationPanel | Sample search reasons and missing information |
| CostBreakdownPanel | Monthly costs and separate deposit |
| ContactPreview | Local contact form demonstration |
| MockupControls | Review scenarios, visible only with `?review=1` |
| ListingStates | Loading and missing-listing states |

Shared CSS tokens live in `src/index.css`. The listing stylesheet defines the layout.
The 960px breakpoint changes the grid into one column.
DOM and visual reading order remain consistent: photo, inquiry, about, match, costs.
The mobile about section remains visible between inquiry and match information.

## Usage

```tsx
<ListingDetailView key={pathname + search} savedIds={savedIds} toggleSaved={toggleSaved} />
```

Props are the `SavedHomes` value from App's single useSavedHomes call. App renders SiteHeader once above the routes.
App mounts this view for `/listings/:listingId`, `/saved/*`, and the `*` fallback route. The key remounts it, resetting the scenario, on every path or query change.
The view reads the path and `?review=1` from `useLocation`. Only `/listings/{id}` for a catalog home resolves, with an optional trailing slash.
`/` renders WelcomeView, not a listing. Unknown paths, including `/saved/{anything}`, show the missing-listing state and the title `Listing unavailable | Roommate Finder`.
The selected record supplies its type, caption, contact context, costs, and document title.
Breadcrumb, Apply, business, and Back to Homes links are React Router `Link`s.

## State and error behavior

useSavedHomes stores home IDs in session storage under a key scoped to the signed-in account (see SavedHomes.imp.md).
The header count, shown to signed-in users, reflects the full collection. If storage is unavailable, App retains the in-memory state until reload.
A simulated save delay exposes pending state. Failure preserves the previous favorite value.
Changing the scenario cancels any pending save and closes the contact preview and report dialog.
No inventory, favorites, or contact API is connected. The page is public; the Apply destination requires a session.
The UI uses intended product wording without mockup banners. Sent states remain simulated.
Scenario controls are available only when the URL includes `?review=1`.

## Decisions and limitations

- The local specification takes priority over the known text overlap in the reference image.
- The user supplied `docs/web.ui.png` as the photo source. An SVG viewport isolates its bedroom region without changing the file.
- The crop uses the supplied photograph. Production needs a higher-resolution standalone asset.
- Muted text uses `#5C6C62` for improved contrast on pale surfaces.
- Fonts load from Google Fonts with local fallback families.
- The mock service boundary is a presentation model, not a final API contract.
- App renders SiteHeader and holds saved homes, so the view stays a routed page that receives favorites as props. `/` no longer falls back to the first home; it is the WelcomeView landing page.

## Testing and acceptance

- [x] TypeScript compilation and production bundling pass.
- [x] Desktop, mobile, and 320px browser reviews pass.
- [x] Keyboard checks cover menu, save, and contact dialogs.
- [x] All preview scenarios display accurate claims.
- [ ] Production services satisfy the contracts in the UI specification.

## Open questions

- Who supplies a higher-resolution production photo and its publication rights?
- What are the final inventory and viewer API payloads?
- How long does an authorization check remain current?

## Completion checklist

- [x] Mockup components and colocated specifications exist.
- [x] Browser acceptance review is complete.
- [ ] Production integration is complete.

## Review record

The mockup review passed on 2026-09-27.
Desktop and mobile screenshots show the supplied bedroom crop without the surrounding reference interface.
Layouts at 320, 390, 768, 960, and 1440px had no horizontal overflow.
The headline and subtitle retained a visible gap.
Keyboard review covered saving, menu dismissal, dialog focus wrapping, form validation, and focus restoration.
The browser console reported no errors in the final review.
Build, lint, and six automated behavior tests passed.
Production integration checkboxes remain open. They do not block the current mockup milestone.

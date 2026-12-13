# ManagerRouting

## Metadata

- Status: `complete`
- Updated: 2026-12-12
- File: `useManagerRoute.ts`

## Purpose and routes

`useManagerRoute()` returns `{ page, listingId, goTo }`.
`page` and `listingId` derive from React Router's `useLocation`; `goTo(page, id?)` navigates with `useNavigate`.
`managerPaths` maps each page key to its path and is also used for workspace Links.

| Path | Page |
| --- | --- |
| `/managers/listings` | Inventory and work summary |
| `/managers/vacant` | Vacant unit details |
| `/managers/notices` | Notice and move-out details |
| `/managers/inquiries` | All renter inquiries |
| `/managers/inquiries/pending` | Inquiries requiring a reply |
| `/managers/tours` | All tours |
| `/managers/tours/pending` | Tours requiring confirmation |
| `/managers/applications` | Rental applications for review |
| `/managers/leases` | Leases, signatures, and renewal offers |
| `/managers/maintenance` | Maintenance requests and building announcements |
| `/managers/team` | Team members, roles, and permissions |

The query `listing={id}` scopes activity to a listing and survives refresh.
The earlier `/managers?view=workspace` URL remains a workspace entry alias.
Plain `/managers` remains the original overview and is selected outside this hook.
Unknown manager subpaths show a manager-specific missing-page state.

## Requirements and design

- [x] Give summary destinations real URLs rendered as React Router Links.
- [x] Navigate within the mounted workspace through the router so local records and inventory filters remain intact.
- [x] Follow Back/Forward through the router location.
- [x] Preserve modified-click behavior for opening a link in another tab.
- [x] Accept trailing slashes when resolving pages.
- [x] Focus the destination heading after an internal navigation (App's `useRouteFocus`, not this hook).
- [x] Avoid duplicate history entries when `goTo` targets the current exact URL.

App's ManagerPage renders ManagersView for `/managers/*` inside RequireSession and passes `workspace` for subpaths or the `view=workspace` query.
Inside the hook, `/managers` (the alias case) resolves to `listings`.
Route state lives in ManagerWorkspace. Record state remains in ManagersView.
Inventory filter state is preserved in ManagerWorkspace and is not stored in browser history or storage.
Refresh resets records and filters while retaining the URL-selected page and activity listing.

## Testing and acceptance

- [x] Summary links open the corresponding detail URL.
- [x] Browser Back/Forward and Back to listings restore the previous active inventory filters.
- [x] Refresh on the notice path retains the report and title.
- [x] Direct inquiry/tour paths, listing query context, and unknown-path recovery pass final browser checks.

## Limitations

These routes require a signed-in session but do not enforce manager roles or property permissions.
Hosting must provide SPA fallback for direct URLs. Network loading/error handling and persistent filter URLs remain future work.

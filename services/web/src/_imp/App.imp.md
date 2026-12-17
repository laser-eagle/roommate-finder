# App

## Metadata

- Status: `complete`
- Scope: client routing, shared header, session guard
- Updated: 2026-12-12
- Files: `App.tsx`, `main.tsx`, `navigation.ts`

## Purpose and usage

`<App />` declares the web app's routes with React Router and renders the shared `SiteHeader` once above them.
`main.tsx` mounts it inside StrictMode, `BrowserRouter`, and `SessionProvider`.

## Requirements and design

- [x] `/` renders WelcomeView.
- [x] `/listings`, `/roommates`, and `/community` render DiscoveryView for that page.
- [x] `/listings/:listingId` and unmatched paths render ListingDetailView.
- [x] `/business/:businessId` renders BusinessProfileView and is public.
- [x] `/login`, `/signup`, `/verify-email`, `/forgot-password`, and `/reset-password` render the real account views (LoginView, SignupView, VerifyEmailView, PasswordRecoveryView).
- [x] `RequireSession` guards `/account/*`, `/saved`, `/saved/*`, `/shortlist`, `/listings/:listingId/apply`, `/applications`, `/household`, `/admin/*`, `/managers/*`, and both create-listing paths.
  - [x] A signed-out visitor sees LoginView in place, returning to the requested page after sign-in.
  - [x] A loading session shows a busy placeholder `main`; a failed check shows an alert with Try again.
- [x] `/account/*` renders AccountsView keyed by the signed-in account UUID.
- [x] `/managers/*` and `/listing/create`, `/listings/create` share a `ListingManagement` outlet that keeps a saved create-listing draft and hands it to ManagersView; saving a draft replaces the route with `/managers`.
- [x] `useSavedHomes()` runs once in App; its `savedIds`/`toggleSaved` are spread into DiscoveryView and ListingDetailView, and the count is passed to SiteHeader.
- [x] Internal navigation uses `<Link>` and `useNavigate`; there is no `window.location`, `pushState`, or `popstate` routing.
- [x] `useRouteFocus` moves focus after non-POP navigation: to the element named by the hash if present, otherwise to `#ops-content h1` or `#main-content`, scrolling to top. Hash-only changes on the same page are ignored.
- [x] Each view renders its own `main` landmark; no view renders SiteHeader.

Views remount through `key` when their route identity changes (listing detail on pathname + search, discovery on page + search, business and apply pages on pathname).
The development server provides the SPA fallback for direct paths. Production hosting must provide the same fallback.

## Decisions

- **Single router and header.** Main's re-architecture replaced per-view anchor routing with React Router and one App-level SiteHeader so session state, saved count, and menu state survive navigation without document reloads. Per-feature history adapters were removed in favor of route hooks.
- **Real auth replaces mock auth.** The prototype's mock LogInView and SignUpView were removed; the Gateway-backed account views are used.
- **`/` is the welcome page.** The sample listing detail moved off `/`; unknown paths still fall back to ListingDetailView.
- **Prototype routes are private.** Shortlist, applications, household, admin, and listing application paths are session-guarded, and `isPrivatePath` matches them so sign-out leaves them.

## Testing and acceptance

- [x] Public links, listing filters, and browser history stay in one document (`tests/navigation.spec.ts`).
- [x] Account sections, manager layouts, and listing creation share the signed-in session.
- [x] Retry and sign-in return to the requested page, including query and fragment.
- [x] Verification and password reset continue in the same document.
- [x] `/` opens WelcomeView.

## Limitations

Route loading states beyond the session check are not implemented.
The plural `/accounts` prefix is no longer routed and falls through to ListingDetailView.
Customer-facing prototype content (shortlist, applications, household, admin, business) still uses mock data.

## Completion checklist

- [x] Routes are declared and build.
- [x] Session guard and route focus behave as specified.

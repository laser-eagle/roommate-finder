# WelcomeView

## Metadata

- Status: `complete`
- Scope: welcome page for visitors, with entry points to sign up and log in
- Route: `/`
- Updated: 2026-12-12
- Files: `WelcomeView.tsx`, `WelcomeView.css`
- Requirements source: SRS UC-1.1 Create Account and UC-1.2 Log In (triggers), Feature 11 Multi-role Accounts; prototype checklist item 2.1

## Purpose and requirements

Introduce Roommate Finder to visitors and lead them to account creation or login.

- [x] Render at `/`, including a trailing slash.
- [x] Show a heading and the product description from SRS Section 1.1 Context.
- [x] When signed out, provide a Sign up action that links to `/signup` and a Log in action that links to `/login`.
- [x] When signed in, replace both actions with Browse homes, which links to `/listings`.
- [x] Hide the actions while the session is loading.
- [x] Appear below the SiteHeader that App renders for every page.
- [x] Use the shared tokens and button classes from `index.css`.
- [x] Sign-up screen exists at `/signup` (`accounts/SignupView`).
- [x] Login screen exists at `/login` (`accounts/LoginView`).

## Usage

```tsx
<WelcomeView />
```

App's `/` route renders the component.
The component supplies the main landmark and the page title `Welcome | Roommate Finder`.
App renders the SiteHeader. `useSession` decides which actions appear.
Actions use React Router `Link`, so they navigate without reloading the page.

## Design

The page is a single introduction section inside the shared container.
The heading uses the shared serif `h1` style. The description uses a larger lead paragraph followed by a muted paragraph.
Sign up uses `button-primary`; Log in uses the default `button` style.
Spacing reduces below 960px. The action buttons wrap on narrow screens.

## Acceptance criteria

- [x] `/` shows the welcome heading and description.
- [x] When signed out, Sign up and Log in navigate to `/signup` and `/login`.
- [x] When signed in, Browse homes navigates to `/listings`.
- [x] Both sign-in destinations show their screens instead of the unavailable-listing state.
  - [x] `/signup` shows SignupView.
  - [x] `/login` shows LoginView.

## Limitations and open questions

The heading text is not specified in the SRS.

## Decisions

- The mock LogInView and SignUpView were removed when this branch was merged with main. Main's sign-in pages in `features/accounts` connect to Gateway, so the welcome actions link to them.

## Completion checklist

- [x] Welcome page mockup exists.
- [x] Sign-up and login destinations exist.
  - [x] Sign-up destination exists.
  - [x] Login destination exists.

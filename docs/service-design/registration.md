# Account registration

Accounts owns registration and email verification. Gateway exposes the browser endpoints. Accounts calls Profiles and Authentication with binary Protobuf over Connect. Authentication owns password credentials, OAuth identities, and sessions.

## Request

Send `Content-Type: application/json` and an `Idempotency-Key` header containing 8 to 128 letters, digits, underscores, or hyphens. Generate one random key for each signup and reuse it when retrying that signup.

```json
{
  "email": "person@example.test",
  "fullName": "Person Name",
  "roles": ["renter"],
  "password": "Example passphrase for signup"
}
```

The `roles` field is optional for password and Google signup. Omit it or send `[]` to request no roles. Each selection must be one of `renter`, `roommate_seeker`, `landlord`, or `property_manager`, with a maximum of four entries. Accounts normalizes the email and role selection, trims the name, and rejects unknown fields. Passwords must contain 15 to 128 Unicode code points. Passwords are not trimmed or normalized; spaces and Unicode are preserved. Unknown fields and malformed Unicode are rejected.

HTTP 202 returns:

```json
{
  "uuid": "<uuid>",
  "accountUuid": "<uuid>",
  "personalProfileUuid": "<uuid>",
  "status": "pending_activation"
}
```

The account and roles remain pending and the email remains unverified. Accounts submits a verification email to SMTP before returning `202`. Users can sign in with their password while verification is pending.

## Email activation

The email link opens `/verify-email` with the token in the URL fragment. After the user selects **Activate account**, the page posts `{ "token": "…" }` to `/api/registration/verify-email`. The GET request makes no account changes.

Accounts stores only a SHA-256 digest of the random token. The challenge expires at the same time as the registration. Accounts verifies the original primary email and activates the account in one transaction. Renter and roommate-seeker roles become active. Landlord and property-manager roles remain pending for separate eligibility checks. Accounts then tells Authentication to mark the matching principal ready. Retrying a valid link can finish Authentication activation after an outage. Success is HTTP `200` with `{ "status": "active" }`.

## Google sign-up

In [Google Auth Platform](https://console.cloud.google.com/auth/clients), create a **Web application** OAuth client. For local testing, keep the app in Testing and allow the Google account you will use if the Audience settings require it. [Google client and redirect settings](https://support.google.com/cloud/answer/15549257)

Add `http://127.0.0.1:5174/api/registration/oauth/google/callback` under **Authorized redirect URIs**. Open the web app at `http://127.0.0.1:5174` so the sign-up request and callback use the same browser origin. Use the same `REGISTRATION_PUBLIC_ORIGIN` in Gateway and Accounts.

Google sign-up is off by default. To enable it, set `GOOGLE_SIGNUP_ENABLED=true` and supply `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Gateway's local `.env`. When disabled, Gateway rejects Google sign-up requests and the web app hides **Continue with Google**.

Gateway uses the authorization-code flow with PKCE, state, and nonce. It validates Google's signed ID token and requires a name and verified email. It forwards the provider subject, name, email, and selected roles to Accounts. Authentication stores the provider and subject as an identity and creates no password credential. Signup never links an OAuth identity to an existing account by matching the email. The user confirms their email through the same verification link flow as a password signup.

For the local PM2 stack, restart Gateway with `pnpm exec pm2 restart gateway` after changing the flag or credentials in `services/gateway/.env`.

Google signup attempts expire after ten minutes and live in the Gateway process. The prototype requires one Gateway instance for the redirect and callback. Login and account linking are outside this flow.

## Retry and failure behavior

A stored request reserves stable registration, account, and email UUIDs. A payload fingerprint covers the normalized email, name, and roles. It excludes the password. Profiles alone stores the name. Authentication alone stores the salted password hash; Gateway and Accounts handle the password only as transient request data.

A PostgreSQL session advisory lock serializes requests with the same key. Accounts does not hold a database transaction open during either RPC call. Profiles creates the personal profile idempotently by account UUID; Accounts then inserts the account and primary email atomically and records pending roles and the completed `account_and_profile` step. It then asks Authentication to create a principal and credential atomically, using the registration UUID as the operation identifier. A successful Authentication call completes the separate `password_credential` step. Repeating the same request returns the same UUIDs and preserves existing profile content.

The registration response uses the profile UUID from the Profiles provisioning response as `personalProfileUuid`.

- `400`: invalid body or idempotency key.
- `409`: changed details, a different password after credential creation, concurrent processing, or an identity conflict.
- `410`: expired or cancelled request.
- `503`: unavailable dependency or invalid service configuration; retry with the same key and payload.

Requests expire after 24 hours by default. Expiry rejects further attempts; it does not delete pending resources. A failure after profile creation can leave a profile without an account. An Authentication failure can leave a pending account and profile. Retry with the original key, details, and password to resume. If Authentication committed but its response was lost, the retry verifies the stored password and returns the existing credential version. It never changes that hash, resets login state, or activates a principal. A future cleanup workflow must verify ownership and account state before removing resources.

## Local development with Docker and PM2

Run `pnpm build` from the workspace root when build output is missing or needs to be updated. Then run `pnpm dev` to start the databases, Mailpit, the registration services, and the web app together.

For backend-only development, start Docker and run these commands from the workspace root after `pnpm install`.

```sh
pnpm registration:build
pnpm registration:start
pnpm registration:smoke
pnpm exec pm2 status
pnpm registration:stop
```

The start command starts PostgreSQL, Neo4j, Adminer, and Mailpit in the `roommate_finder` Docker Compose project. It prepares the service schemas and database logins. PM2 runs Gateway, Accounts, Authentication, Profiles, Graph, and Authorization. Graph projects profile ownership into Neo4j. Authorization reads that relationship when Profiles requests a name read or edit.

The PostgreSQL database is `roommate_finder` on `127.0.0.1:55431` by default. In Adminer at `http://127.0.0.1:8080`, select PostgreSQL, use server `postgresql`, and sign in with the credentials in `infrastructure/Development/PostGreSQL/.env`. Look in `accounts.account` and `accounts.account_email` for new signups. `pnpm registration:stop` stops the PM2 services. The database volume and Docker services remain available.

To test in a browser, run `pnpm --filter web dev --host 127.0.0.1 --port 5174` and open `http://127.0.0.1:5174/signup`. Use a new test email address. Open the message in [Mailpit](http://127.0.0.1:38025), follow **Verify email**, and select **Activate account**. The smoke command creates a test registration at `http://127.0.0.1:3100/registration` and confirms that a retry returns the same UUIDs.

## Local configuration with PostgreSQL

Build the workspace and initialize fresh Accounts, Profiles, and Authentication schemas using the [persistence guide](../../packages/persistence/README.md). No migration or data handoff is required in this prototype.

Set `POSTGRES_RUNTIME_URL` for each service using its runtime database role. Configure each receiving service with `SERVICE_CONTEXT_PUBLIC_KEYS`, a JSON object mapping trusted service names to their P-256 SPKI public PEMs. Each signing service receives its own PKCS#8 private PEM in `SERVICE_CONTEXT_PRIVATE_KEY`. Accounts uses `ACCOUNT_EMAIL_PROOF_SECRET`, a separate secret of at least 32 characters, to verify added email addresses.

| Service | Additional configuration | Default local port |
| --- | --- | --- |
| Gateway |  `ACCOUNTS_HTTP_URL=http://127.0.0.1:3004`, `AUTHENTICATION_RPC_URL=http://127.0.0.1:3001`, `PROFILES_RPC_URL=http://127.0.0.1:3018` | 3000 |
| Accounts | `PROFILES_RPC_URL=http://127.0.0.1:3018`; `AUTHENTICATION_RPC_URL=http://127.0.0.1:3001`; optional `REGISTRATION_TTL_SECONDS=86400` (60 to 604800) | 3004 |
| Profiles | Runtime database URL and trusted context public keys | 3018 |
| Authentication | Runtime database URL and trusted context public keys | 3001 |
| Authorization | `AUTHORIZATION_NEO4J_URL` and the policy directory, if supplied | 3122 |
| Graph | PostgreSQL runtime URL and `NEO4J_RUNTIME_URL` | 3021 |

Accounts also requires `REGISTRATION_SMTP_URL`, `REGISTRATION_EMAIL_FROM`, and `REGISTRATION_PUBLIC_ORIGIN` for email delivery. Outside loopback, use an HTTPS public origin and an SMTP connection with TLS.

Internal HTTP URLs must be origins without paths, credentials, queries, or fragments. HTTPS is required except on loopback. Only Gateway should be externally reachable. Gateway sends a signed context for the destination service in the Authorization header. An unauthenticated registration has Gateway as the caller and carries no user actor. For provisioning, Accounts signs a new hop that carries the verified parent context to Authentication or Profiles. Each destination verifies the chain and enforces the decision it receives from Authorization.

For the local stack, use `pnpm registration:start` after building. For a separate deployment, set `AUTHORIZATION_URL` on each service that requests decisions. Supply Authorization with the verification keys and Neo4j read credentials. [Authorization configuration](authorization.md)

Accounts applies a three-second Profiles deadline and a five-second Authentication deadline. Gateway applies a fifteen-second Accounts timeout. Clients retry explicitly with their original key. Configure deployment rate limiting before a public launch.

## Browser sign-in

Open `http://127.0.0.1:5174/login` and enter the email and password from signup. Sign-in works before email verification. The account page shows the current verification status.

The browser sends `POST /api/auth/login`, `GET /api/auth/session`, `POST /api/auth/logout`, and `POST /api/auth/logout-all`. The proxy removes `/api` before it forwards each request to Gateway.

Use the same `REGISTRATION_PUBLIC_ORIGIN` as the web page.

Login and logout accept same-origin requests. Gateway sets an HttpOnly cookie on login and clears it after Authentication revokes the session. The cookie is Secure on HTTPS. Authentication stores the token digest and expires new password sessions 30 days after sign-in. Under **Account settings → Security & privacy**, **Sign out of all devices** revokes every session for the signed-in account, including the current browser. Suspended and deleted accounts cannot use a session.

### Forgotten passwords

The **Forgot password?** link opens `/forgot-password`. Submit the primary sign-in email there. The page shows the same confirmation for every valid address. In local development, the email arrives in [Mailpit](http://127.0.0.1:38025).

The link opens `/reset-password` and expires after 30 minutes. Submitting a new password consumes the link, invalidates other outstanding reset links, and ends sessions created with the old password. Users then sign in with their new password.

## Personal details

Open `/account/personal` to change your full name or add an email address. The app sends the new address a verification link that expires after 24 hours. Select **Make primary** after you verify the address. The primary address is also your sign-in address.

Gateway checks the session for name and email changes. Profiles and Accounts request a decision from Authorization before applying a change. Profiles updates the name on the profile identified in its decision request. Accounts delivers verification messages through the registration SMTP transport. The verification link works without a session. It verifies the new address without changing the primary address or activating a pending registration.

## Contracts

Accounts, Authentication, and Profiles each own a proto directory and a contracts package. Consumers import the package for the service they call. Building a consumer regenerates its contract dependencies. Generated TypeScript messages also define the public JSON shape, using Protobuf JSON camelCase field names. The internal methods are `roommate.v1.ProfilesService/EnsurePersonalProfile` and `roommate.v1.AuthenticationService/EnsurePasswordCredential`. Only Connect is enabled; there are no parallel REST, gRPC, or gRPC-Web provisioning methods.

The profile policy permits Accounts to provision a profile. A signed-in user can read or edit the name through Gateway once Neo4j contains the directed `owned_by` edge from that profile to the user's account. [Profiles access policy](../../services/authorization/src/policies/profiles.policy.yaml)

## Verification

The persistence suite runs the four Nest applications on real loopback HTTP listeners against isolated PostgreSQL-compatible storage. It checks binary Protobuf content, pending state, profile ownership, normalized email, idempotent retries, rejected input, direct access rejection, recovery after Profiles and Authentication outages, credential immutability, and retries after a lost Authentication response.

### Browser tests in Docker

Start Docker and install the workspace dependencies with `pnpm install --frozen-lockfile`. From the workspace root, run the browser tests.

```sh
pnpm e2e:registration:dev
```

`pnpm e2e:registration` is an alias for this command. It prepares local PostgreSQL and Mailpit, then runs Playwright in Docker. The first run builds the image and installs Chromium.

Each test adds one account to `accounts.account` in the development database. The accounts remain after the container exits. Teardown prints a local trace link for each registration. [Local Adminer](https://adminer.db.local/) · [Developer request traces](https://admin.roommatefinder.local/admin/traces)

Mailpit is shared with local development. The inbox is stored in a Docker volume and survives `pnpm dev:stop`. To clear the inbox, delete messages from the Mailpit web interface. [Mailpit inbox](http://127.0.0.1:38025)

### Browser tests on the host

Install the workspace dependencies. Then install Chromium for Playwright from the workspace root.

```sh
pnpm exec playwright install chromium --only-shell
```

Install `mailpit` on your `PATH`, or start the Mailpit container from the workspace root. [Mailpit installation instructions](https://mailpit.axllent.org/docs/install/)

```sh
pnpm mailpit:start
```

For a host run, start Docker and run these commands from the workspace root. Playwright starts PostgreSQL 18 and Neo4j in a disposable Compose project. It initializes the schemas after PostgreSQL accepts connections and Neo4j answers a Bolt query. The test services use independent PostgreSQL sessions. Playwright reuses Mailpit if it is running or starts it on the host.

```sh
pnpm registration:build
pnpm exec playwright test --config infrastructure/Development/registration-e2e/playwright.config.ts
```

### Browser tests against staging

Connect to the shared server. Set `POSTGRES_URL` in the workspace root `.env.test` file. [Staging database setup](../../infrastructure/Development/SERVER.md#initialize-staging-schemas)

Run the staging tests from the workspace root.

```sh
pnpm e2e:registration:staging
```

The staging tests create accounts in remote PostgreSQL and send verification emails to local Mailpit.

### Browser test coverage

Playwright starts the web app and the registration services on loopback ports. It stops these processes after the tests.

Each test creates its own user. The registration test signs in and verifies that the account page displays the new email as unverified. The email verification test retrieves the message from Mailpit and opens its link. It activates the account and verifies the email status on the account page.

## Credential storage

Authentication stores `password_credential.registration_uuid` as a unique registration reference. Only a matching operation ID and password can replay creation while the principal is pending and credential version is 1. Different operations and existing ready principals are rejected. Before any credential has committed, there is no stored password to compare; the next accepted attempt supplies it.

Authentication uses Node's asynchronous scrypt with a random 16-byte salt, a 64-byte output, and parameters N=131072, r=8, p=1. The encoded hash includes its parameters and salt. This matches an [OWASP scrypt baseline](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Authentication limits concurrent hash/verification jobs to two per process and reports overload as a retryable failure.

Passwords, hashes, and RPC request bodies must not be logged or added to retry records. Responses contain IDs and status only. A password breach-list check remains future work; the current policy enforces length and well-formed Unicode. The public gateway must use HTTPS when deployed.

## Identifier convention

Numeric IDs stay within each service. Registration and both RPCs carry UUIDs only. See the [identifier guide](identifiers.md) for field names, local relationships, and sequence behavior.

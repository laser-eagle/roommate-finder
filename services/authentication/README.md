# Authentication

Authentication owns credentials, sessions, recovery, and login security state in PostgreSQL. The authenticated Connect method `roommate.v1.AuthenticationService/EnsurePasswordCredential` creates a pending principal and salted password credential atomically for Accounts registration.

Build from the workspace root. Configure `POSTGRES_RUNTIME_URL` and `SERVICE_CONTEXT_PUBLIC_KEYS` in this service's environment, then start with `pnpm --filter authentication start:prod`. The default local port is 3001. Startup never changes schemas.

See the [registration guide](../../docs/service-design/registration.md) for the public request, configuration, password policy, and retry behavior. The [database guide](src/persistence/README.md) describes fresh prototype storage.

`GET /` remains a scaffold. Accounts requests activation separately from credential provisioning. For password recovery, Accounts delivers a single-use link and Authentication updates the password and invalidates existing sessions.

- [Password sign-in](docs/flowcharts/password-sign-in.mmd)
- [Session lookup](docs/flowcharts/session-lookup.mmd)
- [Sign-out](docs/flowcharts/sign-out.mmd)

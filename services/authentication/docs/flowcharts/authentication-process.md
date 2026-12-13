# How browser authentication works

Gateway handles the browser cookie. Authentication verifies passwords and owns the session records in PostgreSQL. For each session RPC, Authentication verifies Gateway's signed service context and requires an allow decision from Authorization before running the handler. [RPC bindings](../../src/authentication-rpc-policy.ts) · [Authentication policy](../../../authorization/src/policies/authentication.policy.yaml)

| Workflow | Browser request |
| --- | --- |
| [Password sign-in](password-sign-in.mmd) | `POST /api/auth/login` |
| [Session lookup](session-lookup.mmd) | `GET /api/auth/session` |
| [Sign-out](sign-out.mmd) | `POST /api/auth/logout` |

**Sign-in.** Accounts resolves the primary email for a pending or active account. Authentication accepts an unlocked `pending` or `ready` principal with a password credential, so a user can sign in before verifying their email. An unknown account, a locked principal and a wrong password return the same error. [Account lookup](../../../accounts/src/session/session-account.controller.ts) · [Password verification](../../src/password-sessions.ts)

**Session lifetime.** Authentication generates a random token and stores its SHA-256 digest, credential version and expiry. If Gateway supplies a previous token, Authentication revokes its matching session in the same transaction. On lookup, the session must be unexpired and unrevoked, the principal must still be pending or ready, and the password credential version must match. [Session implementation](../../src/password-sessions.ts)

**Sign-out.** Gateway asks Authentication to revoke the session before clearing the cookie. A missing or malformed cookie also results in HTTP 204.

**Sign out of all devices.** Account settings sends `POST /api/auth/logout-all`. Authentication uses the current active session to identify the account and revokes all its sessions. Gateway clears the current browser’s cookie after revocation succeeds.

**Registration.** Accounts provisions a pending principal with either a salted password hash or a Google identity. After email verification, Accounts can activate the matching registration. [Password provisioning](../../src/credential-provisioner.ts) · [Google identity and activation](../../src/registration-principal.ts)

**Browser responses.** Gateway checks the configured web origin for login and logout. It returns 429 when password hashing is busy and 503 when Authentication or the account lookup is unavailable. [Browser routes](../../../gateway/src/browser-auth.controller.ts) · [Gateway session client](../../../gateway/src/browser-sessions.ts)

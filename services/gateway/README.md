# Gateway

Gateway forwards `/api/account/emails` and its subpaths to Accounts. It sends `PATCH /api/profile/name` to Profiles. The [Gateway API reference](account.openapi.json) includes request and response examples.

`POST /api/registration` forwards JSON to Accounts with server-controlled service authentication. Gateway also forwards email verification and handles the optional Google OpenID Connect redirect and callback.

See the [registration guide](../../docs/service-design/registration.md) for the public request, service configuration, retries, and current limitations. Each provider owns its Protobuf schema and contracts package.

Build from the workspace root with `pnpm build`. Start this service with `pnpm --filter gateway start:prod`. Its `.env.example` lists configuration; runtime startup never changes schemas.

`GET /` remains the scaffold response. Registration creates pending account and credential records. Email verification activates the account independently of password login.

The browser uses `POST /api/auth/login`, `GET /api/auth/session`, `POST /api/auth/logout`, and `POST /api/auth/logout-all`. Gateway passes credential and session operations to Authentication over Connect and checks account eligibility with Accounts. The session cookie is HttpOnly, uses SameSite=Lax, and is Secure on HTTPS. Login and logout require the configured web origin. See the [registration guide](../../docs/service-design/registration.md#browser-sign-in).

## GeoIP

`GET /api/geoip` estimates the current visitor's network location. Call `GET /geoip` when connecting directly to Gateway. The endpoint accepts anonymous requests and takes no IP address parameter. A VPN or mobile network can place the estimate near its exit point.

```json
{ "location": { "countryCode": "US", "region": "California", "city": "Mountain View" } }
```

City and region can be null. Private, reserved, and unmapped addresses return `{"location":null}`. An unreadable database returns HTTP 503 for a public address. Responses use `Cache-Control: private, no-store`.

Gateway sends eligible addresses to GeoIP over Connect with its signed service identity. Set `GEOIP_RPC_URL` to the GeoIP origin. It defaults to `http://127.0.0.1:3023` when running standalone. The development stack supplies port 3123. Install and refresh the MMDB on the GeoIP host. [GeoIP service setup](../geoip/README.md)

For a reverse proxy, set `GEOIP_TRUSTED_PROXIES` to the comma-separated addresses or CIDRs of the proxies you operate. Have the edge replace `X-Forwarded-For` with its observed client address and each internal proxy append its peer. Gateway walks the chain from its socket to the first untrusted address. With the setting empty, Gateway uses its socket peer. The development PM2 configuration trusts loopback. Vite supplies its observed peer on this route, so a browser using the local development stack normally gets a null location.

Pages that display or use the estimate must link to the data provider under its attribution license. [IP Geolocation by DB-IP](https://db-ip.com) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

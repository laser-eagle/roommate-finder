# Database tools gateway

Shared Python package for local and staging Adminer and Mongo Express.
Both open directly without a developer-facing password. Backend database authentication remains enabled.

`AutomaticAccess` supplies Mongo Express web credentials to its protected backend.
`AdminerAccess` signs into Adminer with configured PostgreSQL credentials on the server side.
Adminer returns its own secure session cookies; the database password never reaches the browser.
When an Adminer GET request finds an expired session, the gateway signs in again and returns to the requested page.
An expired mutation returns an error asking the user to refresh and retry. The gateway never replays that mutation.

The developer panel imports these adapters and `forward` from `roommate_mongo_gateway`.
Its Docker image copies this package from the repository. Host Python is not required.
`pnpm dev:panel` reads the existing MongoDB web and PostgreSQL credentials into the container environment at startup.
Credentials never enter the image or command arguments.
For direct Compose usage, provide `MONGO_GATEWAY_USERNAME`, `MONGO_GATEWAY_PASSWORD`,
`ADMINER_GATEWAY_USERNAME`, `ADMINER_GATEWAY_PASSWORD`, and `ADMINER_GATEWAY_DATABASE` in the process environment.

Staging runs two restricted loopback services behind nginx:

| Tool | Gateway | Backend | VPN permission |
| --- | --- | --- | --- |
| Mongo Express | `127.0.0.1:9089` | `127.0.0.1:8081` | `8081` |
| Adminer | `127.0.0.1:9092` | `127.0.0.1:8080` | `8080` |

The standalone adapter accepts only loopback connections with HTTPS forwarding headers.
Nginx terminates TLS and checks the corresponding device permission on every request.
Both adapters reject foreign origins and require a matching Origin for mutations.
Environment labels remain visible. There are no password or sign-out controls in these environments.
Missing or invalid backend credentials produce an availability error, not a login prompt.

Copy this package to `/opt/roommate-finder/packages/mongo-express-gateway` before staging provisioning.
`configure_admin.py` starts both gateways before applying nginx configuration.
`configure_mongo_gateway.configure(tool)` accepts `mongo` or `adminer` and writes separate root-only systemd environment files.
DNS, certificate trust, and VPN installer configuration remain unchanged; no VPN reinstall is needed.

The package also exports the optional `Login` adapter for deployments that explicitly require form authentication.
Neither the developer nor staging configuration uses it.

Run gateway and adapter tests from the repository root:

```sh
python -m unittest discover -s admin/developer/tests -p 'test_*.py'
```

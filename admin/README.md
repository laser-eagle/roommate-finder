# Environment panels

| Connection | Address | Page |
| --- | --- | --- |
| Public | `https://admin.roommatefinder.eu/` | Developer onboarding, token requests, and installer downloads |
| Local | `https://admin.roommatefinder.local/` | Developer panel for local services and request traces |
| VPN | `https://admin.roommatefinder.staging/` | Testing/Staging panel with VPN administration permission |
| Unavailable | No address | Production â€” not implemented yet |

Each panel identifies its environment in the header and page title.
Neither panel has an environment navigation row.
Production has no link or backend.
The `developer` directory contains the local panel. The local server exposes no VPN administration or security-log endpoints.

## Developer panel

Run `pnpm dev` to start the local stack and its Developer panel.
Open [Developer](https://admin.roommatefinder.local/) to inspect local ports and open the app, inbox, or database tools.
Docker runs the panel and includes Python in its image. Host Python is not required.
The panel uses the `developer-panel` Compose service in the `roommate_finder` project.
`pnpm dev:stop` stops the container with the rest of the local stack.

Run `pnpm dev:panel` to start the Developer panel and the documentation portal together. Run `pnpm dev:panel:stop` to stop both containers.
Open [Live graph](https://admin.roommatefinder.local/admin/graph) to see the local Account and Profile nodes and their directed ownership edges. The view refreshes automatically and remembers each entity limit.
Startup builds the image, creates the local log directory if needed, and waits for the container health check.
It also removes the previous project-owned PM2 panel process.
The containers restart with Docker unless you explicitly stop them.

Open the [documentation library](https://docs.roommatefinder.local/) to search application guides and service documents. Select a service and open a flowchart to read it on the page. **Download source** saves the standalone Mermaid file. The reader also displays Markdown and OpenAPI operations. The catalog and original files are available at their repository paths, including [the JSON catalog](https://docs.roommatefinder.local/docs/catalog.json).

The `docs-portal` container serves the Vite single-page application and a snapshot of the catalog. Run `pnpm docs:generate` after changing service documentation, then run `pnpm dev:panel` to rebuild it. The Developer panel routes the docs hostname to this container over the Compose network on Docker Desktop and through loopback port 9182 on native Linux.

To edit the portal UI with live reload, run `npm install --no-package-lock` and `npm run dev` in `admin/docs`. Open the address printed by Vite. Restart the dev server to regenerate the document snapshot after editing a source guide or contract.

The image copies panel assets, trace-reader modules, and the shared Mongo Express gateway package. It contains no repository credentials or installed application dependencies.
The container mounts local PM2 logs and a dedicated certificate volume read-only.
Startup copies the current certificate into that volume through standard input, avoiding stale Windows bind-mount files.
The private key has mode `600` and belongs to the panel's runtime user. Certificate data never enters the image or command arguments.
Its filesystem is read-only, with a small temporary memory filesystem for loading the certificate.
It has no Docker socket access.

The launcher selects `admin/developer/compose.yaml` for Docker Desktop and `compose.linux.yaml` for native Linux engines.

The Storage page is available at `/admin/storage` on both private admin panels. Full developer startup starts a local coordinator. The panel launcher reads its administration and panel tokens from `services/storage/.env`. Set `STORAGE_PANEL_URL` to use another private coordinator.

On staging, set `STORAGE_PANEL_URL`, `STORAGE_ADMIN_TOKEN`, and `STORAGE_PANEL_TOKEN` in `/etc/roommate-admin/storage.env`. Protect the file with root ownership and mode `600`. Apply the updated private panel assets, nginx configuration, VPN broker, and admin service. Restart the broker and admin service to load the changes. [Storage setup and operator grants](../services/storage/README.md#admin-panel)

Docker Desktop uses `host.docker.internal` for service checks and maps loopback ports `443` and `80` to container ports `9091` and `9080`.
Native Linux uses host networking with HTTPS on loopback port `443` and an HTTP redirect on port `80`.
It binds both ports before dropping to the developer's UID/GID. Service checks reach other host processes on loopback.
Both configurations extend `compose.common.yaml`. [Docker networking modes](https://docs.docker.com/compose/how-tos/networking/)

Run `pnpm dev:panel` again after panel source changes to rebuild and update its container.
For direct Compose usage, run `pnpm dev:panel` once to create and populate the certificate volume.
Create your PM2 logs directory, then use the appropriate Compose file with `up --build --detach --wait`.
Set `DEVELOPER_PANEL_LOG_DIR` to mount a different local trace directory. `PM2_HOME` is also supported.

The local panel uses `https://admin.roommatefinder.local/`, without a port suffix. HTTP redirects to HTTPS.
It requires no staging credentials or VPN connection. Loopback ports `443` and `80` must be free before startup.
VPN installation and Windows VPN updates configure the local hostnames and certificate trust.
Panel startup runs the same setup. First setup can request administrator access and certificate trust approval.
It preserves unrelated hosts-file entries, saves a backup before adding the hostname, and rejects conflicting mappings.
Certificates last one year. Setup renews them when fewer than 30 days remain. Windows VPN install/update synchronizes the certificate into an existing panel container and reloads its HTTPS listener.
Windows stores the certificate and private key under `%LOCALAPPDATA%\RoommateFinder\developer-tls`, with restricted access.
On Windows, `server.pfx` contains the website certificate and its private key. The Docker health check uses the public CA in `certificate.pem`. Setup discards the CA signing key after it issues the website certificate.
macOS and Linux use `~/.local/share/RoommateFinder/developer-tls` and require OpenSSL, supplied by the VPN installer.
Windows trusts the public **Roommate Finder Local Development CA** for the current user. This CA signs the local HTTPS certificate. macOS and Linux setup trust the self-signed local server certificate.
The Windows VPN installer also checks the fingerprint of the **Roommate Finder VPN Enrollment CA** before it trusts that CA. [Local HTTPS and Firefox certificate warnings](../docs/local-development.md#firefox-certificate-warning)
Windows browser trust and container startup are verified. Native macOS and Linux trust-store checks remain pending.
Run `pnpm dev:panel:setup` to configure host certificate trust without starting the panel.
If the HTTPS listener reports `KEY_VALUES_MISMATCH`, run `pnpm dev:panel` from the current checkout. It prepares the server bundle, copies it into Docker, and reloads the listener.
Windows VPN updates refresh an existing local panel automatically. If Docker is stopped or absent, normal local startup loads the prepared certificate.
The same setup maps `adminer.db.local`, `postgres.db.local`, `mongo-express.db.local`, `mongo.db.local`, `neo4j.db.local`, and `neo4j-browser.db.local` to loopback.
Open [Adminer](https://adminer.db.local/), [mongo-express](https://mongo-express.db.local/), or [Neo4j Browser](https://neo4j-browser.db.local/) without a port suffix.
Neo4j clients use `bolt://neo4j.db.local:7687`. The Browser uses a secure WebSocket through the HTTPS panel.
Database clients use `postgres.db.local:55431` or `mongodb://mongo.db.local` with the existing credentials. MongoDB uses its default port `27017`.
The local HTTPS container routes Adminer to loopback port `8080` and mongo-express to port `8081`, with HTTP redirects to HTTPS.
Run the normal local stack, or start the databases and `pnpm dev:panel`, to make this route available.
The local server certificate covers the website, documentation, developer panel, and database tools. Setup replaces older certificates missing any required name.
Adminer and mongo-express open directly in development and staging. Their shared gateway supplies backend credentials privately.
Adminer keeps its forms, downloads, secure native session cookies, and CSRF checks. Its login server remains `postgresql` inside Docker.
Expired Adminer GET sessions recover automatically. Expired database mutations require a refresh and retry.
The backend's HTTP Basic authentication remains enabled on its original port. The HTTPS page does not display browser authentication popups.
It rejects foreign Host and Origin headers and serves only its listed assets and read endpoints.
Port checks use the standard local ports. A reachable port does not establish application health.
Installations with custom database ports must use their configured addresses instead of the default links.

The Developer dashboard shows local PM2 requests and the last 256 development registration test traces. The container mounts the current user's PM2 logs at `/pm2/logs` and reads the test trace database from `.temp/registration-traces/developer/dashboard/`. Both mounts are read-only.
It uses the same field filtering, bounded log window, and timeline display as Testing/Staging.
A new checkout displays an empty list until local services write trace events.

The `enrollment` directory contains the public page. The `panel` directory contains the private panel.
Nginx selects the page by its destination address. Client forwarding headers cannot select the private panel.
The public IP root still displays the Roommate Finder placeholder.
The public admin hostname displays developer onboarding. The old `/admin/` address redirects to this hostname.

## Enrollment

Open the public onboarding page and request a token with your approved email address.
Download and extract the Windows installer.
Run its entry point and enter your approved email address.
Enter the emailed token when prompted.
The installer enrolls the computer through the existing HTTPS API. The private key stays on the computer.
The installer also supports token requests.
An available token is emailed to an approved address. Otherwise, the request awaits administrator approval.
Unknown or disabled addresses receive the same browser response without a token or new approval request.
The mail service is active. Delivery to the Inbox still depends on recipient spam filtering.
Only generic packages without invitation tokens can pass the public download installation check.
Windows is the only public download with a completed native installation check.
The page, public download routes, and checksum manifest exclude macOS and Linux packages until native checks pass.
Platform build scripts remain available for internal development and verification.

## DNS and access

The public `admin` A record must point to `164.92.93.199`.
The public endpoint uses a separate trusted certificate for `admin.roommatefinder.eu`.
Its token form sends requests only to the public enrollment backend.
The private administration API and panel assets remain unavailable through this hostname.

VPN DNS listens on UDP and TCP port 53 at `10.77.0.1`.
It resolves `admin.roommatefinder.staging` to `10.77.0.1`.
Unknown names under `roommatefinder.staging` stay local. Other names use the server's existing resolver.
Windows uses split DNS for `roommatefinder.staging` and its subdomains.
Other Windows DNS queries use the existing resolver. Internet traffic keeps its existing route.
The macOS and Linux configurations use `DNS = 10.77.0.1` while connected.
Every active device can use DNS. Revoked devices cannot.
Devices with port `9090` permission also receive ports `80` and `443` for the same panel.
The staging panel opens directly without a username, password, or session cookie.
Both nginx and the API check the current administration permission for each request. Database-panel permission does not grant administration access.
Administrative actions still require the expected Origin and custom CSRF header.
No VPN client update is required for this change.

The [Security activity dashboard](https://admin.roommatefinder.staging/admin/security) shows recent Fail2ban logs. Select a source IP address to view related authentication records and web requests.

### Request traces

Staging registration runs save structured service events under `.temp/registration-traces/staging/<run-id>/`. On a configured staging runner, teardown publishes them to the private staging dashboard and prints the link for each registration. Look for **Registration E2E** in the request list. The dashboard keeps the last 256 imported traces separately from PM2 logs.

To configure another staging runner, provision the write-only publisher token from `/etc/roommate-admin/registration-trace-token` and the VPN CA certificate into `.secrets/registration-telemetry/token` and `.secrets/registration-telemetry/ca.crt` respectively. To retry, run `node infrastructure/Development/registration-e2e/publish-traces.mjs <saved-run-directory>`. The publisher uses the dashboard named in the run's parent directory. For an older staging archive, add `--target staging`. Older archives default to the Developer dashboard.

Open **Request traces** in the staging panel at `/admin/traces`. Select a recent request or paste the `X-Trace-Id` from a Gateway response. The timeline shows signing, verification, policy evaluations, and the final Gateway response when available. Refresh to see later events. A link ending in `#<trace-id>` opens that timeline directly.

The private admin API reads application service stdout from `/var/log/roommate/services` under its `rfvpn-admin` account. Point `ROOMMATE_TRACE_LOG_DIR` in `/etc/roommate-admin/traces.env` at a different readable directory if needed, then restart `roommate-vpn-admin`. Supply the PM2 stdout files there (for example `gateway-out.log` or `registration-profiles-out.log`). If services run on another host, forward or mount their logs at this location. The admin unit uses `ProtectHome=yes`, so its log source must be accessible outside user home directories. For development outside systemd the reader defaults to the local PM2 logs directory.

The list shows up to 60 recent requests from the last 256 KiB of each of the 32 most recently modified stdout files. Exact ID lookup searches that same window across files and displays up to 500 events. A missing completion can indicate an in-flight request, a service-initiated call, or incomplete logs.

IP country estimates use DB-IP Country Lite. Install `python3-maxminddb` on the server to enable country lookup. Download the MMDB release and verify the uncompressed file against the checksum on the release page. Install the MMDB file at `/var/lib/roommate-vpn/dbip-country.mmdb` with owner `root` and mode `0644`. Replace the file when you update the data. [DB-IP Country Lite releases](https://db-ip.com/db/download/ip-to-country-lite)

For city and region estimates, install DB-IP City Lite as `/var/lib/roommate-vpn/dbip-city.mmdb`. For network names and numbers, install DB-IP ASN Lite as `/var/lib/roommate-vpn/dbip-asn.mmdb`. Use the same checksum and ownership checks. [DB-IP City Lite releases](https://db-ip.com/db/download/ip-to-city-lite) Â· [DB-IP ASN Lite releases](https://db-ip.com/db/download/ip-to-asn-lite)

For source reviews, install the two `admin/systemd/roommate-security-evidence.*` units under `/etc/systemd/system`. Run `systemctl daemon-reload` and enable the timer with `systemctl enable --now roommate-security-evidence.timer`. The collector writes its snapshot to `/var/lib/roommate-security/evidence.json`.

## Deployment

The server requires the existing VPN services, nginx, and administrator credentials.
Copy `admin` to `/opt/roommate-finder/admin` and the updated VPN source to `/opt/roommate-vpn`.
Copy `packages/mongo-express-gateway` to `/opt/roommate-finder/packages/mongo-express-gateway`.
The admin provisioner starts this shared Mongo Express gateway before it applies the staging nginx configuration.
Copy the updated landing-page nginx configuration to its repository path under `/opt/roommate-finder`.
Run these commands as root:

```sh
apt-get install -y --no-install-recommends dnsmasq-base
python3 /opt/roommate-vpn/server/configure_dns.py
rfvpn sync
systemctl restart roommate-vpn-broker roommate-vpn-admin
python3 /opt/roommate-vpn/server/configure_admin.py
python3 /opt/roommate-vpn/build_installers.py --certificate /etc/roommate-vpn/ca.crt --server-settings /etc/roommate-vpn/settings.json --cache /var/lib/roommate-vpn/installer-cache --output /var/lib/roommate-vpn/generic-installers
python3 /opt/roommate-finder/admin/install.py --installers /var/lib/roommate-vpn/generic-installers
```

The installer checks nginx before reload. A failed check restores the previous configuration files.

For the public hostname, stage its HTTP certificate challenge route first:

```sh
python3 /opt/roommate-finder/admin/configure_domain.py
```

After the DNS record resolves on both authoritative nameservers, activate HTTPS:

```sh
python3 /opt/roommate-finder/admin/configure_domain.py --activate
```

The activation command obtains the certificate and checks Nginx before reload.
The certificate renewal hook reloads Nginx.
The public token endpoint requires POST, the expected Origin, and a custom request header.
Nginx limits requests per IP and permits only a small JSON body.

## Existing clients

### Migrate the staging hostname

The shared server uses `admin.roommatefinder.staging` after the November 22, 2026 deployment.
Its DNS, certificate, Nginx configuration, panel labels, API origins, and public Windows installer use the new hostname.
Existing Windows clients still require the DNS helper or updated installer.

1. Deploy the updated VPN source and administration assets with the deployment procedure above.
2. Run `configure_dns.py` to activate the new DNS zone.
3. Run `configure_admin.py` to issue the new hostname certificate and restart the administration API.
4. Run `admin/install.py` with rebuilt generic installers to activate the new Nginx hostname and public links.
5. Run the updated Windows DNS helper on existing Windows clients, or run the updated installer again.
6. Open `https://admin.roommatefinder.staging/` and sign in again.

The certificate uses the existing VPN CA. Trace publishers keep their existing CA and token files.
Windows migration removes old `.int` rules only when the previous installer created them.
It preserves manual rules and keeps the old rules if the new configuration fails.
The old hostname is no longer an accepted API origin. There is no compatibility alias.

Run the updated installer again to add DNS without enrolling another device.
The installer preserves the device identity and reconnects the tunnel.
For an existing Windows connection, this helper updates DNS and checks the hostname and routes:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File infrastructure/VPN/installers/Update-WindowsDns.ps1
```

The helper requests administrator elevation. On failure, it restores the old configuration.

## Verification and limits

Run the local panel checks from the repository root:

```sh
python -m unittest discover -s admin/developer/tests -v
node --test admin/developer/tests/browser.test.mjs
```

The browser check requires Playwright Chromium. Set `PANEL_BROWSER_CHANNEL=msedge` to use an installed Microsoft Edge browser.
The browser check starts a temporary local server and uses disposable trace logs.
Fresh browser sessions passed direct-access checks for Developer access, Request traces, and Security activity over trusted staging HTTPS.
The 25 targeted administration tests passed on Ubuntu. Revoked and unknown devices failed live API access checks.
The rebuilt public Windows installer passed checksum and DNS-helper checks. The public onboarding link uses the staging hostname.
The earlier live checks below cover the previous hostname.

All 37 VPN tests passed on Ubuntu on November 14, 2026.
Live checks passed for public enrollment, the Windows download, private authentication, panel assets, and the admin API.
Forged forwarding headers did not expose private APIs or assets.
The current Windows connection passed system DNS, UDP/TCP DNS, public-name resolution, and authenticated panel checks.
Native macOS and Fedora installation checks remain pending.

The public onboarding hostname and the Testing/Staging panel use HTTPS.
Private HTTP requests redirect to the staging HTTPS hostname inside WireGuard.
Installer enrollment uses the existing HTTPS API and bundled CA.

The public onboarding check uses a random address under the reserved `example.invalid` domain:

```powershell
python admin/check_onboarding.py
```

It checks routing, TLS, assets, downloads, private route rejection, and token-request origin controls.
It sends no real email and creates no developer access.

On November 14, 2026, the public onboarding check passed against the live hostname.
The browser form and 390-pixel phone layout also passed. Ten existing token-approval and delivery tests passed.

# Roommate Finder staging app

After activation, VPN users with staging app access can open `https://roommatefinder.staging/`. The server checks the tip of GitHub's `main` branch every two minutes. It builds the exact commit on the server. Images stay on that machine. The served commit is available at `/revision.txt`.

The release includes the React app, Gateway, Authentication, Authorization, Accounts, Profiles, GeoIP, Graph, Documents, and Storage. Nginx serves the built web files. It forwards the browser's API routes to Gateway. The backend containers listen on loopback. PostgreSQL, MongoDB, and Neo4j keep their data across releases.

## Prepare the host after the capacity upgrade

Use the SSH address in `.ssh/server-ip.txt`. The deployment requires Linux, Git, Docker Engine, Docker Compose, Bash, curl, Python 3, and the existing VPN services. Run the following setup as root on the upgraded staging server. Keep the existing database and mail installations. [Shared server access](../Development/SERVER.md#credentials)

1. Put the reviewed files from this directory in `/opt/roommate-staging`. Give root ownership of the directory and files.
2. Give this host read-only access to the repository. For a private repository, configure a dedicated GitHub deploy key and verify GitHub's SSH host key.
3. Initialize the release directories and the Git remote once.

   ```sh
   install -d -m 0700 /etc/roommate-staging /var/lib/roommate-staging/source.git
   chmod 0755 /var/lib/roommate-staging
   install -d -m 0755 /var/lib/roommate-staging/geoip
   install -d -o 1000 -g 1000 -m 0700 /var/lib/roommate-staging/storage
   git init --bare /var/lib/roommate-staging/source.git
   git --git-dir=/var/lib/roommate-staging/source.git remote add origin git@github.com:laser-eagle/roommate-finder.git
   bash /opt/roommate-staging/deploy.sh prepare
   ```

   The final command builds the release and creates persistent service signing keys. It prints the commit ID. Keep the generated files in `/etc/roommate-staging/keys`. Use the printed ID for `REVISION` in the schema command below.
4. Install the verified DB-IP City database in `/var/lib/roommate-staging/geoip/dbip-city.mmdb`. Give the container user read access. [GeoIP setup](../../services/geoip/README.md#run-locally)
5. Supply an authenticated Neo4j database. To run it on the upgraded host, put an initial random `NEO4J_PASSWORD` in `/etc/roommate-staging/neo4j.env` and set mode `0600`.

   ```sh
   docker compose --env-file /etc/roommate-staging/neo4j.env -f /opt/roommate-staging/neo4j.yaml up -d
   ```

## Configure staging credentials

Use `127.0.0.1` and the server's published database ports for databases on the same host. The shared PostgreSQL installation uses port `5432`. Use the existing staging database names. Confirm that MongoDB supports replica-set sessions for Documents recovery.

Create a root-only `schema.env` in `/etc/roommate-staging`. Set `POSTGRES_URL`, `MONGODB_URL`, `NEO4J_URL`, `NEO4J_USER`, `NEO4J_PASSWORD`, and `NEO4J_DATABASE`. Set the database names in the URLs. Run the schema check before the first release. Repeat it when a commit changes a schema. The check creates missing schemas, checks existing definitions, and installs service grants. Resolve schema drift before deploying. Existing data stays in place.

```sh
docker run --rm --network host --env-file /etc/roommate-staging/schema.env \
  -v /opt/roommate-staging/ensure-schema.mjs:/setup.mjs:ro \
  "roommate-staging:${REVISION:?set the prepared commit ID}" node /setup.mjs
```

Create the following service environment files under `/etc/roommate-staging`. Use mode `0600` and root ownership for Compose environment files. Give each PostgreSQL login membership in its `roommate_<service>_runtime` role. Use service-specific database credentials. [Runtime grants](../../packages/persistence/runtime.md)

| File | Required settings |
| --- | --- |
| `authentication.env`, `profiles.env` | Each service's `POSTGRES_RUNTIME_URL` |
| `accounts.env` | `POSTGRES_RUNTIME_URL`, `REGISTRATION_SMTP_URL`, and an authorized `REGISTRATION_EMAIL_FROM` sender |
| `authorization.env` | `AUTHORIZATION_NEO4J_URL`, `AUTHORIZATION_NEO4J_USER`, `AUTHORIZATION_NEO4J_PASSWORD`, and `AUTHORIZATION_NEO4J_DATABASE` for graph reads |
| `graph.env` | `POSTGRES_RUNTIME_URL`, `NEO4J_RUNTIME_URL`, `NEO4J_RUNTIME_USER`, `NEO4J_RUNTIME_PASSWORD`, and `NEO4J_RUNTIME_DATABASE` for graph projection |
| `documents.env` | `POSTGRES_RUNTIME_URL`, `MONGODB_RUNTIME_URL`, and `STORAGE_SERVICE_TOKEN` |
| `storage.env` | The same `STORAGE_SERVICE_TOKEN` as Documents. Set independent `STORAGE_ADMIN_TOKEN`, `STORAGE_PANEL_TOKEN`, and `STORAGE_PROFILE_KEY` values. Generate each with `openssl rand -hex 32`. |
| `documents-recovery.env` | The Documents PostgreSQL and MongoDB runtime connection variables. Storage reads this file in its container. Set owner to UID `1000` and mode `0400`. |

Configure SMTP for staging recipients and verify the sender with the mail administrator. Set the protected Storage admin panel connection on the VPN host if needed. [Mail settings](../Mail/README.md) · [Storage setup](../../services/storage/README.md)

## Activate the VPN site

1. Install the reviewed VPN server modules from this release in `/opt/roommate-vpn/server`. Include `model.py`, `network.py`, `web_access.py`, `configure_admin_tls.py`, and `configure_dns.py`. Copy the updated admin panel JavaScript to its existing panel directory.
2. Apply the certificate and the Nginx site. The existing VPN CA signs the app hostname. The browser uses the CA installed with the VPN.

   ```sh
   python3 /opt/roommate-vpn/server/configure_admin_tls.py
   install -m 0644 /opt/roommate-staging/staging.nginx.conf /etc/nginx/conf.d/roommate-staging.conf
   nginx -t && systemctl reload nginx
   systemctl restart roommate-vpn-broker roommate-vpn-admin
   rfvpn sync
   ```

3. Install the release service and timer. Start the first release before publishing the DNS record.

   ```sh
   install -m 0644 /opt/roommate-staging/roommate-staging.{service,timer} /etc/systemd/system/
   systemctl daemon-reload
   systemctl start roommate-staging.service
   python3 /opt/roommate-vpn/server/configure_dns.py
   systemctl enable --now roommate-staging.timer
   ```

4. Grant logical port `9185` to the VPN devices that need the app. New developer invitations include this permission. For an existing device, use `rfvpn list`, then `rfvpn permissions DEVICE_ID --ports COMPLETE_PORT_LIST`. Include its existing ports and `9185`. The app uses HTTPS port `443` in the browser.
5. From an authorized VPN device, open `https://roommatefinder.staging/signup` and `https://roommatefinder.staging/revision.txt`. Compare the revision with `git ls-remote origin refs/heads/main`. Verify email delivery and sign-in with a staging account.

## Release behavior

The timer serializes updates. A build or test failure leaves the active release in service. After a successful build, Compose replaces the application containers. Requests can briefly fail during replacement.

Before accepting a release, the service checks container health, the HTTPS revision, and the Gateway registration endpoint. A failed activation restores the previous containers and web files. If the host restarts during activation, the next run resumes recovery. The service keeps the current and previous successful releases.

Read the latest deployment log with `journalctl -u roommate-staging.service -n 100`. To suspend automatic updates, run `systemctl stop roommate-staging.timer`. Revert a bad commit on `main` to deploy the corrected source through the same workflow.

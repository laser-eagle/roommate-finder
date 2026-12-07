# Storage

Storage gives Documents one private HTTP endpoint for immutable files. The coordinator runs in NestJS. A device agent runs on each self-hosted storage machine.

## Run locally

Use Node.js 24.11 or later and the repository's pnpm version. From the workspace root, run `pnpm --filter storage... build`. In `services/storage`, copy `.env.example` to `.env`. Generate separate random tokens for the service and the operator. This command generates one token.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Run `pnpm start`. The default address is `127.0.0.1:3024`. The development configuration takes snapshots on the same disk. Configure an off-site destination before storing real documents. Run `pnpm admin status` to see node health and backup status.

Use one coordinator process per deployment. It owns the SQLite registry and controls writes and migrations. Store its database on persistent local disk. Keep a protected host backup of the registry, tunnel configuration, and credentials. Each live bucket or disk namespace needs one writer. Garage accepts overlapping S3 writes from independent clients.

## Select a backend

### Admin panel

Open **Storage** at `/admin/storage` in the Developer panel or private staging panel. The overview shows the active backend, Garage health, device heartbeats, and backup status.

Full local startup with `pnpm dev` starts Storage, a Docker WireGuard hub, and a Garage seed. The seed uses one replica and a 1 GiB allocation for development. The default primary and backups use the local filesystem. Adding a node does not migrate existing files.

1. Open **Storage → Devices** in the local Developer panel. The **Coordinator URL** is `https://storage-hub:8443`. Select **Show join key**.
2. Download the Compose file. On the same Docker engine, run `docker compose up -d` in the download directory. Startup has already built the node image.
3. Open `http://127.0.0.1:3911` and enter the URL, join key, failure zone, and disk allocation. The Devices table shows the node’s heartbeat and Garage membership.

The development URL resolves inside the private Docker network. The downloaded Compose file connects the node to that network and mounts the public TLS certificate. To run the node directly from the repository, use `docker compose -f services/storage/agent/compose.yaml -f services/storage/deploy/development/node.override.yaml up -d`. Use the deployment instructions below for nodes on other machines.

`pnpm dev:stop` stops the hub and seed. Their Docker volumes retain the WireGuard identity, certificate, and Garage data. The join key persists under `services/storage/state/development`. Set `STORAGE_LOCAL_HUB=false` in `services/storage/.env` to skip the managed hub. An explicitly configured external hub takes precedence.

For an existing installation, set a separate `STORAGE_PANEL_TOKEN` in the coordinator and panel. Set `STORAGE_PROFILE_KEY` to a random 32-byte hex key on the coordinator. Back up this key and the SQLite registry together in protected host backups. The registry contains the operator audit and the connection profiles.

1. Add approved destinations to `STORAGE_APPROVED_DESTINATIONS` on the coordinator. See the [environment template](.env.example).
2. Restart the coordinator after a configuration change.
3. Open **Backends**. Select an approved destination, name the connection, and test it. The test lists objects using the supplied credentials.
4. Select **Migrate here** to copy and verify the primary, or **Use for backups** to select an empty backup destination. **Backups** shows progress, errors, and recovery points in current and previous vaults.

Use **Devices** to download the Garage node Compose file. Each Docker node has its own local dashboard and setup form. Native agents and adapters can use the invitation form. Set `STORAGE_AGENT_BUNDLE` to the packaged native agent archive to enable that download. [Node setup and packaging](agent/README.md)

### File operators

Run these commands from the storage service directory on the coordinator host.

| Command | Result |
| --- | --- |
| `pnpm file-operator grant local:alex` | Prints a one-time code valid for ten minutes. Enter it in **Files** to start a 15-minute session. |
| `pnpm file-operator grant vpn:12` | Grants file access to staging VPN device 12. The device also needs administration permission. |
| `pnpm file-operator revoke local:alex` or `pnpm file-operator revoke vpn:12` | Revokes file access and outstanding tickets for that identity. |

The Files view searches by name or object key. In Documents mode, configure `DOCUMENTS_URL`, the Storage service signing key, and its public key in the Documents and Authorization registries. Documents checks the active operator grant, the one-time request ticket, and the latest file scan before it releases bytes. The audit records the operator, operation, object, and outcome in the registry's `file_audit` table.

Standalone mode uses the local object catalog. The first startup indexes existing objects in the background. Standalone objects have no Documents scan status. Keep application deployments in Documents mode.

### Backend configuration

| Configuration | Required values | Behavior |
| --- | --- | --- |
| `STORAGE_BACKEND=filesystem` | `STORAGE_ROOT` | Stores files on a dedicated local volume. |
| `STORAGE_BACKEND=s3` | `STORAGE_BUCKET`, `STORAGE_REGION` | Uses AWS credential discovery or the configured access key. |
| S3-compatible service | Same S3 values, plus `STORAGE_ENDPOINT` | Uses a path-style S3 endpoint, including Garage. |
| `STORAGE_BACKEND=agent` | `STORAGE_DEVICE_ID` | Resolves an enrolled adapter through the registry and its private address. |

For explicit S3 credentials, use `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, and an optional `STORAGE_SESSION_TOKEN`. The default object prefix is `objects/`. Uploads spool to local temporary storage. Allow space for concurrent uploads. Objects larger than 64 MiB use multipart upload.

To replace a backend, set the destination values with the `NEXT_` prefix. Restart Storage to load the configuration. Run `pnpm admin migrate`. The coordinator pauses writes, verifies every copied file, and records the active backend in SQLite. Reads continue during the copy. Keep both backend configurations available across restarts. The next migration switches back and requires a compatible destination.

## Connect storage hosts

1. On a Linux hub, install WireGuard, iptables, and systemd. Run `sh deploy/setup-hub.sh` as root. The dedicated subnet is `10.78.0.0/24`. Allow inbound UDP port 51821.
2. Set the `STORAGE_WG_*` values in the environment template. Use the hub public key printed by the setup script. The coordinator needs permission to manage peers on this interface.
3. Bind the coordinator to the storage interface. Set `STORAGE_PRIVATE_URL=http://10.78.0.1:3024`. Set `STORAGE_OPERATOR_URL` to the same private endpoint for the operator CLI.
4. Expose only `POST /devices/enroll` through an HTTPS reverse proxy. Keep the object and administration routes on the private network. Use a rate limit on public enrollment requests.
5. For Garage disk nodes, start the seed with `docker compose --env-file .env -f deploy/compose.yaml up -d`. Configure its local administration URL and matching credentials. The supplied configuration targets three replicas. Use three always-on storage nodes in independent failure zones.
6. Generate a separate random 32-byte key with the command in **Run locally**. Set `STORAGE_GARAGE_JOIN_KEY` on the coordinator and restart Storage. Distribute this key only to trusted Garage hosts. Each admitted host receives the cluster RPC secret. Removing or rotating the join key controls future registrations. Retire an existing node separately.
7. Start the [Garage node Compose file](agent/compose.yaml) on each disk host. Complete setup at `http://127.0.0.1:3911` or supply the settings at startup. Use **Storage → Devices** to check fleet health. For a native filesystem or bucket adapter, issue an adapter invitation. [Installation and unattended setup](agent/README.md)
8. Once the Garage layout is healthy, create a private bucket and application key with the Garage CLI. Grant that key read and write access to this bucket. Point the coordinator's S3 adapter at the seed. [Garage cluster guide](https://garagehq.deuxfleurs.fr/documentation/cookbook/real-world/)

A sleeping device keeps its identity and allocation. The coordinator marks it offline after 90 seconds. To remove a device, run `pnpm admin retire DEVICE_UUID`. Garage drains its data before the coordinator removes the WireGuard peer. Migrate away from an active adapter before retirement.

## Documents and the object API

Set `STORAGE_URL` and `STORAGE_SERVICE_TOKEN` in Documents. Build Documents and Authorization to load the Documents access policy. Domain services retain immutable version IDs.

| Method and route | Result |
| --- | --- |
| `PUT /objects/:key` | Streams bytes, then returns key, SHA-256, and size. Identical retries succeed. Conflicting bytes return 409. |
| `GET /objects/:key` | Returns the byte stream. |
| `GET /objects/:key/stat` | Returns key, SHA-256, and size. |
| `DELETE /objects/:key` | Removes the live object. Repeated deletion succeeds. |
| `GET /objects` | Streams keys, one per line. |

Use the service bearer token on these internal routes. Keys contain 1–120 lowercase letters, digits, underscores, or hyphens and start with a letter or digit. Keep raw storage credentials on trusted services.

Documents accepts a signed Gateway upload at `PUT /internal/documents/assets/:id/versions/:version`. Use `application/octet-stream` and a positive `x-version-number`. A domain service can request `GET /internal/documents/bindings/:id/bytes` after it authorizes the recipient. Documents checks the calling domain, binding, scan, file status, and grant. New uploads await the Documents scan and binding workflow.

## Backup and recovery

Configure an independent off-site store with the `BACKUP_` prefix. Give the backup identity separate credentials and its own directory or bucket. The backup worker needs list, read, write, and delete permissions within that destination. Use storage-side encryption and protected versions for the backup destination.

For Roommate Finder, set `STORAGE_STANDALONE=false` and `DOCUMENTS_RECOVERY_ENV`. The latter identifies a protected environment file with Documents PostgreSQL and MongoDB runtime URLs. MongoDB must support snapshot sessions and transactions. Keep the Documents service, its recovery tool, and its dependencies in the deployment.

Storage takes a snapshot on startup when one is due, then every 24 hours. It retains snapshots from the latest 30 backup days. It verifies copied files before publishing the manifest. A restore drill runs at the first backup and every 30 days. The drill restores bytes to a temporary directory and checks metadata references. The status endpoint and service log report backup failures. A hub outage interrupts traffic through that hub.

- To create a recovery point now, run `pnpm admin backup`.
- To list recovery points, run `pnpm restore list`.
- To list an earlier vault, run `pnpm restore --vault VAULT_ID list`. The Backups view shows its ID. To restore from that vault, run `pnpm restore --vault VAULT_ID SNAPSHOT EMPTY_DIRECTORY`.
- To recover files, run `pnpm restore SNAPSHOT EMPTY_DIRECTORY`. The result contains an `objects` directory and the Documents metadata export.
- To restore grants and metadata, initialize empty Documents databases. Set `DOCUMENTS_RECOVERY_ENV` to those target connections and `RESTORE_DOCUMENTS=true` before running the restore command. Keep Documents offline until the recovered object root and metadata are both in service.

The prototype holds the metadata export and manifest in memory. During backup, uploads resume after the coordinator captures the metadata and object list. Deletions resume after the backup finishes.

## Verification

Run `pnpm --filter storage test` after building. With Docker available, run `pnpm --filter storage test:garage`. Build Documents and Authorization, then run `pnpm --filter storage test:documents`. Both integration tests use disposable containers and loopback ports.

To exercise HTTPS enrollment and a real WireGuard tunnel, prepare the bundles and run these commands from the workspace root.

```sh
pnpm --filter storage deploy --prod --legacy --node-linker hoisted .temp/storage-hub-test-release
pnpm --filter @roommate/storage-agent deploy --prod --legacy --node-linker hoisted .temp/storage-agent-release
docker build -t rf-storage-wg-test services/storage/test/wireguard
node --test services/storage/test/wireguard/connectivity.mjs
docker build -t roommate-garage-node:2.6.0 services/storage/agent
node --test services/storage/test/wireguard/garage-node.mjs
```

The Garage node test uses Playwright Chromium. Set `PANEL_BROWSER_CHANNEL=msedge` to use an installed Edge browser.

With `pnpm dev` running, `node --test services/storage/test/development-hub.mjs` verifies the live setup form. It downloads Compose, joins a temporary node, waits for active membership, and retires the node. The registry keeps the retirement record.

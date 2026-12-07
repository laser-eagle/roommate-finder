# Storage Agent

The agent starts at boot. It opens a WireGuard tunnel and contacts the coordinator every 20 seconds. Each device keeps a local identity and a marker on its storage volume.

## Run a Garage node with Docker

Use Linux containers with WireGuard kernel support on the Docker host or its Linux VM. Docker Desktop must be running.

For local development, run `pnpm dev`, then open **Storage → Devices**. Use the displayed coordinator URL and select **Show join key**. Use the Compose file from that panel on the same Docker engine. It includes the development network and the hub’s public certificate. The local engine already has the image.

1. In the coordinator’s **Storage → Devices** panel, download the Compose file and node image to the storage host.
2. From that directory, run `docker load -i roommate-garage-node.tar`. If your registry supplies the image, set `STORAGE_NODE_IMAGE` in `.env` instead.
3. Run `docker compose up -d`.
4. Open [the node dashboard](http://127.0.0.1:3911) on that host. Enter the coordinator’s public HTTPS origin and Garage join key. Enter the host’s failure zone and its disk allocation in GiB.

The dashboard reports membership, free space, the last heartbeat, and connection errors. The node stores its identity and data in separate Docker volumes. Keep both volumes when you update the container. The allocation controls Garage placement. Use a dedicated disk or filesystem quota for a hard limit.

For a VPS, forward the dashboard port with `ssh -L 3911:127.0.0.1:3911 user@vps`. Then open the dashboard on your computer. Set `STORAGE_DASHBOARD_PORT` in the Compose directory to change the published port.

If the coordinator uses a private TLS certificate authority, mount its CA certificate in the container. Set `NODE_EXTRA_CA_CERTS` in the Compose service environment to the mounted file path.

### Unattended setup

Create `config/garage-join-key.txt` beside the Compose file. Put the coordinator’s `STORAGE_GARAGE_JOIN_KEY` value in that file. Restrict access to the account that runs Docker. Put the following settings in `.env`.

```dotenv
STORAGE_COORDINATOR_URL=https://storage.example.org
STORAGE_ZONE=office-a
STORAGE_CAPACITY_GIB=100
```

Run `docker compose up -d`. The node joins automatically and serves the same dashboard. After the first connection, each node uses its own credential. You can remove the join key file or rotate the coordinator’s key without interrupting connected nodes.

### Build and distribute the image

Run these commands from the workspace root.

```sh
docker build -t roommate-garage-node:2.6.0 services/storage/agent
docker save -o roommate-garage-node.tar roommate-garage-node:2.6.0
```

The archive runs on hosts with the same CPU architecture. Set `STORAGE_NODE_IMAGE_ARCHIVE` on the coordinator to the archive’s path to enable the panel download. Development also checks `services/storage/agent/dist/roommate-garage-node.tar`. For a fleet with multiple architectures, publish the corresponding builds to your own registry.

## Prepare a native agent or adapter

Build on a machine with the workspace checkout. Use a new output directory.

```sh
pnpm --filter @roommate/storage build
pnpm --filter @roommate/storage-agent deploy --prod --legacy --node-linker hoisted .temp/storage-agent
tar -czf roommate-storage-agent.tgz -C .temp/storage-agent .
```

Install Node.js 24.11 or later and WireGuard on the device. On Linux and macOS install `wg-quick`. For a Garage disk node, install Docker and pull `dxflrs/garage:v2.6.0`. The service account must be able to reach the Docker engine. On laptops with Docker Desktop, the engine can depend on an interactive login. A filesystem adapter uses Node.js and WireGuard directly.

## Install on a device

1. Extract the bundle as an administrator. On Linux or macOS, use `/opt/roommate-storage-agent`. On Windows, use `%ProgramFiles%\Roommate Storage Agent`. Restrict changes to the application and its configuration to administrators.
2. Prepare a dedicated storage volume. Create its mount directory. Set an operating-system quota or use a dedicated partition for the allocated capacity.
3. Copy `.env.example` to a protected environment file. Set the enrollment HTTPS URL, invitation, absolute storage volume path, and private state path. Windows setup stores state under the protected installation directory.
4. For a bucket adapter, set `STORAGE_BACKEND=s3` and the device's S3 configuration. Credentials stay on that device. For disk-backed Garage nodes, the coordinator supplies the cluster configuration.
5. On Linux or macOS, run `sudo sh installers/install-unix.sh /absolute/path/to/agent.env`. On Windows, run `installers\install-windows.ps1 -EnvironmentFile C:\absolute\agent.env` in an elevated PowerShell window.
6. Look for the device in `pnpm admin status` on the coordinator. A Garage device becomes active after its layout is applied. An adapter serves authenticated streams at its private address on TCP port 3910.

The installer can run again with the same state. Preserve the identity directory and volume marker. If the volume disappears, the agent stops serving bytes and reports a fault. After the original volume returns, the service resumes.

Use only trusted, operator-managed machines as Garage peers. They hold the cluster RPC secret. To retire a device, use the coordinator first. Once its phase is `retired`, remove the platform service and its local credentials.

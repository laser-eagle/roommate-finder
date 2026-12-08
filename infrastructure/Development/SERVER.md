# Shared testing and staging server

The server at `164.92.93.199` runs Ubuntu 24.04.
The deployment contains MongoDB with mongo-express and PostgreSQL with Adminer. Neo4j is excluded.
The installation directory is `/opt/roommate-finder/infrastructure/Development`.
Use local Docker databases for day-to-day development. [Local database setup](README.md)

Nginx serves the [placeholder landing page](http://164.92.93.199/) on HTTP port 80.
See the [landing page setup](../LandingPage/README.md) for its source and installation details.
The [public onboarding page](https://admin.roommatefinder.eu/) provides access-token requests and VPN installers.
The [private admin panel](https://admin.roommatefinder.staging/) requires VPN DNS, administration permission, and administrator credentials.
The [admin guide](../../admin/README.md) covers deployment and DNS.

The [staging app guide](../Staging/README.md) covers the prepared VPN hostname and deployment from `main`. Activation is pending the server upgrade.

Docker Engine and Compose come from the official Docker package repository.
Docker starts at boot. Both databases and admin panels use the `unless-stopped` restart policy.
Named volumes store database data.

The latest server check reports about 961 MiB of RAM and a 2 GiB swap file.
The swap file is `/swapfile-roommate-dev`, with a persistent entry in `/etc/fstab`.
This capacity supports light development. Heavy queries can require more RAM.

## Credentials

Each service directory on the server contains a `.env` file with permissions `0600`.
Each database has a separate generated password.
Local copies are in the ignored `.secrets/development` directory:

- `MongoDB.env`
- `PostGreSQL.env`

Read the staging SSH address from `.ssh/server-ip.txt` in the repository root.
The SSH user is `root`. OpenSSH uses `.ssh/roommate_finder`, and PuTTY uses `.ssh/roommate_finder.ppk`. The key passphrase is in `.ssh/pass.txt`.
No credentials belong in version control.

## Connect through the VPN

Developers use the self-hosted WireGuard VPN at `10.77.0.1`.
The [VPN guide](../VPN/README.md) covers preconfigured installers, enrollment, and per-device port permissions.
PostgreSQL uses `postgres.db.staging:5432`. MongoDB uses `mongo.db.staging:27017`.
Adminer uses `https://adminer.db.staging/`. Mongo-express uses `https://mongo-express.db.staging/`.
Each endpoint requires an explicit VPN permission. Database and panel credentials still apply.

Docker ports retain their localhost bindings. Separate VPN-only proxies provide the private endpoints.
Existing administrator SSH tunnels remain available.

## Connect through an administrator SSH tunnel

From the repository root, run this command in PowerShell:

```powershell
ssh -i .ssh/roommate_finder -N -o ExitOnForwardFailure=yes -L 127.0.0.1:27017:127.0.0.1:27017 -L 127.0.0.1:5432:127.0.0.1:5432 -L 127.0.0.1:8080:127.0.0.1:8080 -L 127.0.0.1:8081:127.0.0.1:8081 root@164.92.93.199
```

Keep this terminal open while you use the databases.
The tunnel requires unused local ports `27017`, `5432`, `8080`, and `8081`.
If a local database uses either port, change the first port in its forwarding argument.

The observed SSH host fingerprint is:

```text
SHA256:3Z+zpFz+i0snmZu4jYf8PVKH7n5e2+wBSLHjVKTgdTc
```

| Service | Tunnel endpoint | User | Database | Authentication database |
| --- | --- | --- | --- | --- |
| MongoDB | `mongo.db.local:27017` | `roommate` | `roommate_finder` | `admin` |
| PostgreSQL | `postgres.db.local:5432` | `roommate` | `roommate_finder` | `roommate_finder` |

All four Docker ports bind to `127.0.0.1`. Remote connections use the VPN proxies or this SSH tunnel.
MongoDB creates the application database on its first write.

## Admin panels

With the tunnel open, visit the required panel:

- PostgreSQL: [Adminer](http://127.0.0.1:8080).
- MongoDB: [mongo-express](http://127.0.0.1:8081).

For Adminer, select **PostgreSQL** and enter these values:

| Field | Value |
| --- | --- |
| Server | `postgresql` |
| Username | `roommate` |
| Password | `POSTGRES_PASSWORD` from `.secrets/development/PostGreSQL.env` |
| Database | `roommate_finder` |

For mongo-express, use `MONGODB_ADMIN_USERNAME` and `MONGODB_ADMIN_PASSWORD` from `.secrets/development/MongoDB.env`.
The browser requests these credentials through HTTP Basic authentication inside the SSH tunnel.
The MongoDB web password is separate from its database password.

## Initialize staging schemas

Connect through the VPN or an administrator SSH tunnel. Create `.env.test` at the repository root with the administrative connection settings for staging.

Set `POSTGRES_URL` to the PostgreSQL URL that names the staging database. Set `MONGODB_URL` to include MongoDB in the same run.

```sh
pnpm db:init:test
```

The command reads the staging file and initializes the service schemas for the stores configured there. [Initialization requirements](../../packages/persistence/README.md#initialize-a-shared-test-or-staging-database)

## Rebuild staging PostgreSQL

**`pnpm db:rebuild:staging` permanently erases all data in the PostgreSQL database named by `POSTGRES_URL` in `.env.test`.**

Connect through the VPN or an administrator SSH tunnel. Use a PostgreSQL administrator that can drop and create the staging database.

```sh
pnpm db:rebuild:staging
```

The command disconnects active sessions in that database and rebuilds it from the current service schemas. It restores grants for existing service runtime roles.

## Manage the services

Connect to the server:

```powershell
ssh -i .ssh/roommate_finder root@164.92.93.199
```

Change to one service directory:

```sh
cd /opt/roommate-finder/infrastructure/Development/MongoDB
# Or: cd /opt/roommate-finder/infrastructure/Development/PostGreSQL
```

Set `POSTGRES_PORT=5432` in the server's PostgreSQL `.env` to match the VPN proxy and SSH tunnel target.

Run the required command:

```sh
docker compose ps
docker compose logs --tail 50
docker compose stop
docker compose up -d --wait --wait-timeout 180
```

The repository scripts `start.py`, `stop.py`, `restart.py`, and `status.py` expect all three databases.
They are excluded from this two-database deployment.
Use the service commands above for this server.

Installation and startup logs are in `/root/roommate-provisioning` on the server.

## Installation source

The installation uses the [official Docker instructions for Ubuntu](https://docs.docker.com/engine/install/ubuntu/#install-using-the-apt-repository).

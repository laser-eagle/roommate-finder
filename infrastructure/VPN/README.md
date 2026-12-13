# Development VPN

WireGuard and the enrollment service run on `164.92.93.199`.
Developers connect to approved services at `10.77.0.1`.
The VPN routes only this server address. Normal internet traffic uses the developer's existing connection.

Windows uses split DNS. Only `roommatefinder.staging`, `db.staging`, and their subdomains use the VPN DNS server at `10.77.0.1`.
Public names use the computer's existing DNS configuration. Setup preserves Wi-Fi and Ethernet DNS configuration.
Reinstallation removes the old global VPN DNS directive and preserves the device identity.
It reuses matching Windows DNS rules and stops if an existing rule uses a different server for either namespace.
Linux and macOS installers still configure the VPN resolver for all DNS queries.

## Install a developer computer

1. Get the installer ZIP for your operating system from the administrator.
2. Extract the ZIP.
3. Open the installer for your platform.
4. Approve the administrator permission prompt.
5. Enter your allowed email address, then paste the token received by email.

| Platform | Entry point | Dependencies |
| --- | --- | --- |
| Windows 11, x64 or ARM64 | `Install-Windows.cmd` | Bundled signed WireGuard MSI and Windows PowerShell |
| macOS, Apple Silicon or Intel | `Install-macOS.command` | Homebrew, Python, and WireGuard tools |
| Ubuntu, Debian, Fedora with systemd | `bash install-linux.sh` | Distribution packages for Python and WireGuard |

Setup installs dependencies and generates a unique private key on the computer.
A personalized ZIP includes a single-use invitation. Generic ZIPs request an email token.
Email tokens expire after seven days. Legacy CLI invitations expire after 24 hours by default.
One invitation permits one device, regardless of the ZIP platform.
Developers do not edit configuration files. The VPN starts automatically after setup and after a reboot.

The setup wrappers are scripts, not signed `.exe` or notarized `.pkg` applications.
Windows can display a download security prompt. macOS can require approval in Privacy & Security.
The Windows WireGuard MSI has a verified WireGuard LLC signature.
The macOS installer pins an official Homebrew bootstrap revision that supports both processor types.
Package availability still depends on the macOS version. Apple Command Line Tools can require an additional installation prompt.
Homebrew currently classifies Intel Macs as Tier 3. Intel package installation needs a native compatibility check.
See the [Homebrew platform requirements](https://docs.brew.sh/Installation#macos-requirements).
No external VPN account or coordination service is used. Package installation downloads software from its upstream distributors.

## Update an existing Windows installation

Extract the current [Windows installer ZIP](https://admin.roommatefinder.eu/admin/downloads/RoommateVPN-Windows.zip).
Run its `Update-WindowsDns.ps1` script. Keep the extracted files together, including `ca.crt`.
The update preserves the device identity and configures staging DNS, local hostnames, and certificate trust.
The VPN bundle supplies the staging CA. Windows setup creates a separate CA for local HTTPS. [Local certificate issuers and Firefox troubleshooting](../../docs/local-development.md#local-https-certificates-on-windows)
It synchronizes the certificate into an existing local panel container and restarts a running panel.
An explicitly stopped panel stays stopped. Remote Docker contexts remain unchanged.
If Docker is absent or stopped, normal local stack startup loads the prepared certificate automatically.

New installations use these same setup helpers. The normal development stack builds and starts the local panel from the checkout.
The VPN installer does not require a checkout, Node, or Docker to prepare DNS and HTTPS trust.
No panel password is required in development or staging. The staging administration panel still requires VPN administration permission.
Adminer and mongo-express retain their separate VPN permissions. Native database clients still require database credentials.

## Connect to services

| Service | VPN address | TCP port |
| --- | --- | --- |
| [Staging app](../Staging/README.md) (pending activation) | `https://roommatefinder.staging/` | `443` (requires VPN permission `9185`) |
| PostgreSQL | `postgres.db.staging` | `5432` |
| MongoDB | `mongo.db.staging` | `27017` |
| Adminer | `https://adminer.db.staging/` | `443` (requires VPN permission `8080`) |
| mongo-express | `https://mongo-express.db.staging/` | `443` (requires VPN permission `8081`) |
| SSH, when explicitly granted | `10.77.0.1` | `22` |

Native database clients require database credentials. Adminer and mongo-express open directly with their assigned VPN service permissions.
Port access does not grant read-only database access. Database roles control read and write permissions.
Developer-to-developer forwarding and internet forwarding through the server are blocked.
DNS permits UDP and TCP port 53 for each active device. Ping remains blocked.
Use an approved service to check connectivity.

## Create a personalized installer

The normal workflow uses generic installers and the [developer access panel](http://10.77.0.1:9090/admin/vpn).
Add an email address and pre-generate one or more tokens. Each email can hold up to ten available tokens.
An installer request emails an existing available token without another approval.
If none remain, the panel shows a request for approval. Approval creates a token and queues its email.
Used, revoked, and expired tokens leave the available list. Audit records remain.
Disabling an email revokes its tokens and associated devices.

The panel opens directly for devices with VPN administration permission. No username or password is required.
The API checks this permission for each request. Provisioning does not create an administrator password.
Ordinary developer devices have database-panel access but cannot administer VPN enrollment.
With VPN DNS configured, the panel is at [admin.roommatefinder.staging](https://admin.roommatefinder.staging/).
The [admin guide](../../admin/README.md) covers enrollment, DNS, and deployment.
The [mail setup guide](MAIL-SETUP.md) describes DNS activation and delivery checks.

Personalized CLI packages remain available for administrator-controlled provisioning:

Connect to the server through the existing administrator SSH connection.
Run `rfvpn` as root, or use `sudo` from a suitable administrator account.

```sh
rfvpn bundle alice-laptop --platform Windows
rfvpn bundle bob-mac --platform macOS
rfvpn bundle carol-linux --platform Linux
```

Each command prints a private output directory under `/var/lib/roommate-vpn/bundles`.
The default `developer` profile permits both databases and both admin panels.
Download the selected ZIP through SFTP or SCP. Deliver it through a trusted private channel.
The ZIP contains an enrollment credential until its invitation is used or expires.
Do not publish personalized ZIPs or commit them to version control.

Omit `--platform` to build all three ZIPs for one invitation.
Use a separate command for each computer. Two computers must not share an invitation.
Use `--hours 48` to change the expiry. The maximum is 168 hours.

| Profile | Allowed TCP ports |
| --- | --- |
| `developer` (default) | `5432,27017,8080,8081` |
| `postgres` | `5432` |
| `mongo` | `27017` |
| `databases` | `5432,27017` |
| `panels` | `8080,8081` |
| `db-admin` | `5432,27017,8080,8081` |
| `server-admin` | `22,5432,27017,8080,8081` |

For an explicit port list, replace `--profile` with `--ports 5432,8080`.
Use an explicit profile such as `--profile postgres` when a device needs narrower access.
Granting a new port does not start a service or create a VPN proxy for that port.
New services also require a listener on the VPN address and a corresponding implementation change.

For a legacy token without an email association:

```sh
rfvpn invite alice-laptop
```

This command prints the token once. The server stores only its SHA-256 digest.
Personalized ZIPs retain the plaintext token until the administrator removes the ZIPs.

## Change or remove access

```sh
rfvpn list
rfvpn permissions 3 --profile databases
rfvpn permissions 3 --ports 5432,8080
rfvpn revoke 3
rfvpn cancel-invite alice-laptop
rfvpn audit
```

Use the device ID from `rfvpn list` in place of `3`.
Permission changes apply to the existing device without another installation.
Revocation removes the peer from WireGuard and removes its firewall permissions.
Cancelling an invitation prevents enrollment. It does not revoke an already enrolled device.
Revoked addresses are not reused. This subnet supports 253 device identities before an address-pool migration is needed.

## Server design

- UDP `51820` accepts WireGuard connections.
- TCP `8443` serves HTTPS enrollment through Nginx with request limits.
- An unprivileged Gunicorn process accepts the enrollment request.
- A root broker validates the invitation through a restricted Unix socket.
- Root-owned SQLite state records invitations, devices, permissions, and audit events.
- A dedicated nftables table permits only the device's approved TCP ports.
- Socket proxies expose the existing localhost databases and panels on the VPN address.

Docker ports retain their localhost bindings. Existing SSH tunnels remain available to administrators.
The VPN firewall rules do not replace the host firewall or change public SSH access.
Each server peer permits exactly one client source address through WireGuard `AllowedIPs`.
The firewall blocks all traffic forwarded into or out of `wg0`.

Installer bundles contain the enrollment CA certificate and the server's WireGuard public key.
The CA is scoped to enrollment requests. Setup does not add it to the computer's global trust store.
Windows uses best-effort revocation checks because this private CA has no online revocation endpoint.
Certificate-chain and hostname checks remain enabled. A wrong-hostname test confirms rejection.
The server certificate renews under the same CA through a daily systemd timer.
The CA expires after ten years. CA replacement requires rebuilt installers.

## Operations

```sh
systemctl status wg-quick@wg0 roommate-vpn-broker roommate-vpn-api
systemctl status roommate-vpn-certificate.timer
wg show wg0
nft list table inet roommate_vpn
journalctl -u roommate-vpn-broker -u roommate-vpn-api --since '15 minutes ago'
rfvpn sync
```

`wg show` hides private keys. Do not use `wg showconf` in shared logs.
The server source resides in `/opt/roommate-vpn`.
Configuration and certificates reside in `/etc/roommate-vpn` and `/etc/wireguard/wg0.conf`.
State resides in `/var/lib/roommate-vpn/state.sqlite3`.

Back up these configuration directories and the SQLite database through a protected administrator channel.
Use the SQLite backup API for a database backup during service operation.
Also back up `/var/lib/roommate-vpn/email-token-master.key` with the database.
This root-only key allows the mailer to reconstruct an unused token for redelivery.
The CA key, WireGuard key, token master key, DKIM key, database, and personalized bundles are sensitive.

For a server rollback, stop the enrollment services, proxies, and WireGuard:

```sh
systemctl stop roommate-vpn-mail.timer roommate-vpn-mail roommate-vpn-admin roommate-vpn-api roommate-vpn-broker
systemctl stop 'roommate-vpn-proxy-*.socket' 'roommate-vpn-proxy-*.service'
systemctl stop wg-quick@wg0
```

These commands leave the databases and existing public SSH access available.
Disable the corresponding units to prevent them from starting after a reboot.
Remove the VPN and administration Nginx configuration files and reload Nginx to stop their HTTP listeners.
Retain the database and private keys for recovery.

## Rebuild generic installers

The latest generic ZIPs reside in the ignored `.secrets/vpn/developer-installers` directory.
They contain server identity information but no invitation or client private key.

```sh
python infrastructure/VPN/build_installers.py --certificate .secrets/vpn/ca.crt --server-settings .secrets/vpn/settings.json --output .secrets/vpn/developer-installers
```

The output includes `SHA256SUMS.json`.
The builder bundles WireGuard for Windows `1.1.1` for x64 and ARM64.
The Windows installer checks both the MSI signature and the packaged checksum before installation.
Windows ZIPs also include `Windows-SplitDns.ps1` and `Update-WindowsDns.ps1`.
Previously downloaded ZIPs retain their original scripts. Use a rebuilt ZIP for split DNS.

To update only DNS on an installed Windows client, extract the rebuilt Windows ZIP and run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\RoommateVPN\Update-WindowsDns.ps1
```

The command requests administrator access and restarts the tunnel. It does not enroll another device or change physical adapter DNS.
An unreachable VPN server does not restore the global DNS directive. Private names still require a working VPN connection.

## Recovery and removal

If enrollment fails, retry the same installer before the invitation expires.
Setup retains the private key until it writes the complete tunnel configuration.
If an invitation expires after server enrollment but before local completion, contact the administrator for device recovery.

Windows configuration resides in `%ProgramData%\RoommateVPN` with access limited to administrators and SYSTEM.
Linux and macOS configuration resides in `/etc/wireguard/rfvpn.conf` with root-only permissions.
Do not copy a configuration to another computer.

Revoke the device on the server before local removal.
On Windows, remove the tunnel service from an administrator terminal:

```powershell
& "$env:ProgramFiles\WireGuard\wireguard.exe" /uninstalltunnelservice rfvpn
Get-DnsClientNrptRule | Where-Object DisplayName -eq 'Roommate Finder VPN domains' |
    Remove-DnsClientNrptRule -Force
Clear-DnsClientCache
```

On Linux, run `sudo systemctl disable --now wg-quick@rfvpn`.
On macOS, run `sudo launchctl bootout system/dev.roommate.vpn` and remove its LaunchDaemon plist.
Remove only the Roommate VPN configuration and private-key files after stopping the tunnel.

## Verification status

The live server test covers HTTPS enrollment, a WireGuard handshake, PostgreSQL protocol traffic, and Adminer HTTP traffic.
It also covers blocked ports, a spoofed source address, permission changes, and device revocation.
The service restart check confirms that the WireGuard key and UDP port persist.
Temporary test devices are revoked after the checks.
An external workstation also redeemed a personalized Linux bundle through the public HTTPS endpoint.
That check used the packaged enrollment helper and a local X25519 generator without installing a local tunnel.

Unit tests cover token expiry, concurrent redemption, retries, client response validation, and firewall generation.
Windows MSI signatures and PowerShell syntax are checked locally. Shell syntax is checked for both Unix installers.
Windows split-DNS tests cover fresh setup, repeat setup, legacy migration, existing rules, conflicts, and rollback.
The Windows bundle test checks that both entry points include the shared DNS helper.
These tests use isolated service and DNS commands. They do not change the workstation's network configuration.
All 27 unit tests pass on the Ubuntu server.
Live checks cover preapproved token requests, consumption, subsequent approval, and administrator access boundaries.
The active mailer passes a delivery check with both DKIM signatures checked against public DNS.
Mail DNS and reverse DNS pass. Gmail received the authorized setup test in Spam, and its reply reached `vpn@`.
VPN token delivery is enabled. No access tokens were sent during the setup checks.
The Windows client is installed on HYPATIA with automatic startup and VPN address `10.77.0.5`.
Authenticated PostgreSQL and MongoDB checks pass through this computer's VPN connection.
Both admin-panel logins pass, and mongo-express scripts and styles load.
A Windows tunnel-service restart restores access to all four services and preserves split routing.
Windows enrollment also rejects an incorrect certificate hostname.
Full operating-system reboot and macOS installation and sleep/wake checks remain pending.
Server packages and networking are verified on Ubuntu 24.04. Fedora installation remains pending.

The reusable client check requires Python, `pymongo`, and `psycopg[binary]`:

```sh
python infrastructure/VPN/tests/check_client_services.py --credentials-directory .secrets/development
```

The check uses read-only database operations and does not print passwords.

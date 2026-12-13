# Roommate Finder Mail panel

The mail panel is available at **https://mail.roommatefinder.eu**.
Roundcube 1.7.6 runs on the existing server with PHP 8.3, Nginx, and SQLite.
Roundcube is free, open-source software under GPLv3 or later, with exceptions for skins and plugins.
This deployment requires no software subscription, hosted mail service, external font service, or paid plugin.
The existing server and domain still have their normal hosting costs.

## Sign in

1. Open https://mail.roommatefinder.eu.
2. Enter your full mailbox address, such as `stephanie.noe@roommatefinder.eu`.
3. Enter the existing password for that mailbox.

The protected local file `.secrets/mail/credentials.json` contains the generated mailbox passwords.
The panel also accepts the part before `@` as the username for this domain.
Mail credentials remain separate from VPN enrollment and administration credentials.
The panel does not offer public account registration or forgotten-password recovery.

## Change your password

1. Sign in to webmail.
2. Open **Settings → Password**.
3. Enter your current password.
4. Enter your new password in both new-password fields.
5. Select **Save**.

The new password must contain at least 12 characters and no more than 128 UTF-8 bytes.
Spaces and passphrases are supported. Control characters and unchanged passwords are rejected.
The current webmail session continues with the new password.
Other mail apps need the new password for their next sign-in.
Existing IMAP connections can remain open until disconnection. This feature is not an all-device sign-out control.

Password changes affect only the signed-in mailbox. VPN access and administration credentials remain separate.
The service checks the current password against the latest mailbox hash.
The webmail process uses a restricted Unix socket and cannot write the account database directly.
The service stores only the new salted password hash. It removes the original password from the server credential export.
Previously downloaded exports can retain obsolete initial passwords. User-selected passwords are not exported or logged.

## Features and limits

- Inbox, folders, search, conversation threads, and a message preview.
- Compose, reply, reply all, forward, drafts, and sent copies.
- Attachments, contacts, signatures, and saved responses.
- Responsive layouts and dark mode.
- A 16 MiB limit for each uploaded attachment.
- A 25 MiB limit for each complete message, including MIME encoding.
- A 1 GiB mailbox quota for each account.

Messages remain in Dovecot mailboxes. SQLite stores contacts, preferences, and sessions.
Temporary uploads remain on this server until Roundcube removes them.
External images in received messages remain blocked until the user permits them.
Hosted spellchecking is disabled. Browser spellchecking can still depend on browser settings.
The Junk button moves messages to Junk. It does not train a server spam filter.
This panel does not change Gmail reputation or guarantee Inbox placement.

## Deployment

The server must already have the active mail configuration and trusted mail certificate.
The deployment expects Ubuntu 24.04 and PHP 8.3.

1. Copy the updated Mail configuration, templates, account provisioner, and `account_store.py` to `/opt/roommate-mail`.
2. Copy this directory to `/opt/roommate-webmail/source`.
3. Run the installer as root:

```sh
sh /opt/roommate-webmail/source/install.sh
```

The installer downloads the official complete release and checks its pinned SHA-256 digest.
It preserves mailbox passwords and the existing Roundcube encryption key.
It uses a dedicated `rfwebmail` account and a PHP pool with at most three workers.
Only Roundcube's public PHP entry points receive web requests.
The PHP account cannot modify application code or mail-server credentials.

The configurator checks PHP and Nginx configuration before it reloads services.
It restores the preceding configuration after a failed activation check.
The mail configurator preserves the optional webmail includes during later mail deployments.
Certificate renewal reloads Postfix, Dovecot, and Nginx.
HTTP requests redirect to HTTPS. Certificate challenges remain available over HTTP.

## Verification

Run the public access check from another computer:

```powershell
python infrastructure/Webmail/check_access.py --credentials .secrets/mail/credentials.json
```

This check sends no email. It checks HTTPS, cookies, private paths, both logins, and logout.
The optional `--negative` flag adds an invalid password and invalid CSRF token.
Repeated negative checks can trigger Fail2ban after five failures within ten minutes.

The browser acceptance check passed on 2026-11-14:

- Both existing accounts opened their own mailbox.
- An admin draft saved successfully and sent to the VPN mailbox.
- The Sent folder contained a copy of the message.
- Search found the delivered message.
- The downloaded attachment matched the uploaded content.
- A reply from VPN arrived in the admin mailbox.
- All interface assets came from the mail server.
- Desktop and narrow layouts displayed the mail interface.

The negative checks rejected invalid passwords and invalid CSRF tokens.
Fail2ban matched the failures and blocked the test IP. The test ban was then removed.
Normal login and logout passed for both accounts after removal.

## Operation and recovery

| Item | Location |
| --- | --- |
| Release code | `/opt/roommate-webmail/releases/roundcubemail-1.7.6` |
| Current release | `/opt/roommate-webmail/current` |
| Database and temporary files | `/var/lib/roommate-webmail` |
| Session encryption key | `/etc/roommate-webmail/secret.inc.php` |
| PHP and authentication logs | `/var/log/roommate-webmail` |
| Nginx logs | `/var/log/nginx/roommate-webmail-*.log` |
| Configuration and database snapshots | `/var/backups/roommate-webmail` |

The cleanup timer removes expired sessions and cache files every 30 minutes.
Log rotation retains eight weekly archives.
Fail2ban blocks web access for one hour after five login failures within ten minutes.
Roundcube also limits failed login attempts per minute.

Use these commands to inspect the deployment:

```sh
systemctl status php8.3-fpm nginx roommate-webmail-gc.timer
systemctl status roommate-mail-password
fail2ban-client status roundcube-auth
nginx -t
php-fpm8.3 -t
```

Before an upgrade, preserve the database, encryption key, configuration, and mailbox data in protected backups.
Use SQLite's backup API for a database snapshot while the service runs.
The configurator creates local database snapshots. These do not replace backups outside this server.
No automatic off-server backup schedule exists.

The password service uses Python 3.12 and the system SHA512-CRYPT implementation on Ubuntu 24.04.
Python 3.13 removes the `crypt` module. A Python upgrade requires a replacement hashing adapter before deployment.
The account provisioner, mail configurator, and password service share a lock to prevent lost updates.
Password changes atomically replace the password file and preserve its owner and permissions.

Seven password-service tests passed for account isolation, stale passwords, validation, locking, and failed-write recovery.
A temporary live mailbox passed current-password rejection, CSRF rejection, password change, and authentication with the new password.
The old password failed authentication. The temporary mailbox was removed after the check.

Roundcube security updates require maintenance. Review official releases before changing the pinned version and digest.
The upstream application remains separate from the local configuration and brand plugin.
Application rollback can require the matching database snapshot after a schema migration.
New mail messages remain in Dovecot and are independent of the Roundcube database.

## Sources

- [Roundcube license and project](https://roundcube.net/about/)
- [Official release downloads](https://roundcube.net/download/)
- [Roundcube configuration](https://github.com/roundcube/roundcubemail/wiki/Configuration)

# Roommate Finder mail

## Current state

Postfix, Dovecot, OpenDKIM, and Fail2ban run on `164.92.93.199`.
The `vpn@roommatefinder.eu`, `admin@roommatefinder.eu`, `stephanie.noe@roommatefinder.eu`, and `robert.rooney@roommatefinder.eu` mailboxes exist.
Additional personal mailboxes are `alejandra.ferrer@roommatefinder.eu`, `becca.mejia@roommatefinder.eu`, `cameron.hill@roommatefinder.eu`, and `sara.tfaili@roommatefinder.eu`.
The service accounts pass local login, delivery, and DKIM checks.
Stephanie's and Robert's accounts also pass webmail login, encrypted SMTP and IMAP access, and internal delivery with DKIM signing.

Public SMTP and IMAP listeners are active with a trusted Let's Encrypt certificate.
Both accounts pass public TLS and login checks. Unauthenticated external relay is rejected.
The `mail` A record resolves to `164.92.93.199`.
The domain MX now directs incoming mail to `mail.roommatefinder.eu`.
A, MX, SPF, both DKIM keys, and DMARC match on both Namecheap nameservers and Cloudflare's public resolver.
Public reverse DNS now returns `mail.roommatefinder.eu` and matches its A record.
Gmail accepted the authorized test from `admin@`. The recipient reported that it arrived in Spam.
The recipient's Gmail reply arrived in `vpn@`, with a passing Gmail DKIM signature.
VPN token delivery is enabled. No token messages were queued at activation.
The active VPN mailer also passed an internal delivery check with both signatures checked against public DNS.
The recipient supplied Gmail headers that report SPF, DKIM, and DMARC PASS, with delivery over TLS 1.3.
Gmail placed this authenticated test in Spam. Authentication does not guarantee Inbox placement.
For this known test message, use Gmail's Not spam action to correct its classification.

## Account configuration after activation

| Setting | Value |
| --- | --- |
| Server | `mail.roommatefinder.eu` |
| Username | Full email address |
| IMAP | Port `993`, SSL/TLS |
| SMTP | Port `587`, STARTTLS, password authentication |
| Alternate SMTP | Port `465`, SSL/TLS, password authentication |
| Mailbox quota | 1 GiB per account |
| Maximum message size | 25 MiB, including encoding and headers |

Each account has a separate generated password.
Users can replace their password through webmail **Settings → Password** with their current password.
The ignored local file `.secrets/mail/credentials.json` contains the credentials.
Its Windows permissions permit Robert, the task account, SYSTEM, and administrators.
The server copy is `/etc/roommate-mail/credentials.json`, with root-only file permissions.
Do not put either copy in version control.
These exports contain initial passwords. A self-service change removes that account from the server export without recording the new password.
Previously downloaded copies can contain obsolete passwords.

The email accounts do not grant VPN enrollment, operating-system login, or admin-panel access.
The existing VPN administration credentials remain separate.
The `postmaster@` and `abuse@` aliases deliver to `admin@`.
There is no catch-all mailbox.
The self-hosted [mail panel](https://mail.roommatefinder.eu) accepts the same mailbox credentials.
See [Webmail deployment and operation](../Webmail/README.md).

## DNS and public activation

The exact DNS values are in `.secrets/mail/dns-records.json`.
The server copy is `/etc/roommate-mail/dns-records.json`.
These files contain public keys, not private keys or passwords.

1. Sign in to the Namecheap account that owns `roommatefinder.eu`.
2. Record any existing forwarding addresses and their destinations.
3. Add the `mail` A record with value `164.92.93.199`.
4. Replace the existing SPF TXT value with the prepared value.
5. Add the prepared `mail1._domainkey` and `vpn1._domainkey` TXT records.
6. Add the prepared DMARC record only if no policy exists.
7. Keep the forwarding MX records until the public mail listeners pass their checks.

Do not add a second SPF record or weaken an existing DMARC policy.
Do not publish a mail AAAA record. This deployment uses IPv4.
Retain the SPF forwarding authorization until the forwarding service is fully retired.

The owner confirmed that Email Forwarding is the untouched Namecheap default, with no forwarding addresses to migrate.
Namecheap locks its default forwarding SPF record while this preset is selected.
After the public listener checks pass, select **Custom MX** in **Mail Settings**.
Add the MX record below and add the prepared TXT records under **Host Records**.
If the old SPF record remains, replace it instead of adding a second SPF record.
The copy-ready values are also in `.secrets/mail/namecheap-records.txt`.
See [Namecheap mail settings](https://www.namecheap.com/support/knowledgebase/article.aspx/322/2237/how-can-i-set-up-mx-records-required-for-mail-service/).

Set reverse DNS for `164.92.93.199` to `mail.roommatefinder.eu`.
DigitalOcean creates this PTR record from the Droplet name in its control panel.
Use `mail.roommatefinder.eu` as that name.
See [DigitalOcean PTR records](https://docs.digitalocean.com/products/networking/dns/how-to/manage-records/#ptr-rdns-records).
The current public PTR record matches the mail hostname. Some recursive resolvers can temporarily retain the old name.

After the A record resolves publicly, run the activation script on the server:

```sh
bash /opt/roommate-mail/activate.sh
```

The script requests a Let's Encrypt certificate through the existing Nginx HTTP listener.
It then opens SMTP, authenticated submission, and IMAP on the server's public IPv4 address.
It does not replace MX records or enable VPN token messages.
Certificate renewal uses `certbot.timer` and reloads Postfix, Dovecot, and Nginx after renewal.
A renewal dry run with the service reload hook passed.

Before the MX change, check these conditions from a separate computer:

- Ports `25`, `465`, `587`, and `993` are reachable.
- IMAP and submission present a trusted certificate for `mail.roommatefinder.eu`.
- An unauthenticated SMTP request to an external recipient is rejected before message submission.
- Both mailboxes accept their credentials over TLS.
- Existing forwarding addresses have an explicit migration or retirement decision.

Then replace the Namecheap forwarding MX records with:

| Type | Host | Priority | Value |
| --- | --- | --- | --- |
| MX | `@` | `10` | `mail.roommatefinder.eu` |

Do not retain the old forwarding MX records as fallback servers for these local mailboxes.
The configuration supports the eight mailboxes listed above and the `postmaster@` and `abuse@` aliases.
Additional forwarding addresses need explicit aliases before the MX change.

Check incoming and outgoing delivery with an authorized external test inbox.
Inspect the received message's SPF, DKIM, and DMARC results.
TCP connectivity alone does not prove inbox delivery.

After all DNS and delivery checks pass, enable the existing VPN token mailer:

```sh
python3 /opt/roommate-vpn/server/configure_mail.py --activate
```

This last command can submit approved messages already queued by the VPN application.

## Deployment and operation

The source files reside in `/opt/roommate-mail` on the server.
The deployment uses Ubuntu 24.04 and Dovecot 2.3 configuration syntax.
Do not apply these templates to Dovecot 2.4 without migration.

For a new deployment, copy this directory to `/opt/roommate-mail` and run:

```sh
bash /opt/roommate-mail/install.sh
```

The installer stages loopback listeners and preserves existing generated passwords and keys.
It refuses an unknown package startup policy rather than overwriting that policy.
The configurator refuses to change an active public deployment back to staging.
For an active deployment, use `python3 /opt/roommate-mail/configure.py --activate`.

To add a mailbox without changing existing passwords, run the account provisioner as root:

```sh
python3 /opt/roommate-mail/add_account.py new.name@roommatefinder.eu
```

The provisioner saves a generated password in the protected credential export and updates the authentication and transport maps.
It refuses existing accounts. Later configuration updates preserve all provisioned mailboxes.
The provisioner and configurator share `account_store.py` with the webmail password service to serialize account writes.

Run these checks on the server:

```sh
python3 /opt/roommate-mail/check_mail.py
python3 /opt/roommate-mail/check_network.py
systemctl status postfix dovecot opendkim fail2ban certbot.timer
postqueue -p
doveadm quota get -A
fail2ban-client status dovecot
fail2ban-client status postfix-sasl
```

The mailbox check sends messages only between the two local accounts.
It removes its own test messages after delivery and signature checks.
The network check reads external SMTP greetings without sending messages.

The public check runs from a separate computer with the local credential export:

```sh
python infrastructure/Mail/check_public.py --credentials .secrets/mail/credentials.json
```

It checks trusted TLS, SMTP authentication, both IMAP logins, accepted local recipients, and rejected external relay.
It does not send email messages.

Initial server checks passed for SMTP greetings on ports `25` and `587`.
This server's result differs from DigitalOcean's documented default SMTP restrictions.
See [DigitalOcean SMTP restrictions](https://docs.digitalocean.com/support/why-is-smtp-blocked/).
Future provider restrictions or IP reputation can still affect delivery.

## Storage, backup, and recovery

Mail resides under `/var/vmail/roommatefinder.eu/<account>/Maildir`.
Dovecot stores password hashes in `/etc/roommate-mail/users`.
The mail signing key is `/etc/dkimkeys/roommate-mail.key`.
The existing VPN application retains its separate `vpn1` signing key.

Back up mail data, account configuration, signing keys, and TLS certificates through a protected administrator channel.
An automated off-server backup schedule is not configured.
Fail2ban and connection limits provide basic abuse controls. Spam and antivirus scanning are not installed.

The original service configuration archive is recorded in `/etc/roommate-mail/backup-path`.
That root-only archive contains the predeployment Postfix, Dovecot, OpenDKIM, and VPN mail configuration.
Before rollback, preserve all mailbox data and current credentials.
Restore only the affected service configuration, then check it before a restart.
An MX rollback also requires the original forwarding configuration and DNS propagation time.

## References

- [Dovecot virtual users with Postfix](https://doc.dovecot.org/2.3/configuration_manual/howto/virtual_user_flat_files_postfix/)
- [Postfix SASL and sender ownership](https://www.postfix.org/SASL_README.html)
- [OpenDKIM configuration](https://manpages.debian.org/testing/opendkim/opendkim.conf.5.en.html)

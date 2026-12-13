# VPN token mail

The server hosts Postfix and signs token messages with DKIM.
The [domain mail service](../Mail/README.md) now provides `vpn@` and `admin@` mailboxes with public TLS access.
The initial sender is `vpn@roommatefinder.eu`. No external mail relay or SMTP password is required.
The token mailer submits to `127.0.0.1:25`. The domain mail service also exposes public SMTP and IMAP.

## Current state

The transport, queue, DKIM key, and sender configuration are installed.
The forward DNS records now pass checks, including both DKIM keys and the new MX.
Forward and reverse DNS pass their checks, and VPN token delivery is enabled.
No token messages were queued at activation.
Gmail accepted an authorized setup message from `admin@`, and its recipient confirmed receipt in Spam.
The supplied Gmail headers report SPF, DKIM, and DMARC PASS and TLS 1.3 transport.
The reply arrived in `vpn@`. The active VPN mailer passed internal delivery with both DKIM signatures checked against public DNS.
No access tokens were sent as part of these checks.

## DNS records

The prepared records are in `.secrets/vpn/mail-dns-records.json` locally and `/etc/roommate-vpn/mail-dns.json` on the server.
These files contain public DNS data, including the DKIM public key.
Namecheap Custom MX now directs incoming mail to `mail.roommatefinder.eu`.
The domain mail guide documents the MX record and the additional `mail1` DKIM record.

1. Add the `mail` A record with address `164.92.93.199`.
2. Replace the existing SPF TXT record with the prepared value. Do not add a second SPF record.
3. Add the prepared `vpn1._domainkey` TXT record.
4. Add the prepared `_dmarc` TXT record if no DMARC policy exists.
5. Set the server's reverse DNS to `mail.roommatefinder.eu` through the hosting provider.

The SPF value preserves Namecheap's existing forwarding authorization:

```text
v=spf1 ip4:164.92.93.199 include:spf.efwd.registrar-servers.com ~all
```

The initial DMARC policy is monitoring-only: `v=DMARC1; p=none`.
Do not replace an existing stronger policy during deployment.

## Activation

After public DNS has updated, run this command on the server:

```sh
python3 /opt/roommate-vpn/server/configure_mail.py --activate
```

Activation checks the mail address, SPF sender authorization, and DKIM public key.
Check reverse DNS separately before testing delivery.
Add a real developer email in the private panel and request its token.
Check receipt and the message's SPF, DKIM, and DMARC results in that inbox.
Check the local queue with `postqueue -p` if the message does not arrive.

The panel's **Submitted to mail server** status means Postfix accepted the message.
It does not prove that the recipient received it. Postfix handles remote retries and delivery errors.
Recipient filtering, server reputation, and provider network rules can still prevent delivery.

## Configuration and recovery

`/etc/roommate-vpn/mail.json` controls the sender, domain, selector, and delivery switch.
`/etc/roommate-vpn/mail-dkim.key` contains the private signing key.
`/var/lib/roommate-vpn/email-token-master.key` reconstructs tokens for authorized redelivery.
Back up both private keys and SQLite state through the protected administrator channel.
Keep private keys out of installer packages, logs, and version control.

When `/etc/roommate-mail/installed` exists, VPN mail configuration preserves the full mailbox service's Postfix settings.
The VPN configurator still maintains the token mail timer and its separate sender configuration.

Set `enabled` to `false` in the root-only mail configuration to pause new submissions.
This does not recall messages already accepted by Postfix.
The mail timer processes one eligible queued message at a time.
Revoked, consumed, expired, or disabled tokens are cancelled before submission.

## Future domains

The mailer reads its sender and domain from configuration; `.eu` is not embedded in installer logic.
Only one sender domain is active at a time.
Adding `.us` or `.uk` requires domain ownership, matching DNS records, and a planned sender configuration change.
Automatic domain selection and concurrent sender domains are not implemented.
Changing the mail sender does not require replacement WireGuard keys or installers.

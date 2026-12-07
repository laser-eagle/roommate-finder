#!/usr/bin/env bash
set -euo pipefail
host=mail.roommatefinder.eu
address=164.92.93.199
if [[ "$(dig +time=2 +tries=1 +short A "$host")" != "$address" ]]; then
    echo 'Publish the mail A record before certificate issuance.' >&2
    exit 1
fi
if [[ -n "$(dig +time=2 +tries=1 +short AAAA "$host")" ]]; then
    echo 'IPv6 mail is not configured. Resolve the mail AAAA record before activation.' >&2
    exit 1
fi
# The Nginx challenge location is installed during staging.
timeout 90 certbot certonly --webroot -w /var/www/roommate-mail \
    -d "$host" --non-interactive --agree-tos --email admin@roommatefinder.eu \
    --keep-until-expiring
python3 /opt/roommate-mail/configure.py --activate
python3 /opt/roommate-mail/check_mail.py
echo 'Check public SMTP and IMAP before replacing forwarding MX records.'
echo 'VPN token delivery remains disabled until its separate DNS activation check passes.'

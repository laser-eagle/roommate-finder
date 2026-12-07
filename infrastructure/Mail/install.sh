#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
# Keep package defaults from opening public listeners before configuration.
if [[ -e /usr/sbin/policy-rc.d ]]; then
    echo 'An existing package service policy requires administrator review.' >&2
    exit 1
fi
trap 'rm -f /usr/sbin/policy-rc.d' EXIT
printf '#!/bin/sh\nexit 101\n' > /usr/sbin/policy-rc.d
chmod 755 /usr/sbin/policy-rc.d
timeout 120 apt-get install -y --no-install-recommends \
    dovecot-imapd dovecot-lmtpd opendkim opendkim-tools certbot fail2ban
rm -f /usr/sbin/policy-rc.d
trap - EXIT
python3 /opt/roommate-mail/configure.py

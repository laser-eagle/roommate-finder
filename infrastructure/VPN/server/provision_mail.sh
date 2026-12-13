#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
printf '%s\n' 'postfix postfix/mailname string mail.roommatefinder.eu' \
    'postfix postfix/main_mailer_type select Internet Site' | debconf-set-selections
timeout 120 apt-get install -y --no-install-recommends postfix python3-dkim
python3 /opt/roommate-vpn/server/configure_mail.py --domain roommatefinder.eu

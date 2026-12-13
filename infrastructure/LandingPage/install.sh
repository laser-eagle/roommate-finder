#!/usr/bin/env bash
set -euo pipefail

test "$(id -u)" -eq 0
cd "$(dirname "$0")"

install -d -m 0755 /var/www/roommate-finder
install -m 0644 index.html /var/www/roommate-finder/index.html
install -m 0644 nginx.conf /etc/nginx/conf.d/roommate-landing.conf

# Disable only the standard Ubuntu welcome site.
if [ -L /etc/nginx/sites-enabled/default ] &&
   [ "$(readlink -f /etc/nginx/sites-enabled/default)" = /etc/nginx/sites-available/default ]; then
    unlink /etc/nginx/sites-enabled/default
fi

nginx -t
systemctl reload nginx

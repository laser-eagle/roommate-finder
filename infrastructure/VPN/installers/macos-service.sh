#!/bin/bash
set -euo pipefail
prefix="$1"
case "$prefix" in /opt/homebrew|/usr/local) ;; *) exit 1 ;; esac
export PATH="$prefix/bin:/usr/bin:/bin:/usr/sbin:/sbin"
quick="$prefix/bin/wg-quick"
cleanup() { "$quick" down /etc/wireguard/rfvpn.conf >/dev/null 2>&1 || true; }
trap 'exit 0' TERM INT
trap cleanup EXIT
# Clear only this tunnel after an interrupted prior run.
cleanup
"$quick" up /etc/wireguard/rfvpn.conf
while sleep 15; do
    test -r /var/run/wireguard/rfvpn.name
    interface="$(cat /var/run/wireguard/rfvpn.name)"
    "$prefix/bin/wg" show "$interface" >/dev/null
done

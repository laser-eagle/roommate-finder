#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
test "$(id -u)" -eq 0
cd "$(dirname "$0")"
timeout 90 apt-get update -qq
timeout 180 apt-get install -y --no-install-recommends wireguard-tools nftables nginx gunicorn openssl curl dnsmasq-base
python3 configure.py "$@"
python3 configure_dns.py

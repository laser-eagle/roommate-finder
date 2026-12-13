#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ $EUID -ne 0 ]]; then
    exec sudo /bin/bash "$PWD/install-linux.sh"
fi
if ! command -v systemctl >/dev/null; then
    echo "This installer requires a Linux distribution with systemd."
    exit 1
fi
if command -v apt-get >/dev/null; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get install -y wireguard-tools python3 ca-certificates resolvconf openssl
elif command -v dnf >/dev/null; then
    dnf install -y wireguard-tools python3 ca-certificates openresolv openssl
else
    echo "Supported package managers: apt (Ubuntu/Debian) and dnf (Fedora)."
    exit 1
fi
python3 ./enroll.py --wg "$(command -v wg)"
systemctl enable wg-quick@rfvpn
systemctl restart wg-quick@rfvpn
wg show rfvpn >/dev/null
bash ./setup-developer-https.sh
bash ./trust-admin-certificate.sh
echo "VPN installed. It starts automatically. Approved services use 10.77.0.1."
echo "A running interface does not by itself prove that the server is reachable."

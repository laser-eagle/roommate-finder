#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ $EUID -eq 0 ]]; then
    echo "Open this installer as your normal macOS user. It requests administrator access when needed."
    exit 1
fi
export HOMEBREW_NO_ANALYTICS=1
export HOMEBREW_NO_AUTO_UPDATE=1
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
if ! command -v brew >/dev/null; then
    echo "Installing Homebrew, which supplies the WireGuard tools."
    # The build pins the official bootstrap script by its SHA-256 digest.
    bootstrap_url="$(cat homebrew-bootstrap.url)"
    [[ "$bootstrap_url" =~ ^https://raw.githubusercontent.com/Homebrew/install/[0-9a-f]+/install.sh$ ]] || exit 1
    bootstrap_script="$(curl --fail --silent --show-error --proto '=https' --max-time 60 "$bootstrap_url")"
    expected="$(cat homebrew-bootstrap.sha256)"
    actual="$(printf '%s' "$bootstrap_script" | shasum -a 256 | cut -d ' ' -f 1)"
    [[ "$actual" == "$expected" ]] || { echo "Homebrew bootstrap changed. Request a rebuilt installer."; exit 1; }
    /bin/bash -c "$bootstrap_script"
fi
brew install wireguard-tools python openssl@3
prefix="$(brew --prefix)"
case "$prefix" in
    /opt/homebrew|/usr/local) ;;
    *) echo "This installer requires the standard Homebrew installation directory."; exit 1 ;;
esac
sudo "$prefix/bin/python3" ./enroll.py --directory /etc/wireguard --wg "$prefix/bin/wg"
sudo /usr/bin/install -d -m 755 /usr/local/libexec/roommate-vpn
sudo /usr/bin/install -m 755 ./macos-service.sh /usr/local/libexec/roommate-vpn/service.sh
temporary="$(mktemp)"
trap 'rm -f "$temporary"' EXIT
cat > "$temporary" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>dev.roommate.vpn</string>
<key>ProgramArguments</key><array>
<string>/bin/bash</string><string>/usr/local/libexec/roommate-vpn/service.sh</string>
<string>$prefix</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>ThrottleInterval</key><integer>15</integer>
<key>StandardOutPath</key><string>/var/log/roommate-vpn.log</string>
<key>StandardErrorPath</key><string>/var/log/roommate-vpn.log</string>
</dict></plist>
EOF
sudo /usr/bin/install -m 644 "$temporary" /Library/LaunchDaemons/dev.roommate.vpn.plist
sudo launchctl bootout system/dev.roommate.vpn 2>/dev/null || true
sudo launchctl bootstrap system /Library/LaunchDaemons/dev.roommate.vpn.plist
bash ./setup-developer-https.sh
bash ./trust-admin-certificate.sh
echo "VPN installed. It starts automatically. Approved services use 10.77.0.1."
echo "Use sudo wg show to inspect the handshake after connecting to an approved service."
read -r -p "Press Return to close. " _

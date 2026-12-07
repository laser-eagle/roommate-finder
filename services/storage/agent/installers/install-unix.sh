#!/bin/sh
# Run from an unpacked agent distribution as root.
set -eu
[ "$(id -u)" = 0 ] || { echo "Run as root" >&2; exit 1; }
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
[ "$root" = /opt/roommate-storage-agent ] || { echo 'Extract the agent into /opt/roommate-storage-agent as root' >&2; exit 1; }
node=$(command -v node)
envfile=${1:?Pass the absolute path to the agent environment file}
case "$envfile" in /*) ;; *) echo "An absolute environment path is required" >&2; exit 1;; esac
chmod 600 "$envfile"
chown root "$envfile"
cd "$root"
"$node" --env-file="$envfile" src/main.mjs enroll
case "$(uname -s)" in
  Linux)
    unit=/etc/systemd/system/roommate-storage-agent.service
    printf '%s\n' '[Unit]' 'Description=Roommate Storage Agent' 'After=network-online.target docker.service' '[Service]' \
      "WorkingDirectory=\"$root\"" "ExecStart=\"$node\" \"--env-file=$envfile\" \"$root/src/main.mjs\"" \
      'Restart=always' 'RestartSec=10' 'UMask=0077' '[Install]' 'WantedBy=multi-user.target' > "$unit"
    systemctl daemon-reload
    systemctl enable roommate-storage-agent
    systemctl restart roommate-storage-agent ;;
  Darwin)
    export RF_NODE="$node" RF_ROOT="$root" RF_ENV="$envfile"
    plist=/Library/LaunchDaemons/local.roommate.storage-agent.plist
    python3 - "$plist" <<'PY'
import os, plistlib, sys
r = os.environ['RF_ROOT']
with open(sys.argv[1], 'wb') as f:
    plistlib.dump(dict(Label='local.roommate.storage-agent', WorkingDirectory=r, RunAtLoad=True,
        KeepAlive=True, ThrottleInterval=10, EnvironmentVariables={'PATH':os.environ['PATH']},
        ProgramArguments=[os.environ['RF_NODE'],'--env-file='+os.environ['RF_ENV'],r+'/src/main.mjs']), f)
PY
    launchctl bootout system/local.roommate.storage-agent 2>/dev/null || true
    launchctl bootstrap system "$plist" ;;
  *) echo "Unsupported operating system" >&2; exit 1 ;;
esac

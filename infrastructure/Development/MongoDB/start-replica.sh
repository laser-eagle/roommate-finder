#!/bin/bash
set -eu
# configdb persists across restarts and is separate from the database data volume.
key=/data/configdb/roommate-replica.key
if [ ! -s "$key" ]; then
  umask 077
  openssl rand -base64 512 > "$key"
fi
chown mongodb:mongodb "$key"
chmod 400 "$key"
exec docker-entrypoint.sh mongod --replSet rs0 --keyFile "$key" --bind_ip_all

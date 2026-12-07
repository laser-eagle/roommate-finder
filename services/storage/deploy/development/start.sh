#!/bin/sh
set -eu
umask 077
if [ ! -s /identity/wg.key ]; then
  wg genkey > /identity/wg.tmp
  mv /identity/wg.tmp /identity/wg.key
fi
if [ ! -s /identity/tls.key ]; then
  openssl genrsa -out /identity/tls.tmp 3072
  mv /identity/tls.tmp /identity/tls.key
fi
if ! openssl x509 -in /trust/hub.pem -checkend 604800 -noout >/dev/null 2>&1; then
  openssl req -x509 -new -sha256 -key /identity/tls.key -days 730 -out /trust/hub.tmp \
    -subj /CN=storage-hub -addext subjectAltName=DNS:storage-hub -addext basicConstraints=critical,CA:TRUE
  chmod 644 /trust/hub.tmp
  mv /trust/hub.tmp /trust/hub.pem
fi
ip link show rf-storage >/dev/null 2>&1 || ip link add rf-storage type wireguard
ip address replace 10.78.0.1/24 dev rf-storage
wg set rf-storage listen-port 51821 private-key /identity/wg.key
ip link set rf-storage up
# Peers may exchange Garage RPC and contact the hub's heartbeat and RPC ports.
iptables -N RF_DEV_INPUT 2>/dev/null || true
iptables -F RF_DEV_INPUT
iptables -A RF_DEV_INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -A RF_DEV_INPUT -p tcp -m multiport --dports 3024,3901 -j ACCEPT
iptables -A RF_DEV_INPUT -j DROP
iptables -C INPUT -i rf-storage -j RF_DEV_INPUT 2>/dev/null || iptables -I INPUT -i rf-storage -j RF_DEV_INPUT
iptables -N RF_DEV_FORWARD 2>/dev/null || true
iptables -F RF_DEV_FORWARD
iptables -A RF_DEV_FORWARD -o rf-storage -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
iptables -A RF_DEV_FORWARD -o rf-storage -p tcp --dport 3901 -j ACCEPT
iptables -A RF_DEV_FORWARD -j DROP
iptables -C FORWARD -i rf-storage -j RF_DEV_FORWARD 2>/dev/null || iptables -I FORWARD -i rf-storage -j RF_DEV_FORWARD
exec node /hub/proxy.mjs

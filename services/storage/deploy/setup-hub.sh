#!/bin/sh
# Configure a new, dedicated storage WireGuard interface on a Linux hub.
set -eu
umask 077
conf=/etc/wireguard/rf-storage.conf
mkdir -p /etc/wireguard
if [ ! -e "$conf" ]; then
  private=$(wg genkey)
  cat > "$conf" <<EOF
[Interface]
PrivateKey = $private
Address = 10.78.0.1/24
ListenPort = 51821
PostUp = iptables -N RF-STORAGE && iptables -A RF-STORAGE -p tcp --dport 3901 -j ACCEPT && iptables -A RF-STORAGE -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT && iptables -A RF-STORAGE -j DROP && iptables -I FORWARD -i %i -o %i -j RF-STORAGE && iptables -I FORWARD -i %i ! -o %i -j DROP
PostUp = iptables -N RF-STORAGE-IN && iptables -A RF-STORAGE-IN -p tcp -m multiport --dports 3024,3901 -j ACCEPT && iptables -A RF-STORAGE-IN -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT && iptables -A RF-STORAGE-IN -j DROP && iptables -I INPUT -i %i -j RF-STORAGE-IN
PostDown = iptables -D INPUT -i %i -j RF-STORAGE-IN; iptables -F RF-STORAGE-IN; iptables -X RF-STORAGE-IN
PostDown = iptables -D FORWARD -i %i ! -o %i -j DROP; iptables -D FORWARD -i %i -o %i -j RF-STORAGE; iptables -F RF-STORAGE; iptables -X RF-STORAGE
EOF
fi
printf '%s\n' 'net.ipv4.ip_forward=1' > /etc/sysctl.d/71-roommate-storage.conf
sysctl -p /etc/sysctl.d/71-roommate-storage.conf
systemctl enable --now wg-quick@rf-storage
wg show rf-storage public-key

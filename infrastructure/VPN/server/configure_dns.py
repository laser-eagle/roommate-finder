"""Install a DNS resolver bound exclusively to the WireGuard server address."""
from pathlib import Path

from configure import ROOT, run, unit, write


def configure():
    # Ubuntu's existing systemd-resolved stub provides public DNS recursion.
    run("systemctl", "is-active", "systemd-resolved")
    write(ROOT / "dnsmasq.conf", """listen-address=10.77.0.1
bind-dynamic
no-hosts
no-resolv
server=127.0.0.53
local=/roommatefinder.staging/
local=/db.staging/
host-record=roommatefinder.staging,10.77.0.1
host-record=adminer.db.staging,10.77.0.1
host-record=mongo-express.db.staging,10.77.0.1
host-record=mongo.db.staging,10.77.0.1
host-record=postgres.db.staging,10.77.0.1
host-record=admin.roommatefinder.staging,10.77.0.1
host-record=postgres.roommatefinder.staging,10.77.0.1
host-record=mongo.roommatefinder.staging,10.77.0.1
local-ttl=60
cache-size=256
domain-needed
bogus-priv
user=nobody
group=nogroup
pid-file=
log-facility=-
""")
    run("dnsmasq", "--test", "--conf-file=" + str(ROOT / "dnsmasq.conf"))
    unit("roommate-vpn-dns.service", """[Unit]
Description=Roommate Finder VPN DNS
Requires=wg-quick@wg0.service systemd-resolved.service
After=wg-quick@wg0.service systemd-resolved.service
[Service]
ExecStart=/usr/sbin/dnsmasq --keep-in-foreground --conf-file=/etc/roommate-vpn/dnsmasq.conf
Restart=on-failure
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK
[Install]
WantedBy=multi-user.target
""")
    run("systemctl", "daemon-reload")
    run("systemctl", "enable", "roommate-vpn-dns")
    run("systemctl", "restart", "roommate-vpn-dns")


if __name__ == "__main__":
    configure()

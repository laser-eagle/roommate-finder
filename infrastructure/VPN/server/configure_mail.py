"""Configure send-only local Postfix and DKIM; activate only after public DNS is ready."""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import subprocess

from configure import ROOT, run, unit, write


def dns(name, kind):
    output = run("dig", "+time=2", "+tries=1", "+short", kind, name, capture=True)
    return output.replace('" "', "").replace('"', "").strip()


def configure(domain):
    if not re.fullmatch(r"[a-z0-9-]+(?:\.[a-z0-9-]+)+", domain):
        raise SystemExit("Invalid sender domain")
    os.umask(0o077)
    settings = json.loads((ROOT / "settings.json").read_text())
    address = settings["endpoint"].rsplit(":", 1)[0]
    if not (ROOT / "mail-dkim.key").exists():
        run("openssl", "genrsa", "-out", str(ROOT / "mail-dkim.key"), "2048", capture=True)
    public = subprocess.run(["openssl", "pkey", "-in", str(ROOT / "mail-dkim.key"),
                             "-pubout", "-outform", "DER"], capture_output=True, check=True, timeout=10).stdout
    dkim_record = "v=DKIM1; k=rsa; p=" + base64.b64encode(public).decode()
    cfg_path = ROOT / "mail.json"
    if cfg_path.exists():
        cfg = json.loads(cfg_path.read_text())
        if cfg["domain"] != domain:
            raise SystemExit("Sender domain migration requires updated DNS before switching")
    else:
        cfg = {"enabled": False, "domain": domain, "sender": "vpn@" + domain, "selector": "vpn1"}
        write(cfg_path, json.dumps(cfg, indent=2) + "\n", 0o600)
    current_spf = next((line for line in dns(domain, "TXT").splitlines() if line.startswith("v=spf1")), "v=spf1 ~all")
    parts = current_spf.split()
    if "ip4:" + address not in parts:
        parts.insert(1, "ip4:" + address)
    records = [
        {"type": "A", "name": "mail", "value": address},
        {"type": "TXT", "name": "@", "value": " ".join(parts), "action": "Replace the existing SPF record, preserving its other mechanisms"},
        {"type": "TXT", "name": cfg["selector"] + "._domainkey", "value": dkim_record},
    ]
    if not dns("_dmarc." + domain, "TXT"):
        records.append({"type": "TXT", "name": "_dmarc", "value": "v=DMARC1; p=none"})
    write(ROOT / "mail-dns.json", json.dumps({"domain": domain, "records": records,
          "preserve_mx": True, "reverse_dns": {"address": address, "hostname": "mail." + domain}}, indent=2) + "\n", 0o644)
    # Full mailbox hosting owns Postfix after installation. VPN reprovisioning
    # must not reset its listeners, destinations, or authentication restrictions.
    postfix_settings = (
        "myhostname = mail." + domain, "myorigin = " + domain,
        "inet_interfaces = loopback-only", "inet_protocols = ipv4",
        "mydestination = localhost", "mynetworks = 127.0.0.0/8",
        "relayhost =", "smtp_tls_security_level = may",
        "smtp_tls_CAfile = /etc/ssl/certs/ca-certificates.crt",
        "smtpd_relay_restrictions = permit_mynetworks,reject_unauth_destination",
        "smtp_generic_maps =", "smtpd_banner = $myhostname ESMTP",
    )
    if Path('/etc/roommate-mail/installed').exists():
        postfix_settings = ()
    for setting in postfix_settings:
        run("postconf", "-e", setting)
    run("systemctl", "enable", "--now", "postfix")
    run("systemctl", "restart", "postfix")
    unit("roommate-vpn-mail.service", """[Unit]
Description=Submit approved developer VPN tokens by email
After=postfix.service
[Service]
Type=oneshot
ExecStart=/usr/bin/python3 /opt/roommate-vpn/server/mailer.py
UMask=0077
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=/var/lib/roommate-vpn
""")
    unit("roommate-vpn-mail.timer", """[Unit]
Description=Process approved developer VPN email queue
[Timer]
OnBootSec=30s
OnUnitInactiveSec=15s
[Install]
WantedBy=timers.target
""")
    run("systemctl", "daemon-reload")
    run("systemctl", "enable", "--now", "roommate-vpn-mail.timer")
    print("Mail transport configured. Delivery remains disabled until DNS activation passes.")
    print("Required DNS records: /etc/roommate-vpn/mail-dns.json")


def activate():
    cfg = json.loads((ROOT / "mail.json").read_text())
    records = json.loads((ROOT / "mail-dns.json").read_text())
    domain = cfg["domain"]
    checks = {
        "mail A record": records["reverse_dns"]["address"] in dns("mail." + domain, "A").splitlines(),
        "SPF sender authorization": "ip4:" + records["reverse_dns"]["address"] in dns(domain, "TXT").split(),
        "DKIM signing key": next(r["value"] for r in records["records"] if r["name"] == cfg["selector"] + "._domainkey")
            == dns(cfg["selector"] + "._domainkey." + domain, "TXT"),
    }
    for name, ok in checks.items():
        print(name + ": " + ("ready" if ok else "missing or incorrect"))
    if not all(checks.values()):
        raise SystemExit("Publish the DNS records before activating email delivery")
    cfg["enabled"] = True
    write(ROOT / "mail.json", json.dumps(cfg, indent=2) + "\n", 0o600)
    run("systemctl", "start", "roommate-vpn-mail.service")
    print("Email delivery activated")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--domain", default="roommatefinder.eu")
    parser.add_argument("--activate", action="store_true")
    args = parser.parse_args()
    activate() if args.activate else configure(args.domain)

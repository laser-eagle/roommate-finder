"""Configuration templates for the Roommate Finder mail service."""

DOVECOT = """# Managed by infrastructure/Mail/configure.py
protocols = imap lmtp
listen = {listen}
ssl = required
ssl_min_protocol = TLSv1.2
ssl_cert = <{cert}
ssl_key = <{key}
disable_plaintext_auth = yes
auth_mechanisms = plain login
auth_username_format = %Lu
mail_home = /var/vmail/%d/%n
mail_location = maildir:~/Maildir
mail_uid = vmail
mail_gid = vmail
first_valid_uid = {uid}
passdb {{
  driver = passwd-file
  args = scheme=SHA512-CRYPT username_format=%u /etc/roommate-mail/users
}}
userdb {{
  driver = passwd-file
  args = username_format=%u /etc/roommate-mail/users
  default_fields = uid=vmail gid=vmail home=/var/vmail/%d/%n
}}
service imap-login {{
  inet_listener imap {{
    port = 0
  }}
  inet_listener imaps {{
    port = 993
    ssl = yes
  }}
}}
service lmtp {{
  unix_listener /var/spool/postfix/private/dovecot-lmtp {{
    mode = 0600
    user = postfix
    group = postfix
  }}
}}
service auth {{
  unix_listener /var/spool/postfix/private/auth {{
    mode = 0660
    user = postfix
    group = postfix
  }}
}}
mail_plugins = quota
protocol imap {{
  mail_plugins = $mail_plugins imap_quota
}}
protocol lmtp {{
  postmaster_address = admin@roommatefinder.eu
}}
plugin {{
  quota = maildir:User quota
  quota_rule = *:storage=1G
}}
namespace inbox {{
  inbox = yes
  separator = /
  mailbox Drafts {{
    special_use = \\Drafts
    auto = subscribe
  }}
  mailbox Sent {{
    special_use = \\Sent
    auto = subscribe
  }}
  mailbox Trash {{
    special_use = \\Trash
    auto = subscribe
  }}
  mailbox Junk {{
    special_use = \\Junk
    auto = subscribe
  }}
}}
"""

OPENDKIM = """Syslog yes
SyslogSuccess yes
UMask 007
UserID opendkim
Socket inet:8891@127.0.0.1
PidFile /run/opendkim/opendkim.pid
Mode sv
Canonicalization relaxed/relaxed
OversignHeaders From
KeyTable /etc/dkimkeys/roommate-keytable
SigningTable refile:/etc/dkimkeys/roommate-signingtable
InternalHosts /etc/dkimkeys/roommate-trustedhosts
"""

NGINX = """server {
    listen 80;
    server_name mail.roommatefinder.eu;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/roommate-mail;
        default_type text/plain;
    }
    location / {
        include /etc/nginx/snippets/roommate-webmail-http-*.inc;
        return 404;
    }
}
include /etc/nginx/snippets/roommate-webmail-https-*.inc;
"""

FAIL2BAN = """[dovecot]
enabled = true
backend = systemd
port = 993,587,465
banaction = nftables-multiport
maxretry = 5
findtime = 10m
bantime = 1h

[postfix-sasl]
enabled = true
backend = systemd
port = 587,465
banaction = nftables-multiport
maxretry = 5
findtime = 10m
bantime = 1h
"""

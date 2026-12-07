"""Send eligible tokens through the local mail server; retain only delivery metadata."""
from email.message import EmailMessage
from email.policy import SMTP
from email.utils import formatdate, make_msgid
import hashlib
import json
import os
import smtplib
import sys
import time

import email_tokens
import model


def message(email, token, expires, cfg):
    msg = EmailMessage(policy=SMTP)
    msg["From"] = cfg["sender"]
    msg["To"] = email
    msg["Subject"] = "Your Roommate Finder developer VPN token"
    msg["Date"] = formatdate(localtime=False)
    msg["Message-ID"] = make_msgid(domain=cfg["domain"])
    expiry = time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime(expires))
    msg.set_content(
        "Use this token in the Roommate Finder VPN installer:\n\n" + token + "\n\n"
        + "This token enrolls one computer and expires at " + expiry + ".\n"
        + "Your computer generates and keeps its own private key.\n"
        + "After enrollment, the token leaves your available-token list.\n"
        + "Your approved access includes PostgreSQL, MongoDB, Adminer, and mongo-express.\n\n"
        + "If you did not request this email, do not share or use the token.\n")
    return msg.as_bytes()


def deliver(raw, email, cfg):
    import dkim
    key = (model.CONFIG.parent / "mail-dkim.key").read_bytes()
    signature = dkim.sign(raw, cfg["selector"].encode(), cfg["domain"].encode(), key,
                          include_headers=[b"from", b"to", b"subject", b"date", b"message-id"])
    with smtplib.SMTP("127.0.0.1", 25, timeout=5) as smtp:
        smtp.sendmail(cfg["sender"], [email], signature + raw)


def send_batch(db, cfg, sender=deliver):
    if not cfg.get("enabled"):
        return 0
    now = int(time.time())
    jobs = db.execute("SELECT * FROM token_mail WHERE status='queued' AND next_attempt<=? ORDER BY id LIMIT 1", (now,)).fetchall()
    sent = 0
    for job in jobs:
        tokens = email_tokens.available(db, job["email"]) if email_tokens.enabled(db, job["email"]) else []
        token = next((t for t in tokens if t["id"] == job["token_id"]), None)
        if not token:
            with db:
                db.execute("UPDATE token_mail SET status='cancelled' WHERE id=?", (job["id"],))
            continue
        value = email_tokens.token_value(token["id"])
        if hashlib.sha256(value.encode()).hexdigest() != token["digest"]:
            raise RuntimeError("Token derivation key does not match stored invitations")
        try:
            sender(message(job["email"], value, token["expires"], cfg), job["email"], cfg)
        except Exception as error:
            attempts = job["attempts"] + 1
            with db:
                db.execute("UPDATE token_mail SET attempts=?,next_attempt=?,last_error=?,status=? WHERE id=?",
                           (attempts, now + min(3600, 60 * 2 ** min(attempts, 6)),
                            type(error).__name__, "failed" if attempts >= 8 else "queued", job["id"]))
        else:
            with db:
                db.execute("UPDATE token_mail SET status='submitted',attempts=attempts+1,last_error=NULL WHERE id=?", (job["id"],))
                model.audit(db, "token-email-submitted", job["email"])
            sent += 1
    return sent


def main():
    from network import locked
    os.umask(0o077)
    cfg = json.loads((model.CONFIG.parent / "mail.json").read_text())
    # Serialize with redemption: never enqueue mail after a token is consumed.
    # Local SMTP submission has a bounded timeout and does not wait for remote delivery.
    with locked():
        db = model.connect()
        try:
            email_tokens.initialize(db)
            count = send_batch(db, cfg)
        finally:
            db.close()
    print(f"Submitted {count} token email(s) to the local mail server")


if __name__ == "__main__":
    main()

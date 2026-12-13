"""Operations exposed only through the administrator Unix socket."""
import json
from pathlib import Path

import email_tokens
import fail2ban_activity
import model
import web_access
from network import apply
import security_evidence


def dispatch(db, request):
    if not isinstance(request, dict):
        raise model.Denied("Invalid request")
    op = request.get("op")
    if op == "storage-device" and set(request) == {"op", "address"}:
        return {"device": web_access.storage_device(db, request["address"])}
    if op == "web-access" and set(request) == {"op", "address", "port"}:
        return {"allowed": web_access.permitted(db, request["address"], request["port"])}
    if op == "fail2ban-activity" and set(request) == {"op"}:
        try:
            return fail2ban_activity.snapshot()
        except OSError:
            return {"events": [], "unavailable": True}
    if op == "fail2ban-source" and set(request) == {"op", "source", "at"}:
        return security_evidence.review(request["source"], request["at"])
    if op == "security-web-requests" and set(request) == {"op"}:
        return security_evidence.web_activity()
    if op == "security-request-uri" and set(request) == {"op", "id"}:
        return security_evidence.request_uri(request["id"])
    if op == "snapshot" and set(request) == {"op"}:
        result = email_tokens.snapshot(db)
        path = model.CONFIG.parent / "mail.json"
        cfg = json.loads(path.read_text()) if path.exists() else {}
        result["delivery"] = {"enabled": bool(cfg.get("enabled")), "sender": cfg.get("sender", "Not configured")}
        return result
    elif op in ("allow-email", "disable-email", "generate-token", "send-token") and set(request) == {"op", "email"}:
        email = email_tokens.email_address(request["email"])
        if op == "allow-email":
            email_tokens.add_email(db, email)
        elif op == "disable-email":
            email_tokens.disable_email(db, email)
            apply(db, model.settings())
        elif op == "generate-token":
            email_tokens.generate(db, email)
        else:
            email_tokens.request_token(db, email)
    elif op in ("approve-request", "deny-request", "revoke-device") and set(request) == {"op", "id"} and type(request["id"]) is int:
        if op == "revoke-device":
            model.revoke(db, request["id"])
            apply(db, model.settings())
        else:
            email_tokens.resolve_request(db, request["id"], op == "approve-request")
    elif op == "revoke-token" and set(request) == {"op", "id"} and isinstance(request["id"], str):
        with db:
            result = db.execute("UPDATE invites SET revoked=1 WHERE device_id IS NULL AND digest IN (SELECT digest FROM email_tokens WHERE id=?)",
                                (request["id"],))
            if not result.rowcount:
                raise model.Denied("Available token not found")
            model.audit(db, "email-token-revoked", request["id"])
    else:
        raise model.Denied("Invalid administration operation")
    return {"message": "Saved"}

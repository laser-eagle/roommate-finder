"""Local root broker. Its sole public operation redeems an enrollment token."""
import json
import os
from pathlib import Path
import socketserver
import sys
import threading

from model import Denied, connect, enroll, settings
from network import apply, locked
import email_tokens


class Handler(socketserver.StreamRequestHandler):
    def handle(self):
        self.request.settimeout(20)
        try:
            raw = self.rfile.readline(4097)
            if len(raw) > 4096 or not raw.endswith(b"\n"):
                raise Denied("Invalid request")
            request = json.loads(raw)
            with locked():
                db = connect()
                try:
                    email_tokens.initialize(db)
                    if getattr(self.server, "administrator", False):
                        from admin_actions import dispatch
                        result = dispatch(db, request)
                    elif isinstance(request, dict) and set(request) == {"op", "email"} and request["op"] == "request-token":
                        result = email_tokens.request_token(db, request["email"])
                    else:
                        result = enroll(db, request, settings())
                        apply(db, settings())
                finally:
                    db.close()
            response = {"status": 200, "body": result}
        except (Denied, ValueError, TypeError):
            response = {"status": 403, "body": {"error": "Request not permitted. Check the email, token, or selected action."}}
        except Exception as error:
            # Never log input, tokens, or exception arguments containing command data.
            print("Enrollment failed: " + type(error).__name__, file=sys.stderr, flush=True)
            response = {"status": 503, "body": {"error": "Enrollment unavailable; retry with the same key"}}
        self.wfile.write(json.dumps(response).encode() + b"\n")


def main():
    os.umask(0o077)
    with locked():
        db = connect()
        try:
            email_tokens.initialize(db)
            apply(db, settings())
        finally:
            db.close()
    import grp
    servers = []
    for name, group, administrator in (("enroll", "rfvpn", False), ("admin", "rfvpn-admin", True)):
        path = Path(f"/run/roommate-vpn/{name}.sock")
        path.unlink(missing_ok=True)
        server = socketserver.ThreadingUnixStreamServer(str(path), Handler)
        server.daemon_threads = True
        server.administrator = administrator
        os.chown(path, 0, grp.getgrnam(group).gr_gid)
        path.chmod(0o660)
        servers.append(server)
    threading.Thread(target=servers[1].serve_forever, daemon=True).start()
    servers[0].serve_forever()


if __name__ == "__main__":
    main()

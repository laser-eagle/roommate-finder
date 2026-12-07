"""Loopback HTTP adapter behind the staging nginx TLS and VPN access checks."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from . import AutomaticAccess, AdminerAccess, forward


def make_handler(login, upstream_port=8081):
    class Handler(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(10)

        def do_GET(self):
            if self.client_address[0] != "127.0.0.1" or self.headers.get("X-Forwarded-Proto") != "https":
                self.send_error(403)
                return
            forward(self, "127.0.0.1", upstream_port, login.hostname, login)

        do_HEAD = do_POST = do_PUT = do_PATCH = do_DELETE = do_OPTIONS = do_GET

        def log_message(self, *args):
            pass

    return Handler


def main():
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--hostname", required=True)
    parser.add_argument("--tool", choices=("mongo", "adminer"), default="mongo")
    parser.add_argument("--label", default="Testing/Staging")
    parser.add_argument("--port", type=int, default=9089)
    parser.add_argument("--upstream-port", type=int, default=8081)
    args = parser.parse_args()
    adapter = AdminerAccess if args.tool == "adminer" else AutomaticAccess
    login = adapter(args.hostname, args.label)
    with ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(login, args.upstream_port)) as server:
        server.serve_forever()

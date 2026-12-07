"""Load the computer's certificate without persisting an unencrypted PEM key."""
from http.server import BaseHTTPRequestHandler
import os
from pathlib import Path
import ssl
import subprocess
import tempfile


def context(directory):
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    # Windows PKCS#12 exports use legacy PBE; OpenSSL handles both export formats.
    with tempfile.TemporaryDirectory() as temporary:
        pem = Path(temporary) / "server.pem"
        subprocess.run(["openssl", "pkcs12", "-legacy", "-in", str(Path(directory) / "server.pfx"),
                        "-passin", "pass:", "-nodes", "-out", str(pem)],
                       check=True, timeout=10, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        os.chmod(pem, 0o600)
        ctx.load_cert_chain(pem)
    return ctx


class Redirect(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(5)

    def do_GET(self):
        host = self.headers.get("Host", "")
        hosts = {"roommatefinder.local", "admin.roommatefinder.local", "docs.roommatefinder.local", "adminer.db.local",
                 "mongo-express.db.local", "neo4j-browser.db.local"}
        if host not in hosts | {name + ":80" for name in hosts}:
            self.send_error(403)
            return
        self.send_response(308)
        # A fixed authority prevents open redirects, including paths starting with //.
        path = self.path if self.path.startswith("/") and not any(char in self.path for char in "\r\n") else "/"
        self.send_header("Location", "https://" + host.removesuffix(":80") + path)
        self.send_header("Content-Length", "0")
        self.end_headers()

    do_HEAD = do_GET

    def log_message(self, format, *args):
        pass

"""Local HTTPS routes using the shared fixed-upstream proxy."""
import os
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "packages/mongo-express-gateway"))
from roommate_mongo_gateway import AutomaticAccess, AdminerAccess, forward as proxy
from neo4j_proxy import forward as neo4j_proxy

LOGIN = AutomaticAccess("mongo-express.db.local", "Developer")
ADMINER = AdminerAccess("adminer.db.local", "Developer")
UPSTREAMS = {
    "adminer.db.local": ("DEVELOPER_ADMINER_PORT", "8080"),
    "mongo-express.db.local": ("DEVELOPER_MONGO_EXPRESS_PORT", "8081"),
}


def forward(handler, upstream_host):
    if neo4j_proxy(handler, upstream_host):
        return True
    hostname = handler.headers.get("Host", "").removesuffix(":443")
    if hostname == "roommatefinder.local":
        if not os.environ.get("DEVELOPER_PANEL_TLS_DIR"):
            handler.send_error(403)
            return True
        return proxy(handler, upstream_host, 4174, hostname)
    if hostname == "docs.roommatefinder.local":
        if not os.environ.get("DEVELOPER_PANEL_TLS_DIR") or handler.command not in ("GET", "HEAD"):
            handler.send_error(403)
            return True
        return proxy(handler, os.environ.get("DOCS_PORTAL_HOST", "docs-portal"),
                     int(os.environ.get("DOCS_PORTAL_PORT", "8080")), hostname)
    if hostname not in UPSTREAMS:
        return False
    if not os.environ.get("DEVELOPER_PANEL_TLS_DIR"):
        handler.send_error(403, "Database tools require HTTPS")
        return True
    variable, default = UPSTREAMS[hostname]
    return proxy(handler, upstream_host, int(os.environ.get(variable, default)), hostname,
                 LOGIN if hostname == LOGIN.hostname else ADMINER)

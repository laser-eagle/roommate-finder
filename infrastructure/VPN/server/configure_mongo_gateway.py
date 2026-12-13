"""Install the shared Mongo Express form-login gateway on server loopback."""
from pathlib import Path
import json
import os
import shlex
from configure import run, unit

PACKAGE = Path("/opt/roommate-finder/packages/mongo-express-gateway")


def configure(tool="mongo"):
    if tool not in ("mongo", "adminer"):
        raise ValueError("Unknown database tool")
    adminer = tool == "adminer"
    service = "roommate-adminer-gateway" if adminer else "roommate-mongo-gateway"
    hostname = "adminer.db.staging" if adminer else "mongo-express.db.staging"
    port, upstream = (9092, 8080) if adminer else (9089, 8081)
    environment_prefix = "ADMINER_GATEWAY_" if adminer else "MONGO_GATEWAY_"
    os.umask(0o077)
    source = Path("/opt/roommate-finder/infrastructure/Development") / ("PostGreSQL" if adminer else "MongoDB") / ".env"
    values = {}
    for line in source.read_text().splitlines():
        if "=" not in line or line.lstrip().startswith("#"):
            continue
        name, value = line.split("=", 1)
        value = value.strip()
        if value.startswith((chr(34), chr(39))):
            value = shlex.split(value)[0]
        values[name.strip()] = value
    username = values.get("POSTGRES_USER", "roommate") if adminer else values.get("MONGODB_ADMIN_USERNAME", "admin")
    password = values.get("POSTGRES_PASSWORD" if adminer else "MONGODB_ADMIN_PASSWORD", "")
    if not username or not password or ":" in username:
        raise RuntimeError("Database tool backend credentials are required")
    directory = Path("/etc") / service
    directory.mkdir(mode=0o700, exist_ok=True)
    directory.chmod(0o700)
    credentials = directory / "upstream.env"
    configured = {"USERNAME": username, "PASSWORD": password}
    if adminer:
        configured["DATABASE"] = values.get("POSTGRES_DB", "roommate_finder")
    credentials.write_text("".join(environment_prefix + key + "=" + json.dumps(value) + "\n"
                                   for key, value in configured.items()))
    credentials.chmod(0o600)
    module = PACKAGE / "roommate_mongo_gateway"
    if not (module / "server.py").is_file():
        raise RuntimeError("Copy the shared mongo-express-gateway package before configuring the panel")
    for directory in (PACKAGE.parent, PACKAGE, module, module / "assets"):
        directory.chmod(0o755)
    for path in module.rglob("*"):
        if path.is_file() and path.suffix in (".py", ".html", ".css"):
            path.chmod(0o644)
    unit(service + ".service", f"""[Unit]
Description=Roommate Finder {tool} gateway
After=network.target
[Service]
DynamicUser=yes
EnvironmentFile=/etc/{service}/upstream.env
WorkingDirectory=/opt/roommate-finder/packages/mongo-express-gateway
ExecStart=/usr/bin/python3 -B -m roommate_mongo_gateway --hostname {hostname} --tool {tool} --port {port} --upstream-port {upstream}
Restart=on-failure
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_UNIX
IPAddressDeny=any
IPAddressAllow=localhost
CapabilityBoundingSet=
UMask=0077
[Install]
WantedBy=multi-user.target
""")
    run("systemctl", "daemon-reload")
    run("systemctl", "enable", "--now", service)
    run("systemctl", "restart", service)


if __name__ == "__main__":
    configure()

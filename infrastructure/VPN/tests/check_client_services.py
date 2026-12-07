"""Opt-in, read-only checks from an enrolled computer. Never print passwords."""
import argparse
import base64
import http.cookiejar
from html.parser import HTMLParser
from pathlib import Path
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request


def environment(path):
    return dict(line.split("=", 1) for line in path.read_text().splitlines()
                if "=" in line and not line.startswith("#"))


def databases(host, pg, mongo):
    import psycopg
    from pymongo import MongoClient
    with psycopg.connect(host=host, port=5432, user=pg["POSTGRES_USER"],
                        password=pg["POSTGRES_PASSWORD"], dbname=pg["POSTGRES_DB"],
                        connect_timeout=8, options="-c default_transaction_read_only=on") as connection:
        row = connection.execute("SELECT current_database(), current_user, 1").fetchone()
        assert row == (pg["POSTGRES_DB"], pg["POSTGRES_USER"], 1)
    print("PASS PostgreSQL: authenticated read-only query", flush=True)
    with MongoClient(host, 27017, username=mongo["MONGODB_USERNAME"],
                     password=mongo["MONGODB_PASSWORD"], authSource="admin",
                     serverSelectionTimeoutMS=8000, connectTimeoutMS=8000,
                     socketTimeoutMS=8000, directConnection=True) as connection:
        assert connection.admin.command("ping")["ok"] == 1
        authenticated = connection.admin.command("connectionStatus")["authInfo"]["authenticatedUsers"]
        assert any(user["user"] == mongo["MONGODB_USERNAME"] for user in authenticated)
    print("PASS MongoDB: authenticated connection and ping", flush=True)


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        value = attrs.get("src") if tag == "script" else attrs.get("href") if tag == "link" and attrs.get("rel") == "stylesheet" else None
        if value and not value.startswith(("http:", "https:", "//")):
            self.paths.append(value)


def panels(host, pg, mongo):
    direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    url = f"http://{host}:8081/"
    try:
        direct.open(url, timeout=8)
        raise AssertionError("Mongo panel allowed unauthenticated access")
    except urllib.error.HTTPError as error:
        assert error.code == 401
    auth = base64.b64encode((mongo["MONGODB_ADMIN_USERNAME"] + ":" + mongo["MONGODB_ADMIN_PASSWORD"]).encode()).decode()
    headers = {"Authorization": "Basic " + auth}
    with direct.open(urllib.request.Request(url, headers=headers), timeout=8) as response:
        body = response.read().decode()
        assert response.status == 200 and "admin" in body
    assets = Assets()
    assets.feed(body)
    assert assets.paths
    for asset in assets.paths:
        with direct.open(urllib.request.Request(urllib.parse.urljoin(url, asset), headers=headers), timeout=8) as response:
            assert response.status == 200
    print("PASS mongo-express: authenticated page, JavaScript, and styles", flush=True)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}),
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    url = f"http://{host}:8080/"
    with opener.open(url, timeout=8) as response:
        page = response.read().decode()
        assert response.status == 200 and "Adminer" in page
    form = {"auth[driver]": "pgsql", "auth[server]": "postgresql",
            "auth[username]": pg["POSTGRES_USER"], "auth[password]": pg["POSTGRES_PASSWORD"],
            "auth[db]": pg["POSTGRES_DB"]}

    class LoginFields(HTMLParser):
        def handle_starttag(self, tag, attrs):
            attrs = dict(attrs)
            if tag == "input" and attrs.get("type") == "hidden" and attrs.get("name"):
                form[attrs["name"]] = attrs.get("value", "")

    LoginFields().feed(page)
    with opener.open(url, urllib.parse.urlencode(form).encode(), timeout=12) as response:
        page = response.read().decode()
        assert response.status == 200 and 'name="auth[password]"' not in page
        assert pg["POSTGRES_DB"] in page and ("SQL command" in page or "Logout" in page)
    print("PASS Adminer: authenticated PostgreSQL database page", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--credentials-directory", required=True, type=Path)
    parser.add_argument("--dependencies", type=Path)
    parser.add_argument("--host", default="10.77.0.1")
    args = parser.parse_args()
    if args.dependencies:
        sys.path.insert(0, str(args.dependencies.resolve()))
    for port in (5432, 27017, 8080, 8081):
        with socket.create_connection((args.host, port), timeout=5):
            pass
    print("PASS all four service ports reachable through the VPN", flush=True)
    pg = environment(args.credentials_directory / "PostGreSQL.env")
    mongo = environment(args.credentials_directory / "MongoDB.env")
    databases(args.host, pg, mongo)
    panels(args.host, pg, mongo)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        sys.exit("Service check failed: " + type(error).__name__ + ". Credentials were not printed.")

#!/bin/sh
set -eu
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y --no-install-recommends php8.3-fpm php8.3-cli php8.3-mbstring \
  php8.3-intl php8.3-xml php8.3-sqlite3 php8.3-curl php8.3-zip php8.3-gd
python3 /opt/roommate-webmail/source/configure.py

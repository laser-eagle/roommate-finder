#!/usr/bin/env bash
# Shared by Unix VPN installers and the local panel launcher.
set -euo pipefail
if [[ $EUID -eq 0 && -n "${SUDO_USER:-}" && "$SUDO_USER" != root ]]; then
    exec sudo -H -u "$SUDO_USER" /bin/bash "$0"
fi
hostname=admin.roommatefinder.local
directory="$HOME/.local/share/RoommateFinder/developer-tls"
openssl=openssl
if [[ -x /opt/homebrew/opt/openssl@3/bin/openssl ]]; then openssl=/opt/homebrew/opt/openssl@3/bin/openssl
elif [[ -x /usr/local/opt/openssl@3/bin/openssl ]]; then openssl=/usr/local/opt/openssl@3/bin/openssl; fi
command -v "$openssl" >/dev/null || { echo 'Install OpenSSL or run the VPN installer first.'; exit 1; }
missing_names=()
for local_name in "$hostname" roommatefinder.local docs.roommatefinder.local adminer.db.local postgres.db.local mongo-express.db.local mongo.db.local neo4j.db.local neo4j-browser.db.local; do
    addresses="$(awk -v name="$local_name" '{sub(/#.*/, ""); for(i=2;i<=NF;i++) if(tolower($i)==name) print $1}' /etc/hosts)"
    if [[ -n "$addresses" ]]; then
        while IFS= read -r address; do
            [[ "$address" == 127.0.0.1 ]] || { echo "Conflicting hosts-file entry for $local_name."; exit 1; }
        done <<< "$addresses"
    else
        missing_names+=("$local_name")
    fi
done
if [[ ${#missing_names[@]} -gt 0 ]]; then
    sudo cp -p /etc/hosts "/etc/hosts.roommate-finder-$(date +%s).bak"
    printf '\n127.0.0.1 %s # Roommate Finder local services\n' "${missing_names[@]}" | sudo tee -a /etc/hosts >/dev/null
fi
umask 077
mkdir -p "$directory"
chmod 711 "$directory"
temporary="$(mktemp -d "$directory/.setup.XXXXXX")"
trap 'rm -f "$temporary/key.pem" "$temporary/certificate.pem" "$temporary/server.pfx" "$temporary/openssl.cnf"; rmdir "$temporary"' EXIT
if [[ ! -f "$directory/server.pfx" || ! -f "$directory/certificate.pem" ]] ||
    ! "$openssl" x509 -in "$directory/certificate.pem" -checkend 2592000 -noout >/dev/null ||
    ! "$openssl" x509 -in "$directory/certificate.pem" -noout -ext subjectAltName | grep -Eq 'DNS:roommatefinder\.local(,|$)' ||
    ! "$openssl" x509 -in "$directory/certificate.pem" -noout -ext subjectAltName | grep -Eq 'DNS:docs\.roommatefinder\.local(,|$)' ||
    ! "$openssl" x509 -in "$directory/certificate.pem" -checkhost adminer.db.local -noout >/dev/null ||
    ! "$openssl" x509 -in "$directory/certificate.pem" -checkhost mongo-express.db.local -noout >/dev/null ||
    ! "$openssl" x509 -in "$directory/certificate.pem" -checkhost neo4j-browser.db.local -noout >/dev/null; then
    cat > "$temporary/openssl.cnf" <<'EOF'
[req]
distinguished_name=subject
x509_extensions=server
prompt=no
[subject]
CN=admin.roommatefinder.local
[server]
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:admin.roommatefinder.local,DNS:roommatefinder.local,DNS:docs.roommatefinder.local,DNS:adminer.db.local,DNS:mongo-express.db.local,DNS:neo4j-browser.db.local,IP:127.0.0.1
EOF
    "$openssl" req -x509 -newkey rsa:2048 -nodes -sha256 -days 365 -config "$temporary/openssl.cnf" \
        -keyout "$temporary/key.pem" -out "$temporary/certificate.pem" 2>/dev/null
    "$openssl" pkcs12 -export -out "$temporary/server.pfx" -inkey "$temporary/key.pem" \
        -in "$temporary/certificate.pem" -passout pass:
    mv "$temporary/server.pfx" "$directory/server.pfx"
    mv "$temporary/certificate.pem" "$directory/certificate.pem"
fi
certificate="$directory/certificate.pem"
chmod 644 "$certificate"
if [[ "$(uname -s)" == Darwin ]]; then
    # A user trust setting is idempotent and does not expose the private key.
    security add-trusted-cert -r trustRoot -p ssl -k "$HOME/Library/Keychains/login.keychain-db" "$certificate"
elif command -v update-ca-certificates >/dev/null; then
    target="/usr/local/share/ca-certificates/roommate-finder-developer-$(id -u).crt"
    if ! cmp -s "$certificate" "$target"; then
        sudo install -m 644 "$certificate" "$target"
        sudo update-ca-certificates >/dev/null
    fi
elif command -v update-ca-trust >/dev/null; then
    target="/etc/pki/ca-trust/source/anchors/roommate-finder-developer-$(id -u).crt"
    if ! cmp -s "$certificate" "$target"; then
        sudo install -m 644 "$certificate" "$target"
        sudo update-ca-trust extract
    fi
else
    echo 'No supported certificate trust store found.'; exit 1
fi
echo 'Developer HTTPS configured: https://admin.roommatefinder.local/'
echo 'Adminer HTTPS configured: https://adminer.db.local/'
echo 'mongo-express HTTPS configured: https://mongo-express.db.local/'

#!/usr/bin/env bash
# Trust only the pinned public staging CA. Its private key stays on the server.
set -euo pipefail
certificate="$(cd "$(dirname "$0")" && pwd)/ca.crt"
openssl=openssl
if [[ -x /opt/homebrew/opt/openssl@3/bin/openssl ]]; then openssl=/opt/homebrew/opt/openssl@3/bin/openssl
elif [[ -x /usr/local/opt/openssl@3/bin/openssl ]]; then openssl=/usr/local/opt/openssl@3/bin/openssl; fi
expected=48b07912c4998e83974bed9e6ade4a6582bc7e483a6aaa5f23b988602a7dc941
actual="$("$openssl" x509 -in "$certificate" -outform DER | "$openssl" dgst -sha256 | awk '{print $NF}')"
[[ "$actual" == "$expected" ]] || { echo 'The staging CA does not match the pinned identity.'; exit 1; }
"$openssl" verify -check_ss_sig -CAfile "$certificate" "$certificate" >/dev/null
if [[ "$(uname -s)" == Darwin ]]; then
    sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain "$certificate"
elif command -v update-ca-certificates >/dev/null; then
    target=/usr/local/share/ca-certificates/roommate-finder-staging.crt
    if ! cmp -s "$certificate" "$target"; then
        sudo install -m 644 "$certificate" "$target"
        sudo update-ca-certificates >/dev/null
    fi
elif command -v update-ca-trust >/dev/null; then
    target=/etc/pki/ca-trust/source/anchors/roommate-finder-staging.crt
    if ! cmp -s "$certificate" "$target"; then
        sudo install -m 644 "$certificate" "$target"
        sudo update-ca-trust extract
    fi
else
    echo 'No supported certificate trust store found.'; exit 1
fi
echo 'The Roommate Finder staging CA is trusted.'

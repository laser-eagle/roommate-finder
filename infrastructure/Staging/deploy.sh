#!/usr/bin/env bash
set -Eeuo pipefail
umask 022

root=${STATE_DIRECTORY:-/var/lib/roommate-staging}
config=${CONFIGURATION_DIRECTORY:-/etc/roommate-staging}
repo=$root/source.git
releases=$root/releases
pending=$root/pending
mode=${1:-deploy}
[[ $mode == deploy || $mode == prepare ]] || { echo "Use deploy or prepare." >&2; exit 2; }
install -d -m 0755 "$releases"
exec 9>"$root/deploy.lock"
flock -x 9

compose() {
    local revision=$1
    shift
    STAGING_IMAGE="roommate-staging:$revision" docker compose --project-name roommate-staging \
        --file "$releases/$revision/compose.yaml" "$@"
}

select_web() {
    ln -sfn "releases/$1" "$root/current.next"
    mv -Tf "$root/current.next" "$root/current"
}

restore() {
    local previous candidate
    read -r previous candidate < "$pending"
    [[ $candidate =~ ^[0-9a-f]{40}$ ]] || return 1
    if [[ $previous == none ]]; then
        compose "$candidate" down || return 1
        rm -f "$root/current"
    else
        [[ $previous =~ ^[0-9a-f]{40}$ ]] || return 1
        compose "$previous" up -d --remove-orphans --wait --wait-timeout 120 || return 1
        select_web "$previous" || return 1
    fi
    rm "$pending"
}

# Complete an interrupted rollback before starting another release.
if [[ -f $pending ]]; then restore; fi
git --git-dir="$repo" fetch --no-tags --depth=1 origin refs/heads/main
revision=$(git --git-dir="$repo" rev-parse 'FETCH_HEAD^{commit}')
[[ $revision =~ ^[0-9a-f]{40}$ ]]
previous=none
if [[ -L $root/current ]]; then
    previous=$(basename "$(readlink "$root/current")")
    [[ $previous =~ ^[0-9a-f]{40}$ ]]
fi
if [[ $revision == "$previous" && $mode == deploy ]]; then exit 0; fi

release=$releases/$revision
image=roommate-staging:$revision
stage=$(mktemp -d "$releases/.build-XXXXXX")
container=
cleanup() {
    if [[ -n $container ]]; then docker rm "$container" >/dev/null || true; fi
    rm -rf -- "$stage"
}
trap cleanup EXIT
if ! docker image inspect "$image" >/dev/null 2>&1; then
    git --git-dir="$repo" archive "$revision" | docker build --file infrastructure/Staging/Dockerfile \
        --build-arg "REVISION=$revision" --tag "$image" -
fi
[[ $(docker image inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "$image") == "$revision" ]]
if [[ ! -d $release ]]; then
    mkdir "$stage/web"
    container=$(docker create "$image")
    docker cp "$container:/app/services/web/dist/." "$stage/web/"
    [[ $(cat "$stage/web/revision.txt") == "$revision" && -s $stage/web/index.html ]]
    git --git-dir="$repo" show "$revision:infrastructure/Staging/compose.yaml" > "$stage/compose.yaml"
    chmod 0755 "$stage"
    mv -T "$stage" "$release"
fi
install -d -m 0700 "$config/keys"
docker run --rm --network none --user 0:0 --volume "$config/keys:/app/.secrets/request-context" \
    "$image" node infrastructure/Development/prepare-context-keys.mjs
if [[ $mode == prepare ]]; then echo "Prepared $revision"; exit 0; fi

# Detect missing configuration before changing any running containers.
compose "$revision" config --quiet
# main can advance while the image builds. The timer will build the new tip.
tip=$(git --git-dir="$repo" ls-remote --exit-code origin refs/heads/main | cut -f1)
if [[ $tip != "$revision" ]]; then echo "New main commit detected. Deferring activation."; exit 0; fi
printf '%s %s\n' "$previous" "$revision" > "$pending.new"
mv -T "$pending.new" "$pending"
if compose "$revision" up -d --wait --remove-orphans --wait-timeout 120 &&
   select_web "$revision" &&
   [[ $(curl --noproxy '*' --resolve roommatefinder.staging:443:10.77.0.1 --cacert /etc/roommate-vpn/ca.crt \
        -fsS --max-time 10 https://roommatefinder.staging/revision.txt) == "$revision" ]] &&
   curl --noproxy '*' --resolve roommatefinder.staging:443:10.77.0.1 --cacert /etc/roommate-vpn/ca.crt \
        -fsS --max-time 10 https://roommatefinder.staging/api/registration/options | python3 -c \
        'import json,sys; sys.exit(type(json.load(sys.stdin).get("google")) is not bool)'; then
    rm "$pending"
    echo "Serving main commit $revision"
else
    echo "Staging verification failed. Restoring $previous." >&2
    restore
    exit 1
fi
# Retain the current and previous revisions. Only clean this app's releases.
for path in "$releases"/*; do
    sha=${path##*/}
    [[ $sha =~ ^[0-9a-f]{40}$ && $sha != "$revision" && $sha != "$previous" ]] || continue
    docker image rm "roommate-staging:$sha" >/dev/null || continue
    rm -rf -- "$path"
done

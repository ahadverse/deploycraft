#!/usr/bin/env bash
# Builds and (re)starts the whole stack, worker included, from this checkout:
#   bash infra/scripts/deploy.sh
# The first run creates the databases; later runs apply new migrations before the API starts.
set -euo pipefail
cd "$(dirname "$0")/../.."

fail() {
  echo "deploy: $1" >&2
  exit 1
}

# Refuse a checkout carrying the code injected into the remote branches.
bash infra/scripts/scan.sh || fail "not deploying."

[ -f infra/.env ] || fail "infra/.env is missing. Copy infra/.env.example and fill it in."

# The env var key, where Compose looks for it (a relative path is relative to infra/).
key=$(grep -E '^SECRETS_KEY_PATH=' infra/.env | tail -n 1 | cut -d= -f2- || true)
key=${key:-./env.key}
case $key in /*) ;; *) key="infra/$key" ;; esac
[ -f "$key" ] || fail "$key is missing. Make it with: openssl rand -hex 32 > $key"

docker compose -f infra/docker-compose.yml --profile worker \
  up -d --build --wait --wait-timeout 600 --remove-orphans

# Old builds of our own images, now untagged.
docker image prune -f > /dev/null
echo "deploy: done."

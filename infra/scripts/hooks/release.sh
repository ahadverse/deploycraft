#!/usr/bin/env bash
# Puts main online in /var/www/deploycraft. post-receive calls it with the old and new commit.
set -euo pipefail
old=$1
new=$2
repo=$(cd "$(dirname "$0")/.." && pwd)
app=/var/www/deploycraft

# Two pushes take turns.
exec 9> "$repo/deploy.lock"
flock 9

git --git-dir="$repo" --work-tree="$app" checkout -f main
cd "$app"
bash infra/scripts/deploy.sh

# A config file mounted on its own keeps its old content until the container restarts.
# The first push has no old commit, and git's error counts as "changed".
if ! git --git-dir="$repo" diff --quiet "$old" "$new" -- \
  infra/caddy/Caddyfile infra/prometheus infra/loki infra/grafana 2> /dev/null; then
  docker compose -f infra/docker-compose.yml restart caddy prometheus loki grafana
fi

echo "deployed $(git --git-dir="$repo" log -1 --format='%h %s' "$new")"

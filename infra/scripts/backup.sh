#!/usr/bin/env bash
# Dumps both databases and copies the env var key and infra/.env. Keeps 14 days of dumps.
# server-setup.sh runs it daily at 03:00. By hand: sudo bash infra/scripts/backup.sh
# The backups stay on this server: copy them off it too (infra/README.md, "Backup").
set -euo pipefail
cd "$(dirname "$0")/../.."

dir=${BACKUP_DIR:-/var/backups/deploycraft}
keep_days=${KEEP_DAYS:-14}
stamp=$(date +%Y%m%d-%H%M%S)
umask 077
mkdir -p "$dir"

for db in deploycraft glitchtip; do
  # Written aside and renamed, so a failed dump never looks like a good one.
  docker compose -f infra/docker-compose.yml exec -T postgres \
    pg_dump -U deploycraft -d "$db" --format=custom > "$dir/$db-$stamp.dump.part"
  mv "$dir/$db-$stamp.dump.part" "$dir/$db-$stamp.dump"
done

# Without the key, the saved env vars in the dump cannot be read.
key=$(grep -E '^SECRETS_KEY_PATH=' infra/.env | tail -n 1 | cut -d= -f2- || true)
key=${key:-./env.key}
case $key in /*) ;; *) key="infra/$key" ;; esac
cp "$key" "$dir/env.key"
cp infra/.env "$dir/infra.env"

find "$dir" -name '*.dump' -mtime +"$keep_days" -delete
find "$dir" -name '*.part' -delete
echo "$(date -Is) backup done: $dir"

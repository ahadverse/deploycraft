#!/usr/bin/env bash
# One-time, on the server: sudo bash infra/scripts/cd-setup.sh
# Makes the repository that `git push vps main` pushes to, installs its hooks, and follows main
# on GitHub.
# Run it again after changing a hook or scan.sh: a push does not update the installed copies.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root: sudo bash infra/scripts/cd-setup.sh" >&2
  exit 1
fi
src=$(cd "$(dirname "$0")" && pwd)
repo=/var/git/deploycraft.git

[ -d "$repo" ] || git init --bare --initial-branch=main "$repo"
install -m 755 -t "$repo/hooks" \
  "$src/hooks/pre-receive" "$src/hooks/post-receive" "$src/hooks/release.sh" \
  "$src/hooks/github.sh" "$src/scan.sh"

# flock: a deploy takes longer than the minute between two looks.
cat > /etc/cron.d/deploycraft-github <<CRON
# Written by infra/scripts/cd-setup.sh
SHELL=/bin/bash
* * * * * root flock -n /run/lock/deploycraft-github $repo/hooks/github.sh >> /var/log/deploycraft-github.log 2>&1
CRON

echo "CD ready: a push to main on GitHub is deployed. Directly, from your PC: git remote add vps <user>@<server-ip>:$repo"

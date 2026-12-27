#!/usr/bin/env bash
# One-time, on the server: sudo bash infra/scripts/cd-setup.sh
# Makes the repository that `git push vps main` pushes to, and installs its hooks.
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
  "$src/hooks/pre-receive" "$src/hooks/post-receive" "$src/hooks/release.sh" "$src/scan.sh"

echo "CD ready. On your PC: git remote add vps <user>@<server-ip>:$repo"

#!/usr/bin/env bash
# Deploys what is pushed to main on GitHub. Cron runs it every minute, see cd-setup.sh.
# A new commit goes through the same gate as `git push vps main`: hooks/pre-receive.
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd)
url=${1:-https://github.com/ahadverse/deploycraft.git}
# The last commit seen, so a refused one is not built again every minute.
seen=$repo/github-main
export GIT_TERMINAL_PROMPT=0

new=$(git ls-remote "$url" refs/heads/main | cut -f1)
if [ -z "$new" ] || [ "$new" = "$(cat "$seen" 2> /dev/null)" ]; then exit 0; fi

echo "== $(date '+%F %T') GitHub main is now ${new:0:7}"
git --git-dir="$repo" fetch --quiet --no-tags "$url" refs/heads/main
echo "$new" > "$seen"

if git --git-dir="$repo" merge-base --is-ancestor "$new" main; then
  echo "Nothing to deploy: the server has it already."
  exit 0
fi
# Not forced: a main whose history was rewritten on GitHub is refused.
git --git-dir="$repo" push "$repo" "$new:refs/heads/main"

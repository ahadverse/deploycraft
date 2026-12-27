#!/usr/bin/env bash
# Fails when a folder carries the code injected into the GitHub branches since 2026-12:
# `init` files, `node init &&` in package.json scripts, an obfuscated tail in eslint.config.mjs.
#   bash infra/scripts/scan.sh [folder]     (default: this checkout)
set -euo pipefail
cd "${1:-$(dirname "$0")/../..}"

fail() {
  echo "scan: $1. This code looks infected." >&2
  exit 1
}

for dir in . backend frontend admin; do
  if [ -e "$dir/init" ]; then fail "$dir/init exists"; fi
done
if grep -qs 'node init' package.json backend/package.json frontend/package.json admin/package.json; then
  fail "'node init' is in a package.json"
fi
if grep -rqIE --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.next "global\.i ?= ?'A[0-9]+-" .; then
  fail "injected code found"
fi

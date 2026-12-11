#!/bin/bash
# Build a deliberately small offline cache for the GhostHash interface only.
# Exploit modules, patchsets and payload binaries are NOT precached.
set -e
cd "$(dirname "$0")"
OUT=cache.appcache
FILES="style.css lock.css launch.js"

{
  echo "CACHE MANIFEST"
  echo "# GhostHash UI cache; large exploit resources are fetched on demand."
  echo
  echo "CACHE:"
  for f in $FILES; do
    [ -f "$f" ] || { echo "missing: $f" >&2; exit 1; }
    printf '%s #%s\n' "$f" "$(sha256sum "$f" | cut -c1-32)"
  done
  echo
  echo "NETWORK:"
  echo "*"
} > "$OUT"
echo "$OUT: $(grep -cE '^[^#[:space:]]+ #' "$OUT") small UI assets"

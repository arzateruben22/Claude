#!/bin/bash
# joinc.sh <base commit> <commit to take>...: puts single commits on top of a commit without a checkout; prints the new head. Stops at a conflict.
set -e
cd /home/user/Claude
H=$(git rev-parse "$1"); shift
for c in "$@"; do
  out=$(git merge-tree --write-tree --name-only --merge-base="$c^" "$H" "$c" 2>&1) || { echo "CONFLICT at $c"; echo "$out" | tail -8; exit 1; }
  T=$(echo "$out" | head -1)
  H=$(git log -1 --format='%B' "$c" | git commit-tree "$T" -p "$H" -F -)
  echo "took $(git log -1 --format='%h %s' "$c" | cut -c1-110) -> $(git rev-parse --short "$H")" >&2
done
echo "$H"

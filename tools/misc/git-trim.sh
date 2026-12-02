#!/bin/bash
# Drop lazily-fetched, blob-only promisor packs (>20 MB) from the main repo; git re-fetches them on demand.
cd /home/user/Claude/.git/objects/pack || exit 1
freed=0; n=0
for p in $(ls -la *.pack | awk '$5>20000000{print $9}'); do b=${p%.pack}; [ -f $b.promisor ] || continue
  t=$(git verify-pack -v $b.idx 2>/dev/null | awk '$2 ~ /^(blob|tree|commit|tag)$/ {print $2}' | sort -u | paste -sd, -)
  [ "$t" = "blob" ] && { s=$(stat -c %s $p); rm -f $b.pack $b.idx $b.rev $b.promisor $b.bitmap; freed=$((freed+s)); n=$((n+1)); }
done
echo "git-trim: removed $n packs, $(awk -v f=$freed 'BEGIN{printf "%.1f GB", f/1e9}')"; df -h / | tail -1

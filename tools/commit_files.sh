#!/bin/bash
# Commit local files onto origin/<branch> without a checkout (plumbing), then push.  usage: commit_files.sh <branch> <msgfile> repo/path=local/file ...
set -e
BR=$1; MSG=$2; shift 2
cd /home/user/Claude
git fetch -q origin "$BR"
export GIT_INDEX_FILE=$(mktemp -u /tmp/idx.XXXXXX)
GIT_NO_LAZY_FETCH=1 git read-tree "origin/$BR"
for kv in "$@"; do
  p=${kv%%=*}; f=${kv#*=}
  sha=$(git hash-object -w "$f")
  git update-index --add --cacheinfo 100644,$sha,"$p"
done
tree=$(GIT_NO_LAZY_FETCH=1 git write-tree --missing-ok)
c=$(git commit-tree "$tree" -p "origin/$BR" -F "$MSG")
rm -f "$GIT_INDEX_FILE"
for i in 1 2 3 4; do git push origin "$c:refs/heads/$BR" && break || sleep $((i*3)); done
git ls-remote origin "refs/heads/$BR" | cut -c1-12
echo "commit $c"

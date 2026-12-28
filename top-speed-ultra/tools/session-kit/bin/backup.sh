#!/bin/bash
# One backup pass (owner said yes, 2026-12-21 ~7:55 PM PT): push every in-flight branch to GitHub, and a snapshot of each
# worktree's uncommitted files to a side ref claude/backup-wip/<worktree>. The worktree's own index and branch are not touched.
cd /home/user/Claude || exit 1
S=/tmp/claude-0/s/578810119474/scratchpad; T=$S/backup; mkdir -p $T
t(){ TZ=America/Los_Angeles date '+%-I:%M %p PT'; }
snap(){ # snap <dir> <name> <pathspec>
  local wt=$1 name=$2 spec=$3 idx tree c
  [ -n "$(git -C $wt status --porcelain -- $spec | head -1)" ] || { echo clean; return; }
  idx=$(git -C $wt rev-parse --path-format=absolute --git-path index); cp "$idx" $T/$name.idx || { echo FAIL; return; }
  GIT_INDEX_FILE=$T/$name.idx git -C $wt add --sparse -A -- $spec 2>>$T/err.log || { rm -f $T/$name.idx; echo FAIL; return; }
  tree=$(GIT_INDEX_FILE=$T/$name.idx git -C $wt write-tree 2>>$T/err.log); rm -f $T/$name.idx
  c=$(git -C $wt commit-tree "$tree" -p HEAD -m "Backup snapshot of uncommitted work in $name ($(t))" 2>>$T/err.log)
  [ -n "$c" ] && git push -q -f origin "$c:refs/heads/claude/backup-wip/$name" 2>>$T/err.log && echo snap || echo FAIL
}
out=""; rm -f $T/*.part
one(){ local wt=$1 name=$2 br=$3 r=ok d; d=$br; [ $name = neon3 ] && d=claude/anaheim-neon-pass4-2026-12-22
  git push -q origin "$br:refs/heads/$d" 2>>$T/err.log || r=FAIL; echo " $name:$r/$(snap $wt $name .)" > $T/$name.part; }
for wt in $(git worktree list --porcelain | awk '/^worktree /{print $2}'); do
  name=$(basename $wt); [ "$wt" = /home/user/Claude ] && continue; case $name in release|luna|schefin|speed|founder|founder200|ultraaddon|vespera|drops|online|neon3|neonui|heat|heatshow|tag) continue;; esac   # the others now belong to other chats
  br=$(git -C $wt symbolic-ref -q --short HEAD) || continue
  one $wt $name $br & while [ $(jobs -r | wc -l) -ge 4 ]; do wait -n; done
done; wait; out=$(cat $T/*.part | tr -d '\n'); rm -f $T/*.part
out="$out main:$(snap /home/user/Claude main top-speed-ultra)"
echo "$(t)$out" >> $T/log.txt

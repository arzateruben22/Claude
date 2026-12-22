#!/bin/bash
# with a machine slot in hand: run the first runnable job of mine (one command). A job may need a file: "# needs: path"
F=/tmp/claude-0/s/578810119474/scratchpad/tagfoot; cd /home/user/Claude/.claude/worktrees/tag/top-speed-ultra
for f in $F/jobs/*.cmd; do [ -e "$f" ] || exit 0
  n=$(basename $f .cmd); need=$(sed -n 's/^# needs: //p' $f); [ -n "$need" ] && [ ! -e "$need" ] && continue
  mv $f $F/jobs/$n.run 2>/dev/null || continue
  echo "$(date +%T) $n start" >> $F/status
  timeout 5400 bash $F/jobs/$n.run > $F/$n.log 2>&1; rc=$?
  mv $F/jobs/$n.run $F/jobs/$n.done; echo "$(date +%T) $n exit $rc" >> $F/status; exit 0
done
exit 0

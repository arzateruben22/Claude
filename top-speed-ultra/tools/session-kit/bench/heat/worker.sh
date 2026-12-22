#!/bin/bash
# my queue under one slot: runs q/*.cmd in order (name.cmd -> name.log, name.done), ends when there is none left
S=/tmp/claude-0/s/578810119474/scratchpad/heat; cd /home/user/Claude/.claude/worktrees/heat/top-speed-ultra
if f=$(ls $S/q/*.cmd 2>/dev/null | head -1); [ -n "$f" ]; then n=$(basename $f .cmd); mv $f $S/q/$n.run || exit 0; bash $S/q/$n.run > $S/$n.log 2>&1; echo "exit $?" > $S/$n.done; fi
ls $S/q/*.cmd >/dev/null 2>&1 && setsid nohup /tmp/claude-0/s/578810119474/scratchpad/bin/slot $S/worker.sh > /dev/null 2>&1 &

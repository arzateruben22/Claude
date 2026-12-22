# wait up to 9.5 min for a new line in status
S=/tmp/claude-0/s/578810119474/scratchpad/tagfoot/status; a=$(wc -l < $S 2>/dev/null || echo 0)
for i in $(seq 114); do sleep 5; b=$(wc -l < $S 2>/dev/null || echo 0); [ "$a" != "$b" ] && break; done
date +%T; tail -4 $S 2>/dev/null; ps -eo pid,args | grep "[b]in/slot" | grep -v "sh -c" | wc -l

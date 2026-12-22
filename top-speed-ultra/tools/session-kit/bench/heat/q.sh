#!/bin/bash
# q.sh <name> <command line>: put it in the queue, and see that a worker waits for the slot
S=/tmp/claude-0/s/578810119474/scratchpad; mkdir -p $S/heat/q; rm -f $S/heat/$1.done $S/heat/$1.log; echo "$2" > $S/heat/q/$1.cmd
pgrep -f "slot $S/heat/worker.sh" > /dev/null || pgrep -f "bash $S/heat/worker.sh" >/dev/null || setsid nohup $S/bin/slot $S/heat/worker.sh > /dev/null 2>&1 &

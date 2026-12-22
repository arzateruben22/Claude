#!/bin/bash
# wl.sh <seconds> <names...>: until all named jobs are done or time is up
S=/tmp/claude-0/s/578810119474/scratchpad/heat; e=$((SECONDS+$1)); shift
while [ $SECONDS -lt $e ]; do ok=1; for n in "$@"; do [ -f $S/$n.done ] || ok=0; done; [ $ok = 1 ] && break; sleep 5; done
for n in "$@"; do [ -f $S/$n.done ] && echo "$n done" || echo "$n waiting"; done; date +%T

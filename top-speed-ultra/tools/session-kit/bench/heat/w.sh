#!/bin/bash
# w.sh name...: wait (at most 580 s) until one more of these is done; print those that are
cd /tmp/claude-0/s/578810119474/scratchpad/heat; n0=$(ls "${@/%/.done}" 2>/dev/null | wc -l)
for i in $(seq 57); do [ "$(ls "${@/%/.done}" 2>/dev/null | wc -l)" -gt $n0 ] && break; sleep 10; done
for f in "$@"; do [ -f $f.done ] && { echo "=== $f $(cat $f.done)"; cut -c1-${C:-420} $f.log; }; done; true

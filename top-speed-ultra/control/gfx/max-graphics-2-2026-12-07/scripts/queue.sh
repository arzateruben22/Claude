#!/bin/bash
# The max-graphics pass 2: a build's frames, one job list after another (one browser at a time).
#   queue.sh <scratch dir> <build tag> <jobs.json:sessions> [<jobs.json:sessions> ...]
S=$1; B=$2; shift 2
HERE=$(cd "$(dirname "$0")" && pwd)
for JS in "$@"; do bash "$HERE/run2.sh" "$S" "$HERE/${JS%%:*}" "${JS##*:}" "$B"; done
echo "QUEUE DONE $B" >> "$S/f/run.log"

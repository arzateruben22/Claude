#!/bin/bash
# The max-graphics pass: shoot a job list's sessions on one or more frozen builds, one after the other.
#   run.sh <scratch dir> <jobs.json> <sessions (comma list)> <build tag> [<build tag> ...]
# Each build is <scratch>/<tag>/top-speed-ultra.html; frames go to <scratch>/f, the log to <scratch>/f/<tag>.log.
S=$1; J=$2; SESS=$3; shift 3
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$S/f"
for B in "$@"; do
  node "$HERE/shoot.mjs" "$S/$B/top-speed-ultra.html" "$S/f" "$B" "$J" "$SESS" 2>&1 | grep -a "^$B \|FAILED\|PAGE ERRORS\|Error" >> "$S/f/$B.log"
done
echo DONE >> "$S/f/run.log"

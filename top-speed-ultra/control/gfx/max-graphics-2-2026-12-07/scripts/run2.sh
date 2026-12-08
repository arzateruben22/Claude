#!/bin/bash
# The max-graphics pass 2: shoot a job list's sessions on a frozen build (shoot2.mjs), in the background's log.
#   run2.sh <scratch dir> <jobs.json> <sessions (comma list)> <build tag>      (NOPROBE=1 for a single frame per job)
# The build is <scratch>/<tag>/top-speed-ultra.html; frames go to <scratch>/f, the log to <scratch>/f/<tag>.log,
# and DONE <tag> is appended to <scratch>/f/run.log at the end.
S=$1; J=$2; SESS=$3; B=$4
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$S/f"
node "$HERE/shoot2.mjs" "$S/$B/top-speed-ultra.html" "$S/f" "$B" "$J" "$SESS" >> "$S/f/$B.log" 2>&1
echo "DONE $B $SESS" >> "$S/f/run.log"

#!/bin/bash
# run-release.sh: one helper machine's part of a release test round, from nothing to the summary.
#   git fetch -q origin +refs/heads/<branch>:refs/remotes/origin/<branch>
#   git show origin/<branch>:top-speed-ultra/tools/session-kit/helper/run-release.sh > /tmp/run-release.sh
#   bash /tmp/run-release.sh <branch> <commit> <part> <parts> [more flags for release-part.mjs, for example --only=a,b]
# It takes setup.sh, release-part.mjs and the test list from that commit, builds the version before (about 5 minutes, once), then runs the part.
# Nothing is written to the repository and nothing is pushed. Run it in the background and read the log; the last lines are the sorted results.
set -e
B=$1; C=$2; P=$3; N=$4; shift 4
cd /home/user/Claude 2>/dev/null || cd /home/user/claude
git fetch -q origin "+refs/heads/$B:refs/remotes/origin/$B"
K=/tmp/claude-0/s/578810119474/scratchpad/releasekit; mkdir -p $K
for f in setup.sh release-part.mjs release-jobs.txt; do git show "$C:top-speed-ultra/tools/session-kit/helper/$f" > $K/$f; done
echo "setup: $(TZ=America/Los_Angeles date '+%-I:%M %p PT')"; bash $K/setup.sh
echo "tests: $(TZ=America/Los_Angeles date '+%-I:%M %p PT')"; node $K/release-part.mjs $P $N --at=$C "$@"
echo "ALL_DONE $(TZ=America/Los_Angeles date '+%-I:%M %p PT')"

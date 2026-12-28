#!/bin/bash
# What was still to run when the main machine's lanes closed (2026-12-27, 3:16 PM PT), one command after the other, each through the slot.
#   bash control/pace-2026-12-27/scripts/final.sh [out dir]      from top-speed-ultra; needs v116's checkout for the "before" pictures and bundle
cd "$(dirname "$0")/../../.." || exit 1; S=/tmp/claude-0/s/578810119474/scratchpad/bin/slot; O=${1:-/tmp/claude-0/s/578810119474/scratchpad/sun/pace/final}; H=control/pace-2026-12-27/scripts; V=/home/user/Claude/.claude/worktrees/release/top-speed-ultra; mkdir -p "$O"
run() { local n=$1; shift; $S "$@" > "$O/$n.txt" 2>&1; echo "$n rc $?" | tee -a "$O/summary.txt"; }
node $H/bundle.mjs "$O/new.mjs"; node $H/bundle.mjs "$O/v116.mjs" --root=$V
# the bots on the finished numbers: 200 runs each (about 2, 3 and 4 minutes)
for b in weak average strong; do HEAT_FILE="$O/new.mjs" run bots-$b node tests/max-heat-runs.mjs --nobuild --check --runs=200 --jobs=2 --bots=$b --json="$O/new-$b.json"; HEAT_FILE="$O/v116.mjs" run bots-v116-$b node tests/max-heat-runs.mjs --nobuild --runs=200 --jobs=2 --bots=$b --json="$O/v116-$b.json"; done
for b in weak average strong; do node $H/cmp.mjs v116="$O/v116-$b.json" new="$O/new-$b.json"; done | tee "$O/tables.txt"
# the owner's car, and the slowest one
for c in oc-hyper rossini-brio; do HEAT_FILE="$O/new.mjs" run bots-$c node tests/max-heat-runs.mjs --nobuild --runs=100 --jobs=2 --bots=average --car=$c --json="$O/new-$c.json"; done
run autopilot node tests/pursuit-autopilot.mjs
run crazier node tests/pursuit-crazier.mjs
HEAT_FILE="$O/v116.mjs" run crazier-on-v116 node tests/pursuit-crazier.mjs --nobuild      # (the new checks have to fail here)
run street-chase node tests/street-chase.mjs
run streets node tests/max-heat-street.mjs --runs=80 --check
run bench node tests/max-heat-bench.mjs --only=perf
run build npm run build
run regression node tests/regression.mjs --only=pursuit
run max-heat node tests/max-heat.mjs dist/top-speed-ultra.html --only=run --cars=rossini-gt,oc-hyper --secs=120
run look node tests/pursuit-look.mjs dist/top-speed-ultra.html "$O/look" --look=retro --size=393x739
run top-speed node tests/top-speed.mjs dist/top-speed-ultra.html
run pics-new node $H/pics.mjs new dist/top-speed-ultra.html "$O/pics"
run pics-v116 node $H/pics.mjs v116 $V/dist/top-speed-ultra.html "$O/pics"
cat "$O/summary.txt"

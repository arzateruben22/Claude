cd /home/user/Claude/.claude/worktrees/heat/top-speed-ultra
npx tsc --noEmit -p . > /tmp/claude-0/s/578810119474/scratchpad/heat/tsc.log 2>&1
node tests/max-heat-runs.mjs --runs=60 --json=/tmp/claude-0/s/578810119474/scratchpad/heat/r3.json > /tmp/claude-0/s/578810119474/scratchpad/heat/r3.log 2>&1
node tests/max-heat-street.mjs --nobuild --runs=20 > /tmp/claude-0/s/578810119474/scratchpad/heat/st.log 2>&1
node tests/max-heat-street.mjs --nobuild --runlog=2 --bots=average > /tmp/claude-0/s/578810119474/scratchpad/heat/st1.log 2>&1
timeout 900 node tests/pursuit-crazier.mjs --nobuild > /tmp/claude-0/s/578810119474/scratchpad/heat/pc.log 2>&1
echo end > /tmp/claude-0/s/578810119474/scratchpad/heat/b2.done

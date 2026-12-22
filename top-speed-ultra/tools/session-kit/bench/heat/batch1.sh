cd /home/user/Claude/.claude/worktrees/heat/top-speed-ultra
npx tsc --noEmit -p . > /tmp/claude-0/s/578810119474/scratchpad/heat/tsc.log 2>&1
node tests/street-chase.mjs > /tmp/claude-0/s/578810119474/scratchpad/heat/sc.log 2>&1
node tests/max-heat-street.mjs --runs=2 --bots=average > /tmp/claude-0/s/578810119474/scratchpad/heat/st.log 2>&1
timeout 900 node tests/pursuit-crazier.mjs --nobuild > /tmp/claude-0/s/578810119474/scratchpad/heat/pc.log 2>&1

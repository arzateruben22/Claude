cd /home/user/Claude/.claude/worktrees/tag/top-speed-ultra
L=/tmp/claude-0/s/578810119474/scratchpad/tagrun; S=/tmp/claude-0/s/578810119474/scratchpad/bin/slot
: > $L/status
t() { n=$1; shift; "$S" "$@" > $L/$n.log 2>&1; rc=$?; echo "$(date +%T) $n exit $rc" >> $L/status; return $rc; }
t build npm run build && t of npx vite build --config src/onfoot/vite.config.ts && t sb npx vite build --config src/onfoot/vite.sportsbar.config.ts || exit 1
t stash node tests/cops-robbers-stash.mjs dist/top-speed-ultra.html --frames || { echo STOP >> $L/status; exit 1; }
export GAME_HTML=$PWD/dist/top-speed-ultra.html
t reg node tests/regression.mjs --only=cops-robbers,venues
t trans node tests/transitions.mjs dist/top-speed-ultra.html
export PARK_OUT=$L/park; t park node tests/anaheim-park.mjs dist/top-speed-ultra.html
export PARK_OUT=$L/parktag; t parktag node tests/anaheim-park.mjs dist/top-speed-ultra.html --tag
echo ALL >> $L/status

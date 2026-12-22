cd /home/user/Claude/.claude/worktrees/tag/top-speed-ultra
L=/tmp/claude-0/s/578810119474/scratchpad/tagrun; S=/tmp/claude-0/s/578810119474/scratchpad/bin/slot
until grep -q '^bar ' /tmp/claude-0/-home-user-Claude/ea3436eb-0757-5795-ae9c-6c7f8497df20/tasks/b4bxrf9tu.output; do sleep 5; done
t() { n=$1; shift; "$S" "$@" > $L/$n.log 2>&1; echo "$(date +%T) $n exit $?" >> $L/status; }
: > $L/status
t stash node tests/cops-robbers-stash.mjs dist/top-speed-ultra.html --frames
export GAME_HTML=$PWD/dist/top-speed-ultra.html
t reg node tests/regression.mjs --only=cops-robbers,venues
t trans node tests/transitions.mjs dist/top-speed-ultra.html
export PARK_OUT=$L/park; t park node tests/anaheim-park.mjs dist/top-speed-ultra.html
export PARK_OUT=$L/parktag; t parktag node tests/anaheim-park.mjs dist/top-speed-ultra.html --tag
echo ALL >> $L/status

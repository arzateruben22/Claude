#!/bin/bash
# usage: run-tests.sh <label> <dir with sportsbar.html and game/>
L=$1; D=$2; S=/tmp/claude-0/-home-user-Claude/2cedf05f-efb0-5d74-9653-0a19763bd2bc/scratchpad/vv-pass4
cd /home/user/Claude/.claude/worktrees/agent-a790fe6ebaae51b4e/top-speed-ultra
echo "budgets start $(TZ=America/Los_Angeles date +%H:%M)" > $S/logs/$L-status
node tests/sportsbar-s4.mjs --only=budgets --presets=low,hd --page=$D/sportsbar.html > $S/logs/$L-budgets.log 2>&1
echo "bar start $(TZ=America/Los_Angeles date +%H:%M)" >> $S/logs/$L-status
BAR_HTML=$D/sportsbar.html node tests/sportsbar.mjs > $S/logs/$L-sportsbar.log 2>&1
echo "venues start $(TZ=America/Los_Angeles date +%H:%M)" >> $S/logs/$L-status
GAME_HTML=$D/game/top-speed-ultra.html node tests/regression.mjs --only=venues > $S/logs/$L-venues.log 2>&1
echo "done $(TZ=America/Los_Angeles date +%H:%M)" >> $S/logs/$L-status
if [ "$3" = "shots" ]; then
echo "shots start $(TZ=America/Los_Angeles date +%H:%M)" >> $S/logs/$L-status
node tests/sportsbar-s4.mjs --only=shots --presets=low,hd --sizes=390x844 --times=noon,night --places=entrance,bar,tv,patio --page=$D/sportsbar.html --tag=$L > $S/logs/$L-shots.log 2>&1
echo "shots done $(TZ=America/Los_Angeles date +%H:%M)" >> $S/logs/$L-status
fi

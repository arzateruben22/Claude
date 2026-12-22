#!/bin/bash
# Lane 2, one job per turn (owner, 2026-12-22): hotter Pursuit and the neon HUD and menus always go first. Only when neither has a
# job waiting does one of the others get a turn, then it looks again. Ends after 16 hours or a v99turns.stop file.
S=/tmp/claude-0/s/578810119474/scratchpad; end=$((SECONDS+57600)); L="flock $S/locks/slot2.lock"; k=0
has(){ ls $1 >/dev/null 2>&1; }
O=(schefller tagrun luna schefin vespera tagfoot schq)
one(){ case $1 in
  schq) has "$S/schefller/q/*.cmd" && $L $S/schefller/runq.sh;;
  tagfoot) has "$S/tagfoot/jobs/*.cmd" && { t=$SECONDS; $L $S/tagfoot/ticket.sh; [ $((SECONDS-t)) -gt 3 ]; };;
  *) has "$S/$1/jobs/*.cmd" && $L $S/bin/turn $1;; esac; }
while [ $SECONDS -lt $end ] && [ ! -e $S/bin/v99turns.stop ]; do d=0
  has "$S/heat/q/*.cmd" && { $L $S/heat/worker.sh; d=1; }
  has "$S/neonui/jobs/*.cmd" && { $L $S/bin/turn neonui; d=1; }
  has "$S/heatshow/jobs/*.cmd" && { $L $S/bin/turn heatshow; d=1; }
  [ $d = 1 ] && { sleep 1; continue; }
  for i in ${!O[@]}; do n=${O[$(((k+i)%${#O[@]}))]}; one $n && { k=$(((k+i+1)%${#O[@]})); d=1; break; }; done
  [ $d = 0 ] && sleep 10 || sleep 1
done

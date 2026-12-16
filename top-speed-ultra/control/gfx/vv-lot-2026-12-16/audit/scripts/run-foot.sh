#!/bin/bash
# the on-foot audit set: phone (393x852 DPR 2, touch) every view; wide (1440x810) a subset. Sunset = the golden search's 16.375.
cd /home/user/Claude/top-speed-ultra
A=control/gfx/vv-lot-2026-12-16/audit
for q in low hd ultra; do
  node $A/scripts/shoot-foot.mjs --html=/home/user/vvlot-start/sportsbar.html --out=$A/frames --size=phone --q=$q --sunset=16.375
done
for q in low hd ultra; do
  node $A/scripts/shoot-foot.mjs --html=/home/user/vvlot-start/sportsbar.html --out=$A/frames --size=wide --q=$q --sunset=16.375 --views=lot,overhead,edge,end,street,strip,door
done
echo ALLDONE

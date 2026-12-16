#!/bin/bash
# the from-car audit set: Retro Low and Ultra, day and night, phone; then wide (1440x810) Retro day and Ultra night.
cd /home/user/Claude/top-speed-ultra
A=control/gfx/vv-lot-2026-12-16/audit
G=/home/user/vvlot-start/top-speed-ultra.html
for lt in retro:night ultra:day ultra:night; do
  timeout 2400 node $A/scripts/drive-lot.mjs $G $A/frames --look=${lt%%:*} --time=${lt##*:} --size=phone || echo "FAILED $lt phone"
done
for lt in retro:day ultra:night; do
  timeout 2400 node $A/scripts/drive-lot.mjs $G $A/frames --look=${lt%%:*} --time=${lt##*:} --size=wide || echo "FAILED $lt wide"
done
echo ALLDONE

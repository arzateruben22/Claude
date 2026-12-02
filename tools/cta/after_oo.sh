#!/bin/bash
S=/tmp/claude-0/-home-user-Claude/7d0e520a-f0c2-539e-9c55-10e51aaa9d43/scratchpad
while pgrep -f "sfx_mux.sh $S/push-batch/cta-space-83fe1b80" >/dev/null || pgrep -f "cta_push2.sh $S/push-batch/cta-space-83fe1b80" >/dev/null; do sleep 20; done
KEEP=1 bash $S/cta/cta_push2.sh $S/push-batch/cta-whatif-ba1a3fcd whatif
curl -sS -X POST -H "Authorization: Bearer proxy-injected-placeholder-0000000000000000" https://claude-production-f7fc.up.railway.app/api/media-push; echo
bash $S/cta/cta_stage2.sh 3908d8c space ep19 ep20

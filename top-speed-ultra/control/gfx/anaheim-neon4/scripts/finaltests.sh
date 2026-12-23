#!/bin/bash
# every browser test of the final build, side by side through the lanes; $1 the tag. The build is $N/fin.html, a copy of dist's
cd /home/user/Claude/.claude/worktrees/neon4/top-speed-ultra; N=/tmp/claude-0/s/556766796681/scratchpad/neon4; O=$N/logs/$1; mkdir -p $O
t(){ n=$1; shift; $N/../bin/slot timeout 3000 "$@" > $O/$n.log 2>&1; echo "$n exit $? $(grep -v '^$' $O/$n.log | tail -1 | cut -c1-150)" >> $O/sum.txt; }
D=dist/top-speed-ultra.html
t regression node tests/regression.mjs --only=boot,venues &
t transitions node tests/transitions.mjs &
t overlap node tests/anaheim-overlap-budget.mjs &
t budget node tests/anaheim-budget.mjs &
t budget-night node tests/anaheim-budget.mjs --night &
t phone-budget node tests/phone-budget.mjs &
t spectacle node tests/anaheim-spectacle.mjs $D &
t neon node tests/anaheim-neon.mjs &
t people node tests/anaheim-people.mjs &
t sign-read node tests/schefller-sign-read.mjs &
t sch-views node tests/schefller-views.mjs &
t sch-drive node tests/schefller-drive.mjs &
t sch-clearance node tests/schefller-clearance.mjs &
t sch-road-light node tests/schefller-road-light.mjs &
t sch-budget node tests/schefller-budget.mjs &
for x in approach entries pursuit rear-views return visibility; do t $x node tests/anaheim-$x.mjs & done
t anaheim node tests/anaheim.mjs &
t street node tests/anaheim-street.mjs $D &
t park node tests/anaheim-park.mjs &
wait; echo ALLDONE >> $O/sum.txt

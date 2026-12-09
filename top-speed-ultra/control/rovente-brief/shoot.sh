#!/bin/bash
# The Rovente from every side and the OC Hypercar's front and back, in the preview's day light, no roads.
cd /home/user/Claude/top-speed-ultra
O=/tmp/claude-0/-home-user-Claude/2cedf05f-efb0-5d74-9653-0a19763bd2bc/scratchpad/rov
shoot() { node tools/preview-shoot.mjs src/preview/test-car.ts $O/$1.png --size=1600x900 --query="$2" --timeout=900 2>&1 | tail -2 | cut -c1-200; echo "== $1"; }
shoot rov-hero "view=hero&car=rossini-scarlatta&q=high&time=day&world=0"
shoot rov-rear34 "view=rear34&car=rossini-scarlatta&q=high&time=day&world=0"
shoot rov-front "view=front&car=rossini-scarlatta&q=high&time=day&world=0&cy=1.0"
shoot rov-back "view=back-ortho&car=rossini-scarlatta&q=high&time=day&world=0&cy=1.0"
shoot rov-side "view=side&car=rossini-scarlatta&q=high&time=day&world=0"
shoot rov-top "view=top&car=rossini-scarlatta&q=high&time=day&world=0"
shoot hyp-hero "view=hero&car=oc-hyper&q=high&time=day&world=0"
shoot hyp-rear34 "view=rear34&car=oc-hyper&q=high&time=day&world=0&cy=1.0"
shoot hyp-front "view=front&car=oc-hyper&q=high&time=day&world=0&cy=1.0"
shoot hyp-back "view=back-ortho&car=oc-hyper&q=high&time=day&world=0&cy=1.0"
echo ALLDONE

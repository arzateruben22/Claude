#!/bin/bash
# once on a fresh machine: the packages and the build of the branch you are on (about two minutes)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)/top-speed-ultra"
npm install --no-audit --no-fund
npm run build
ls -la dist/top-speed-ultra.html
mkdir -p tools/video-pack/out

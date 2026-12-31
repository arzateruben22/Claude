# City v2 work log

## 2026-12-30 PT · Start at 55addddc679ca500d1060b7f3c93c81a285117d2

- Branch `codex/city-v2` from `claude/pursuit-one`, game folder only. No merge. Read both OC-Ultra briefs in owner-refs/briefs/ and the four PNGs in owner-refs/images/chatgpt-city-pack-2026-12-29/. These are architectural references only. The shipping street gate must remain closed. Full Overdrive workstreams start only after the first Harbor block passes review.
- No game changes. The initial sandbox blocked esbuild's child process. Re-ran npm ci with subprocess access, installed 76 packages. Node 24.22.1, TypeScript project check passed. Build log in tests/out/city-v2/baseline/build.log. No iPhone or physical GPU present.
- On the original game the closed-street test passed. The same three suites (graph, routes, driveways) that failed with closures passed with only globalThis.__allStreets set before import. Retain both results. Other suites still in progress.
- Next: keep the clean production file at tests/out/city-v2/original/top-speed-ultra.html, capture both streets with tools/city-v2/camera.mjs and complete the baseline. First crossroad is South Harbor and West Orangewood, chosen for a folded-roof diner lot and a neighboring courtyard building outside the excluded resort area.

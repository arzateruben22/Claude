# Human motion · existing tests before edits

The reference is `claude/pursuit-one` at `55addddc679ca500d1060b7f3c93c81a285117d2`. The old studio and the initial CPU checks started from the original tree. The longer checks use an archive of that revision under `tests/out/motion/frozen`. Node v24.22.1 and Chromium 1254 with SwiftShader run on shared Linux CPUs. These are software-renderer measurements. They cannot establish phone frame rate or memory headroom.

The production page used by the phone profile and street check has SHA-256 `ff7665c77980ea4b9710e11e791528b227d8a4298344efca8afb6b82999ddbf1`. The Luna and venue builds use the archived source.

## What the checks found

| Original check | Outcome | Evidence and limits |
| --- | --- | --- |
| Original studio build | Pass | Vite 5.4.10, 45.35 s |
| onfoot-motion | Pass | 42/42 dance checks and 14/14 turns. Worst reported supporting heel travel 0.00 cm, peak vertical hip speed 1.83 m/s. The dance cases cover sway, two-step and arm-pump at 30 and 60 fps. |
| onfoot-walkers | Pass | 12/12. At 24 m, High and Ultra each recorded a 2.08 cm backward ankle step at 60 fps. At 42 m, High recorded 20.01 cm at 30 fps and 22.09 cm at 60 fps. |
| probe-motion | Pass | Four traffic samples had 0 mm error. Adjacent truck and tree checks passed. This check concerns traffic reflections. |
| sportsbar-crowd | Pass | Crowd simulation and clothing checks passed. |
| luna-cases | Failed before assertions | Same module resolution error as shipped, forced on and forced off. See below. |
| luna-markup | Failed | Off passed. On expects `26 · 170 cm Locked` at line 40. The menu actually prints `Luna 26 · 5'7&quot; · slim, curvy` and puts the lock message later. The test stopped there. |
| luna-figure | Pending | |
| luna-seated-skirt | Pending | |
| Lot 57 and V&V builds | Pending | Required for venue captures. |
| onfoot-stride-strip | Pending | Six samples per venue expected. |
| cast-perf | Pending | 120 s, phone profile, report only. |
| onfoot-talkwalk | Pending | Full assertions for both venues. |
| luna-build | Pending | On and off builds. |
| luna-menu | Pending | Both switch states. |
| luna-game-shoot | Pending | Capture. |
| luna-memory | Pending | |
| walk-light | Pending | |

The old walker test checks backward displacement under 3 cm only at 30 poses/s. At 42 m on High it checks the 5 poses/s cadence and distance. It does not enforce a 1 cm planted sole limit. Its crowd roster excludes Luna. Tests with passing exit codes can still leave visible motion issues.

All three stock Luna case runs exited 1. Node cannot resolve `../platform` imported by `src/ultra/bridge.ts` because the actual file is `src/platform.ts`. `tests/luna-on.mjs` is the supplied import hook for switch variants. It has no independent assertion. A separate diagnostic uses a process-local resolver for that exact import. It does not replace the stock results.

## Reproduce

From `top-speed-ultra`, use the same dependency lockfile and an installed Chromium matching Playwright. Supply a production HTML file built at the selected revision. The runner records its hash and checks it on resume. Keep the revision and label unchanged on each invocation. Use a fresh label for each later revision.

```sh
export LP_NUM_THREADS=1 GOMAXPROCS=1
nice -n 18 node tools/motion/baseline.mjs --prepare --game=dist/top-speed-ultra.html
node tools/motion/baseline.mjs --status
nice -n 18 node tools/motion/baseline.mjs --resume
nice -n 18 node tools/motion/baseline.mjs --diagnostic
```

`--prepare` both snapshots and runs. The suite continues past failures and returns nonzero when any selected check failed. After an interruption use `--resume`. Add `--retry` to repeat failed checks, preserving the first logs. For a committed candidate with a matching production build add `--label=after --rev=$(git rev-parse HEAD)` to every command. The literal `after` argument to the existing talkwalk test selects its full assertions for both revisions. The test's `before` argument skips checks.

Raw logs and exit codes stay in ignored `tests/out/motion/base`. Initial runs use `summary.txt`, later steps use individual JSON records. Capture files stay under the archived copy. The report-only checks also get independent checks for missing stride samples and missing frames or page errors. No current test threshold is changed.

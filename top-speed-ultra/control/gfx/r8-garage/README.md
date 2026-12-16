# Round 8C · Garage

## Review · Obsidian paint preview

The Founders Obsidian preview shows the selected paint on the Tempesta in all four corrected frames. Before the fix, the equipped pearl dominated both 375 px frames and the OC Vespera body replaced the Tempesta at 1440 px.

Each before/after pair uses the isolated showroom still renderer at 1.7 seconds into the wake pose, DPR 1, JPEG quality 80. The fixture bundled the Game.ts stage methods from `4ae534cf` and `3e8bd5ce` (before rebasing) with the production vehicle, paint and lighting code. Playwright Chromium ran with SwiftShader. The material identity and body check failed on 4/4 prior frames and passed on 4/4 corrected frames.

| Preset and width | Before | After | Equipped | Stage draws before → after | Stage triangles before → after |
| --- | --- | --- | --- | --- | --- |
| Retro Low 375 | [Before](before-low-375.jpg) | [After](after-low-375.jpg) | Aurora | 33 → 33 | 63,941 → 63,941 |
| Retro Low 1440 | [Before](before-low-1440.jpg) | [After](after-low-1440.jpg) | Vespera | 31 → 33 | 36,052 → 63,941 |
| Ultra 375 | [Before](before-ultra-375.jpg) | [After](after-ultra-375.jpg) | Aurora | 33 → 33 | 126,793 → 126,793 |
| Ultra 1440 | [Before](before-ultra-1440.jpg) | [After](after-ultra-1440.jpg) | Vespera | 31 → 33 | 41,716 → 126,793 |

The 16∶9 stage measures 375 × 211 in the 375 × 812 viewport and 1440 × 810 in the wide viewport. Ultra uses Standard. The larger counts at 1440 reflect restoring the original Tempesta mesh to the generic preview. These counts describe the isolated stage only. Driving performance and device thermals remain unmeasured here.

A separate combined Rewards and Garage check verified the chosen Obsidian paint, a free color and an explicit Midnight Chrome preview with Midnight Chrome, Vespera, custom plate and Prism equipped. The generic paid preview inherited neither the plate nor Prism.

The revised `tests/ultra-garage.mjs` passed 7/7 through the npm test runner.

## Earlier collection menu and vehicle checks

Rebuild the baseline and this branch separately with `npm run build`. Copy each `dist/top-speed-ultra.html` aside before rebuilding. From this branch, run the following with Playwright Chromium installed.

```sh
GAME_HTML=path/to/baseline.html node tests/ultra-garage-frames.mjs --before
GAME_HTML=path/to/garage.html node tests/ultra-garage-frames.mjs
node tests/ultra-garage.mjs
node tests/ultra-garage-render.mjs
node tests/crew-arrival.mjs
```

The baseline opens Garage → Paint & Wheels. The same path now opens Ultra collection, showing Aurora at 375 × 812 and OC Vespera at 1440 × 810. Low uses Retro and Ultra uses Standard. Both sets use reduced motion and the existing showroom renderer on a fresh profile. The measurements below compare the original menus. The four stored pairs above cover the paint fix. SwiftShader gives no iPhone timing or thermal result.

The renderer test writes extra inspection frames under `tests/out/r8-studio/`, including butterfly doors, both light signatures and the owner-only hover concepts. It compares panel materials on all six cars at both detail levels, plus seat, wheel and parked collision geometry on the Tempesta. The CPU test checks the same steering and brake inputs over 1,440 physics steps. The hover studies use a rolling road on the private stand. They never replace a drivable vehicle. Full inventory and the two-item collection grant require the Rewards branch.

The test starts in portrait and widens the same garage. The existing paint view stretches its cached portrait still on resize. Selecting Vespera sets the new canvas size. In the separate 640 × 360 High renderer test, Aurora on the Tempesta drew 33 calls and 126,793 triangles. Vespera drew 31 and 41,716, Monarch 20 and 21,742, Halo 20 and 23,098. Both private models stay behind the owner artifact and owner mode checks. Release builds disable them at compile time.

The two original frozen builds predate the rank icons, the return to Rewards and the subsequent upstream merge. Their owner artifacts measured 14,211,718 and 14,255,017 bytes (+43,299). The geometry and physics tests passed 5/5 and Crew Arrival passed 4/4.

Both frozen menu runs passed. The menu captures also used JPEG quality 80. Each preview used 31 draw calls. Triangle counts describe the garage render only.

| Preset and width | Stock Rossini GT | New preview | Preview triangles |
| --- | ---: | --- | ---: |
| Retro 375 | 62,072 | GT with Aurora | 62,072 |
| Retro 1440 | 62,072 | OC Vespera | 36,052 |
| Ultra 375 | 124,554 | GT with Aurora | 124,554 |
| Ultra 1440 | 124,554 | OC Vespera | 41,716 |

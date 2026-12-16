# 8B · Wardrobe

Open Character → Wardrobe. Try a set, switch between pieces, or restore Default. Black Crown has one unlock. The original internal character ids map to Jordy (Classic) and Jessica (Muse) on screen. Both fits mix independently. Chadaline remains a retired rig and is covered by the mesh test without adding a pack entitlement.

The two original GLBs are fitted to head sockets. Their vertices join the same skinned draw as the face and garments. The free ribbon ends and optional handbag are confined to the private preview. First-person and venue game cameras suppress the signature prop. Seated third-person views retain the fixed crown or bow. In the turntable the system reduced-motion preference stops idle motion and skips the reveal.

## Review · Black Crown Muse with reduced motion

With motion reduced, Jessica now keeps the handbag in the preview. In this Wardrobe-only build, the locked outfit says “Not owned yet” in place of an unverified price of 500 Style Credits. With Rewards present, Wardrobe reads the live offer.

| Preset | Viewport | Before | After | Turntable triangles |
| --- | --- | --- | --- | ---: |
| Retro Low | 375 × 812 | [Before](low-375-before.jpg) | [After](low-375-after.jpg) | 22,528 → 23,176 |
| Retro Low | 1440 × 810 | [Before](low-1440-before.jpg) | [After](low-1440-after.jpg) | 22,528 → 23,176 |
| Ultra | 375 × 812 | [Before](ultra-375-before.jpg) | [After](ultra-375-after.jpg) | 22,528 → 23,176 |
| Ultra | 1440 × 810 | [Before](ultra-1440-before.jpg) | [After](ultra-1440-after.jpg) | 22,528 → 23,176 |

The four pairs use the isolated CastPicker before review (`bb95dced`) and after the fix (`8ffef2cb`, before rebasing). Each frozen page opens the locked Muse set at LOD 0. The camera holds 0.21 radians. Headless Playwright Chromium used SwiftShader and JPEG quality 80. The test checked the preset and hint on each page, then captured the two sizes. At a given size, both presets produced identical JPEGs. CastPicker chooses turntable quality by pointer type, independently of the road preset. The 648 added triangles restore the missing accessory on this private turntable.

The revised `tests/wardrobe.mjs` also passed the live catalog, legacy Classic, seated headwear and reduced-motion checks. One hundred unrelated ledger updates caused zero wardrobe reads or driver refits. Changes to fit or ownership still updated the driver. The wallet and menu tests passed.

## Checks

- The owner package `node verify.mjs` passed 56/56. The six ids, eight rigs and fitted panel names match the supplied wardrobe configuration. Both supplied GLBs and all four rank badges embed once each in the single HTML. No package directories ship in the game.
- `node tests/wardrobe.mjs` resolved all 4,608 legal slot combinations across eight rigs and tested 56 complete outfits at each of three LODs. 168 meshes retained face decals, finite vertices and animation transforms, with one draw per mesh. Maximum preview triangles were 26,704 / 12,720 / 2,168 at LOD 0 / 1 / 2, under the existing 90,000 / 14,000 / 2,500 caps. The first fit exceeded both coarse budgets (14,544 / 9,796). Reusing the pin’s back faces and collapsing subpixel bevels in the far mesh paid that back. Ownership loss, invalid slots, stale approval, failed storage writes, migration of Classic and reveal timing also passed.
- `node tests/wardrobe-wallet.mjs <8A src/ultra directory>` passed with the 8A test wallet and two in-memory account fixtures. The ledger holds the lead outfit id. Each account’s per-rig mix and fit are saved locally. A fresh device can restore the lead set only. A ledger without fit metadata restores Classic, including on Jessica.
- `node tests/wardrobe-menu.mjs` passed for all six active outfit cards. Common, Rare, Epic and Ultra have distinct emblems and a text label on selection. Neither project has a tier. A preview returns to the same Rewards tab, selection and scroll position once.
- `npm run typecheck` passed before the badge update. The final `npm run build` passed, including game type checking. The single-file artifact measures 14,435,988 bytes. Vite reported its large-chunk warning.
- On the wardrobe build before the final lens and badge edits, `npm test -- --only=phone --check='phone 393 × 852 @3'` passed 2/2. Estimated Retro Low was 98.3 MB at first, 97.4 and 95.4 MB on return. Ultra switch peaks were 269.7 and 270 MB.
- The frozen baseline `npm test -- --only=cast,cast-pack` passed all 12 cast checks, including legacy selection, reload, the picker at 390×844 and the DPR 3 face check. At the time of review the baseline pack group had three passes and a 240-second timeout waiting for navigation after clicking More. The group was still running.
- Three existing CPU tests initially exited 1 on the new GLBs. Adding only the esbuild data-URL loader fixed all three. `onfoot-booths.mjs` passed 28 cycles and all seven waiting poses, `onfoot-walkers.mjs` passed 10 checks and `venue-batches.mjs` passed 7/7 with no skips. Also passed `sportsbar-games` (15), `chat-replies` (15), `sportsbar-social` (36), `sportsbar-crowd` (17), `sportsbar-sim` (32) and `social-data`.

## Earlier full-game picker measurements

Use `GAME_HTML=<frozen>/top-speed-ultra.html node tests/wardrobe-stage.mjs --live` and add `--before` for the baseline. The individual paths are `--retro` and `--switch-ultra`. The camera holds 0.21 radians at LOD 0. Dimensions are 375×812 and 1440×810 with JPEG quality 80. The freeway animation behind the sheet pauses for capture. Chromium SwiftShader here is a visual check only. No iPhone, heat or frame-rate measurement is implied.

Retro uses Jordy with reduced motion. Ultra uses Jessica with the animated reveal. The first pair exposed clipped shoe tips on the old picker camera. Fitted previews now frame the actual body from soles to headwear. Gameplay and the stock picker keep their original cameras.

Both baseline pairs passed. Cold Ultra did not reach the menu within 300 seconds on this shared software renderer. The `--switch-ultra` retry passed using the game’s live Settings path and checking the preset in the game and in the save.

At both 375 and 1440 px the original Retro picker drew 16,324 triangles and Classic drew 24,040. The original Ultra picker drew 14,760 triangles and Muse drew 23,176. Only the four review pairs above are stored here.

All four final previews showed zero horizontal overflow and minimum button height of 44 px. The original picker measured 46 px. The triangle increases include the supplied headwear on the private turntable.

The final `--live` test exited 0 for both presets. It verified locked previews, rank labels, owned equip, mixing opposite fits, removing shoes, cancelling and restoring Default, with no page errors.

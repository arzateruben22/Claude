# 8B · Wardrobe

Open Character → Wardrobe. Try a set, switch between pieces, or restore Default. Black Crown has one unlock. The original internal character ids map to Jordy (Classic) and Jessica (Muse) on screen. Both fits mix independently. Chadaline remains a retired rig and is covered by the mesh test without adding a pack entitlement.

The two original GLBs are fitted to head sockets. Their vertices join the same skinned draw as the face and garments. The free ribbon ends and optional handbag are confined to the private preview. First-person and venue game cameras suppress the signature prop. Seated third-person views retain the fixed crown or bow. In the turntable the system reduced-motion preference stops idle motion and skips the reveal.

## Checks

- The owner package `node verify.mjs` passed 56/56. The six ids, eight rigs and fitted panel names match the supplied wardrobe configuration. Both supplied GLBs and all four rank badges embed once each in the single HTML. No package directories ship in the game.
- `node tests/wardrobe.mjs` resolved all 4,608 legal slot combinations across eight rigs and tested 56 complete outfits at each of three LODs. 168 meshes retained face decals, finite vertices and animation transforms, with one draw per mesh. Maximum preview triangles were 26,704 / 12,720 / 2,168 at LOD 0 / 1 / 2, under the existing 90,000 / 14,000 / 2,500 caps. The first fit exceeded both coarse budgets (14,544 / 9,796). Reusing the pin’s back faces and collapsing subpixel bevels in the far mesh paid that back. Ownership loss, invalid slots, stale approval, failed storage writes, migration of Classic and reveal timing also passed.
- `node tests/wardrobe-wallet.mjs <8A src/ultra directory>` passed with the 8A test wallet and two in-memory account fixtures. The ledger holds the lead outfit id. Each account’s per-rig mix and fit are saved locally. A fresh device can restore the lead set only. A ledger without fit metadata restores Classic, including on Jessica.
- `node tests/wardrobe-menu.mjs` passed for all six active outfit cards. Common, Rare, Epic and Ultra have distinct emblems and a text label on selection. Neither project has a tier. A preview returns to the same Rewards tab, selection and scroll position once.
- `npm run typecheck` passed before the badge update. The final `npm run build` passed, including game type checking. The single-file artifact measures 14,435,988 bytes. Vite reported its large-chunk warning.
- On the wardrobe build before the final lens and badge edits, `npm test -- --only=phone --check='phone 393 × 852 @3'` passed 2/2. Estimated Retro Low was 98.3 MB at first, 97.4 and 95.4 MB on return. Ultra switch peaks were 269.7 and 270 MB.
- The frozen baseline `npm test -- --only=cast,cast-pack` passed all 12 cast checks, including legacy selection, reload, the picker at 390×844 and the DPR 3 face check. The pack groups were still in progress.
- Three existing CPU tests initially exited 1 on the new GLBs. Adding only the esbuild data-URL loader fixed all three. `onfoot-booths.mjs` passed 28 cycles and all seven waiting poses, `onfoot-walkers.mjs` passed 10 checks and `venue-batches.mjs` passed 7/7 with no skips. Also passed `sportsbar-games` (15), `chat-replies` (15), `sportsbar-social` (36), `sportsbar-crowd` (17), `sportsbar-sim` (32) and `social-data`.

## Camera proof

Use `GAME_HTML=<frozen>/top-speed-ultra.html node tests/wardrobe-stage.mjs --live` and add `--before` for the baseline. The individual paths are `--retro` and `--switch-ultra`. The camera holds 0.21 radians at LOD 0. Dimensions are 375×812 and 1440×810 with JPEG quality 80. The freeway animation behind the sheet pauses for capture. Chromium SwiftShader here is a visual check only. No iPhone, heat or frame-rate measurement is implied.

Retro uses Jordy with reduced motion. Ultra uses Jessica with the animated reveal. The first pair exposed clipped shoe tips on the old picker camera. Fitted previews now frame the actual body from soles to headwear. Gameplay and the stock picker keep their original cameras.

Both baseline pairs passed. Cold Ultra did not reach the menu within 300 seconds on this shared software renderer. The `--switch-ultra` retry passed using the game’s live Settings path and checking the preset in the game and in the save.

| Preset | Width | Before | After | Turntable triangles |
| --- | ---: | --- | --- | ---: |
| Retro | 375 | [Original](low-375-before.jpg) | [Classic](low-375-after.jpg) | 16,324 → 24,040 |
| Retro | 1440 | [Original](low-1440-before.jpg) | [Classic](low-1440-after.jpg) | 16,324 → 24,040 |
| Ultra | 375 | [Original](ultra-375-before.jpg) | [Muse](ultra-375-after.jpg) | 14,760 → 23,176 |
| Ultra | 1440 | [Original](ultra-1440-before.jpg) | [Muse](ultra-1440-after.jpg) | 14,760 → 23,176 |

All four final previews showed zero horizontal overflow and minimum button height of 44 px. The original picker measured 46 px. The triangle increases include the supplied headwear on the private turntable.

The final `--live` test exited 0 for both presets. It verified locked previews, rank labels, owned equip, mixing opposite fits, removing shoes, cancelling and restoring Default, with no page errors.

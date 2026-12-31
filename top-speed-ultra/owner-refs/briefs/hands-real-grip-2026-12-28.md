# Hands like the owner's picture (2026-12-28, ~9:55 AM PT)

Owner: "Hands should look like this". Target: `owner-refs/images/hands-target-2026-12-28/all-hands-target.png`. What the game draws now, the same
framing: `owner-refs/images/chatgpt-refs-2026-12-28/ALL-HANDS-reference.png`. Shoot the same sheet with `tools/hands-sheet.mjs`.

**A. The grip and the shape** (helper 3). `src/preview/hands-wheel.ts` (HOLD, ON_RIM, GripSpec), `hands-sdf.ts`, `src/onfoot/blocky/cast-hands.ts`, `tools/wheel-hands/`.
- Today the thumb lies up along the rim toward twelve and the fingers go thin and long. In the target the hand closes on the rim at ten and two
  like a fist: the thumb hooks round the rim's inner side and points in and a little down, resting on the spoke's side; the four fingers wrap the outside with
  the knuckles showing near the top; the back of the hand faces the driver, broad, with the wrist straight into the forearm.
- This replaces the older rule that both thumbs lie along the near face (comments in hands.ts and hands-wheel.ts say so; correct them).
- Broader palms for the men, slimmer for the women, each person's own build kept. Knuckles, tendons and the thumb's muscle read from the seat.
- It must hold on every rim (shared, scarlatta, thin, halo), at full lock, and in the abilities' gestures.

**B. The skin, sleeves and watches** (helper 4). `src/preview/hands-skin.ts`, `hands-nails.ts`, `hands-acc.ts`, `src/onfoot/blocky/watch.ts`.
- Skin: creases over the finger joints and knuckles, fine pores, soft veins and tendons on the men, light arm hair on Chad, Jordy and Danny,
  redder knuckles and fingertips, a soft shine on Tyrone's skin, natural nails. No plastic, no even orange.
- Sleeves: a woven suit cloth with a shirt cuff (Chad), fine knit (Chadaline, Jessica), rib knit (Leila), Luna's lace as now.
- Watches like real ones: no brand, no maker's design (CLAUDE.md). Chad keeps his diamond watch (owner, 2026-12-23), made finer.

Both: Low (Retro) must still look right and cost no more; no more draw calls; report frame cost and file size. The Ultra graphics upgrade stays
paused: this is the hands only. **First look before more is spent:** the sheet for Chad, Tyrone and Kate, then the owner says yes, then all nine and all cars.
Branches: A `claude/hands-grip-2026-12-28`, B `claude/hands-skin-2026-12-28`, both from `origin/claude/pursuit-one`; if your chat may not push a new branch, use your own.
Tests at the end: `wheel-hands`, `cockpit-reach`, `cockpit-turns`, `cockpit-visibility --turn`, `night-hands`, `hands-cover`, `hand-dots`, `halo-cockpit`, `vespera-cockpit`. No limit loosened.

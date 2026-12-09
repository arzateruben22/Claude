# Brief: the cars and cabins at night, after freeway pass 4 (2026-12-07 ~8:50 AM PT)

Item 4 of `cars-graphics-pass-2026-12-07.md`. The owner's standing word: "keep rendering freeway graphics and car graphics
both outside and inside" and "Keep rendering graphics". Freeway pass 4 (merged 56328819) took the environment map's tan
ground away at night and put street-lamp glints in its sky, so everything lit from below by that tan is darker now.

Start from `claude/pursuit-one` at 269f77eb or later (preview version 25). Method: `owner-refs/briefs/graphics-passes-2026-12-01.md`.
Retro Low first, then Ultra; phone 390 x 844 and 844 x 390, DPR 2; at night first, then check sunset and day haven't
moved. The six cars: Rossini GT, Folata, Tempesta, Vela E, OC Hypercar, Rovente. The "before" for this pass is the car
pass's `control/gfx/cars-pass-2026-12-07/4-night-sunset-as-it-stands.jpg` and freeway pass 4's night pairs
(`control/gfx/freeway-pass4/pair-1-env-night-*`).

The recheck list (the car pass README's section 4), worst first after your own look:
1. **The cabins at night on Ultra** now read darker (freeway pass 4 measured the headliner 21,18,14 -> black, the
   wheel's lower rim 9 -> 5). The dash's shapes, the pillars and the arms should still read; the gauges and screens are
   lit. A cabin's own faint light (an ambient strip, the screens' spill) is in scope; a new render pass is not.
2. **The paint from the chase camera at night**: dark paints (the Folata's blue, the GT's red) keeping their shape;
   the Rovente's rear diffuser went dark.
3. **The OC Hypercar's hood from the seat at night**: the cowl term (`car-mats.ts` `paintFinish.cowl`) may now make the
   deck too dark against the road; ease `cowl[2]` if so. **Don't change `paintFinish.hood`**: the owner is deciding the
   hood's seat-versus-garage balance (progress log, ~8:45 AM entry).
4. **Retro's chrome band** (`style.ts` `RETRO_CHROME`, `uRetroSky` / `uRetroGround`) on trim and the Rovente's bronze.

Not this pass (another pass or the owner owns it): Retro's headlight pool and the beams' ~4.5 m reach (freeway pass 5
and the owner's decision), the night sky and mountains (freeway pass 5), the Folata's lower spoke (the owner's), the seat
camera's position (the owner's).

Rules: our own brands only; don't change how any car drives; the store's cars and paints stay as sold; don't change the
freeway, the menu, the garage stage's layout or the people. The outside hood stays as the garage shows it.

Proof: before/after pairs from the same camera with each frame's draw calls and triangles; `--only=boot,render,scarlatta`
and `phone "--check=hood from the seat|sleeves|forearms|steering wheel centre"` on the start and final builds; notes in
`control/gfx/cars-night-2026-12-07/`.

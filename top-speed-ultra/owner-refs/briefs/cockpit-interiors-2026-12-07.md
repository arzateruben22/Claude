# Brief: the cockpit interiors, the dashboard included (owner, 2026-12-07 ~12:50 PM PT)

The owner: "And use fable to optimize graphics for the cockpit interior including the dashboard". With the standing
direction of ~11:35 AM: "Keep rendering to make the game look as realistic as possible". Top-model pass.

Start from `claude/pursuit-one` at ed3323b8 or later (live v46). Branch `claude/cockpit-interiors`. Read
`PROJECT_OC_STYLE_GUIDE.md` and the owner's cockpit references and decisions first (`owner-refs/images/` for the seat
and cockpit topics, `owner-refs/DECISIONS.md`, the briefs `hypercar-hood-seat-2026-12-03.md`,
`cars-graphics-pass-2026-12-07.md`). Earlier notes: `control/gfx/cars-pass-2026-12-07/README.md` (its cabin audit),
`control/gfx/cars-night-2026-12-07/README.md` (the display light; what is left: footwells, under the wheel, the Vela E).

## What "the interior" is
From the driver's seat, for all six cars (Folata, Rossini GT, Vela E, Tempesta, Rovente, OC Hypercar): the dashboard
and its top, the instrument cluster and every screen (their graphics, legibility at phone size, glow, glass), the
steering wheel and its controls, the centre console, vents, switchgear, the door cards, the pillars, headliner and
mirrors, the seats where they show, the windscreen and side glass (tint, reflections of the dash, dirt-free clarity),
and how the cabin is lit: by the sun through the glass by day, by sunset light, by the displays and street lamps at night.

## Phase 1: the audit (no code)
Every cabin from the seat, wheel straight and turned, Ultra first (realism), then Retro Low (fix what is broken, keep it
stylized); phone 390 x 844 and 844 x 390 at DPR 2; day, sunset, night. Rank what reads least real, worst first, with
the frame. Push `control/gfx/cockpit-interiors-2026-12-07/AUDIT.md` before any code.

## Phase 2: the fixes, from the top
Realism first on Ultra and the standard looks: materials that read as what they are (leather grain, stitched seams,
Alcantara, carbon weave, brushed and polished metal, soft-touch plastic, piano black, glass), believable contact
shadows and occlusion where parts meet, sunlight and shadow moving across the dash with the car's heading, gauges and
screens with crisp, readable, well-designed graphics (our own designs), glass that reflects a little of the dash top.
Geometry where a flat block stands for a part that should have shape (the car pass noted the Folata's lower spoke: the
owner's call is to keep the wheel's design and give the spoke a little detail).

## Limits
- The owner's decisions stand: the seat camera's position; the blocky driving hands (`src/onfoot/blocky/arms.ts`) as
  they are; the hypercar's hood (`paintFinish.hood`, `cowl`) as merged; each wheel's design kept (detail may be added).
- Another top-model pass runs at the same time on `claude/max-graphics`: the freeway network and the cars' exteriors.
  It leaves the cabins to this pass; this pass leaves the exteriors, the freeway, the environment and `style.ts`'s
  shared lighting to it. If a cabin fix needs a shared file, make the smallest edit and note it for the merge.
- Phones first: draw calls and triangles from the seat stay level on Retro Low; on Ultra a rise must be small, measured
  and worth it. No new render pass. The single-file build stays.
- Our own brands only (no real carmaker's logos, gauge faces or screen designs); no car drives differently; the store's
  cars, paints and wheels as sold; the HUD, the menu, the garage's layout and the people untouched.
- Never invent results; a change that doesn't read better in the frames is dropped.

## Proof
Before/after pairs from the same seat camera with each frame's draw calls and triangles; tests on the start and final
builds from frozen copies: `--only=boot,render,scarlatta,cast-seat,cast-seat-phone` and
`--only=phone "--check=hood from the seat|sleeves|forearms|steering wheel centre"`; a check for anything new; notes in
`control/gfx/cockpit-interiors-2026-12-07/`; a progress log entry; the next pass's list, ranked.

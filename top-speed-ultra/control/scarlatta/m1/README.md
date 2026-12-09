# Rossini Scarlatta M1: the look on the shared hypercar geometry (2026-11-29, ~11 PM PT)

Branch `claude/scarlatta` (from the live `claude/tender-fermat-sk9rby`). Reference: `../owner-ref-2026-11-29/`.
Renders: `src/preview/test-car.ts` via `tools/preview-shoot.mjs`, with
`view=<hero|front|rear|side|top|wheel>&car=rossini-scarlatta&time=night&key=showroom&world=0&lit=1` at 1280×720.
They're saved here as JPEGs; `m1_compare.jpg` puts the reference panel beside each render.

## What M1 is

- **`src/preview/car-shape.ts`:**
  - `CarId` gains `'rossini-scarlatta'`, and `SHAPES` gains `SCARLATTA`. It isn't in `CAR_IDS`, so it stays out of
    the garage lineup until the pack ships it as a store car.
  - `SCARLATTA` takes the OC Hypercar's mid-engine geometry: teardrop canopy, fender pods, face, blades, wing on
    swan necks, red tail bar.
  - Its own look:
    - candy red `0x9c0c1a` with a deep, glossy finish (metal 0.55, rough 0.16, env 1.45);
    - the gloss-black spine from the sheet's top view (bonnet centre, badge to cowl; behind the canopy to the tail),
      on top of the hypercar's two-tone masks;
    - warm gold accent strips (splitter, corners, sills, diffuser fins, wing plates);
    - chrome blade wheels with red calipers;
    - brand Rossini.
  - The headlamp blades keep the lamp material's ice white.
- **`src/preview/car.ts`:** the hypercar's paint path (masks, its own finish, flake) is also used for the
  Scarlatta. The flag was `brand === 'oc'` only, so the masks and finish were silently ignored. No other car is
  affected.

## Judged against the sheet

- **Matches:**
  - the deep candy red with strong clearcoat reflections;
  - the black spine on the bonnet and behind the canopy;
  - gold-lit edges on the splitter, sills and diffuser;
  - the red tail bar;
  - ice-white headlamp slashes;
  - swept chrome blade wheels with red calipers;
  - the layout (teardrop cabin, fender pods, wing on swan necks).
- **M2 (the Scarlatta's own surfacing; not built yet):**
  - the sheet's **twin rounded front intakes with curved gold-lit fins**, replacing the hypercar's vertical-fin face;
  - the **rear light arch** (curving down at both ends) and the **vertical gold diffuser fins**;
  - the **gold-lit side intake** fin stack;
  - **7-spoke turbine wheels** in polished chrome;
  - softer, curvier body sections (no hard creases);
  - the cabin: red/black trim with the luxury wheel (the cockpit's 'luxury' tier, owner 2026-11-24).
- **Owner question:** the sheet shows the owner's **three-point blade emblem** on the nose, tail and wheel hub. M1
  uses the Rossini "R" (brand rule: our own brands). Which should the Scarlatta carry?

## Not done yet

- The game entry (a store car in `src/game/cars.ts` outside the garage slots, the pack's entitlement, the 18+
  checkout) comes after the look is approved. Nothing is on sale.

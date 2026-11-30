# Scarlatta Crimson: a body of its own (M2a repair), WIP, not accepted (2026-11-30, ~1:15 AM PT)

The owner said on M2a: "It looks similar to our OC hypercar". That's true: M2a wore the hypercar's body (its bubble
canopy, fender humps and finned face) under the Crimson's paint, wheels and lamps.

## Done

- **Body:** now the Rossini Corsa's coupé, lower in the roof (−0.13 m at the crown) with the roof in paint (not
  carbon). Slim lamps, no fender vents.
- **Kept:** the big wing on two pylons (1.86 m span), twin centre tips, the Crimson's paint, bronze wheels, bronze
  pinstripes and the oval Y lamps.
- **Tuning:** a bigger side intake, a rounder tail and nose, fuller rear haunches.
- **Code:** `car-body.ts` has one shared `yLampPods` helper used by both tails (the hypercar's recessed tail and the
  GT/Corsa band tail). The GT and the Corsa build exactly as before; only a car with `yLamps` changes.
- **Renders:** `c2_*` (night showroom) and `c3_*` (day light, which shows the shape better). `c3_compare.jpg` sets
  the Crimson reference, the OC Hypercar and this car side by side.

## Judged

- It no longer reads as the OC Hypercar: coupé roof, no canopy bubble, no humps, no finned face.
- It does **not** read as the Crimson either. On the parametric body it looks like a boxy 1990s supercar:
  - flat slab sides;
  - the side intake a black rectangle (the parametric intake is a box cut);
  - a square nose and tail;
  - the candy paint flat pink in daylight.
- The Crimson's flowing, sculpted surfaces (domed front wings, a scooped side intake, round haunches) are beyond
  what the code-built car generator can make; every code-built car shares this slab look. It's the same ceiling the
  owner hit with the code-built people.

## Options (owner's call)

1. **A real 3D model:** recommended for Crimson-level looks. The OC Hypercar's GLB pipeline (Fable prompt H in
   PROJECT_OC_HANDOFF.md) generalises to any car. A free TRELLIS model from the Crimson pages (the owner runs it, as
   for the hypercar), cleaned up and reshaped away from the production car, then rigged (wheels, steering, butterfly
   doors on pivots) and loaded behind a flag.
2. **Keep tuning the code-built shape:** hours of parameter work for limited gains; it will still look code-built.
3. **Go back to M2a:** the hypercar body with the Crimson identity, the closest to "premium" today, but it resembles
   the OC Hypercar.

# Freeway graphics, pass 3 (2026-12-02) — working notes, in progress

Owner: "okay keep rednderign freeway graphics and cars, etc." Branch `claude/freeway-gfx-3`, cut from
`claude/pursuit-one` at `1dbb18d`. Cars (bodies, paint, the player's car, the garage), the people and the sports bar
are another agent's this pass: not touched here.

The list, in order: pass 2's "looks worse" and "left" items, then an audit on a phone.

1. Ultra at sunset: the far range near black; trace why Ultra's range is much darker than standard Low by day.
2. The street lamps' flare reads like a flat disc at middle distance on Retro Low.
3. Retro Low at night darker past 14 m, the road too: lift the road and lane marks, not the unlit trucks and houses.
4. The lamp glow mesh draws in two passes: `forceSinglePass` if the picture is the same.
5. Ultra's houses at night still read bright.
6. Audit on a phone (390 x 844, 844 x 390, Retro Low first): roadside, interchanges and ramps, traffic cars on the
   road (their models only), signs' text, weather.

Scripts: `scripts/` (pass 2's `lib.mjs`, `shoot.mjs`, `sheet.py`, same cameras; output under `tests/out/gfx3`).
"Before" is the build at `1dbb18d`, built once and frozen.

## Log

- (start) starting build frozen; Ultra range diagnostic running (GTAO / bloom / grade toggled on one frame).

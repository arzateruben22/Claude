# The blocky cast (2026-12-06/07): working notes

Brief: `owner-refs/briefs/blocky-cast-build-2026-12-06.md`. Refs: `owner-refs/images/blocky-cast-2026-12-06/` (the
owner's eight sheets and seven face decals). Branch `claude/blocky-cast`. In progress; this file is rewritten at the end.

## State

- Built: `src/onfoot/blocky/` (geo, faces, spec, figure, person, index). `people/index.ts` `buildPerson` hands every
  cast member (`cast:<id>` options) to `buildBlocky`; the realistic builder stays (`buildRealistic`).
- Faces: the owner's decals as textures (`src/onfoot/blocky/decals/*.webp`, 512 px wide, 187 KB), Mateo's drawn in code.
- Smoke test: the bar page at 390x844, Low, Sat 13:00 as Kate: 42 people, all from the eight, no page errors.
- Baseline (start build 2a437413): cast groups 33/33; s4 budgets low,hd 15/16 (hd overhead 390x844 already over).

## Next

Tests (castBudget's face check), portraits, the venue frames, the suite runs, the README proper; then the blocky hands.

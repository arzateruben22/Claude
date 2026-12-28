# The ground colour jump at Get out and Drive on (2026-12-27)

**What it was.** Not the ground, the light or the swap. On its way from the seat to the swap the eye passed through the
car's rear pillar: up to 17 cm behind the doorway's rear edge, depending on the car. On the red
Rossini GT the paint filled about a quarter of the picture for a few frames, each way. A player would see it.

**The repair** (cc860d2f): the eye keeps 2 to 10 cm ahead of that edge, measured from each car's own door outline, and
comes back to the same swap at the same time (`CabinStep.ts`, one getter in `PlayerCar.ts`, one line in `Game.ts`).

**Pictures.** `1`: the GT, out before and after, back before and after. `2`: the OC Hypercar before and after, the
Vespera before and after. `3`: after, Ultra by day (GT, OC Hypercar), Ultra at night, Retro at night. Ultra is sold separately.

| `tests/anaheim-park.mjs`, colour jump (limit 36), three venues out/back | before (v117-rc-a) | after |
|---|---|---|
| Retro, day | 12.8 20.1 **43.6 40.7** 32.7 **45.3** | 3.3 2.9 1.1 2.9 1.0 3.1 |
| High, day | 1.5 1.4 2.8 4.9 4.4 15.6 | 1.5 1.4 2.4 2.5 1.6 2.5 |
| Ultra, day | 1.5 2.0 3.5 4.2 4.0 14.5 | 1.5 2.6 1.2 3.4 1.2 2.1 |

**The checks after that line** now run. The test as a whole still does not pass on this machine, for its timing checks:
- Retro, on its own: script per tick passes (208 ms at most, limit 250). The raw display gap does not (2.2 s at most; 2.4 s
  before). Over 90 % of each gap is the test reading its own pixels back from a software GPU, as its header warns.
- Ultra and High: a tick's script is over 250 ms in every run, before and after alike (7 to 9 s on the first way out in most Ultra runs).

**Also run:** cabin-step 30 of 30 (12 new, all 12 fail on the old code); transitions, getout-abort, getout-arms (six
cars), getout-doors (GT, OC Hypercar, Folata, Vespera; the Hypercar's script tick was 255 ms with three jobs running and passes on
its own). GPU memory at its peak is the same before and after: Ultra 286.7 / 239.4 / 235.0 MB, Retro 142.9 / 140.2 / 139.6 MB.

**A second fault, found on the way** (6875feec): v117-rc-b's folding Park key lost a tap that landed just as its words folded.
Ultra runs waited at Park in 6 of 11; after the repair 0 of 6. New check in `tests/hud-map.mjs`.

**Not checked:** a real phone; the phone on its side; reduced motion; the colour figure at night (night was judged from films).

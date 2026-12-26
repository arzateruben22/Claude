# Rovente | rear design and butterfly doors

[Original and rough pass](pilot.jpg) · [Owner reference beside the game](comparison.jpg)

The first sheet shows the original car above the rough model. The second compares the car in the supplied reference with the actual procedural model on a neutral stage, by day and at night. The comparison crop stays outside the game. The camera is approximate. The game retains the existing wheelbase, nose, mirrors and factory crimson. Reflections are softer and the paint is darker than in the artwork.

The new rear rolls the deck and hips around six recessed directional lamps. Braking brightens them, amber follows the arrowheads and reverse turns the stems white. Two high hexagonal outlets sit over honeycomb. Four pools of light fall between the three carbon fins at night. There is no wing or cross-car light bar.

Use **Garage → Rovente → Open doors** on the live card, even before ownership. **Close doors** brings both mirrors and vent panels back into place. Getting out while playing still uses only the driver’s side. The door timeline, handling, price and collision model are unchanged.

## Reproduce

Run from the game directory. The before source and production HTML are frozen at `1837d9e9`. The phone comparisons use Playwright and SwiftShader at 390 × 844. They are software renders. No physical phone was tested.

```sh
node control/rovente-back-2026-12-26/studio.mjs path/to/original/top-speed-ultra base full
node control/rovente-back-2026-12-26/studio.mjs . new full
node control/rovente-back-2026-12-26/studio.mjs . new hero
node control/rovente-back-2026-12-26/drive.mjs base path/to/original/top-speed-ultra.html
node control/rovente-back-2026-12-26/drive.mjs new dist/top-speed-ultra.html
node tests/rovente-doors.mjs dist/top-speed-ultra.html
node tests/rovente-isolation.mjs 1837d9e9
```

## Verification in progress

The baseline passed TypeScript, the production build and 4,222 dynamics checks. The first revised production build passed. Comparison runs are in progress.

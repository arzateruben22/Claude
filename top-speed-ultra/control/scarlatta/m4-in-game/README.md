# Rossini Scarlatta M4: in the game, as the Chad & Chadaline pack's car (2026-12-01, ~4:45 AM PT)

Branch `claude/scarlatta-sheet` (on `claude/pursuit-one` 14688e2). Not pushed, not published.

The owner, 2026-12-01: the store is three items, and "the chad package ... has the Scarletta car too". Brief:
`owner-refs/briefs/brief-scarlatta.md` steps 1, 5 and 6.

## What a player sees

**Locked (everyone, today).** The garage's Vehicles carousel has a sixth card, the Rossini Scarlatta on the showroom
stage. Lock chip "Chad & Chadaline Pack · 18+", a bronze "Pack car" chip, the Corsa's own figures (819 hp, 3.1 s,
232 mph, 1,410 kg), and "Locked: comes with the Chad & Chadaline Pack ($22.22, 18+) · coming soon". No Drive
button. Under it: "Not on sale yet: nothing can be bought." (`p4-garage-locked`)

**Test build.** The same card carries "TEST: try the pack", the switch the character picker already has
(`Settings.packTest`): one switch opens the car and the two characters. The card then shows Drive and
"Pack car · TEST" (`p4-garage-unlocked`). It is not a purchase: no store item is added. "TEST: lock the pack again"
takes the car back out of the garage, and the first car you own drives.

**Owner mode** drives it like every other car, without the switch, and leaves the saved garage alone.

**Driving it.** Its own body, wheel and cabin; the hands hold its rim's grips (`p4-seat-day`, `p4-chase-day`). No
THRUST key and no Ground Lock. Its cluster reads SCARLATTA; its console reads ROSSINI. In the seat the HUD keeps its
own speed readout, because the wheel's carbon bar crosses the cluster's speed from the driver's eye.

## The tune: the Corsa's, in every mode

`src/game/cars.ts` builds its row from the Rossini Corsa's row, so the two cannot drift apart: no `race` tune, no
ability. Measured in the game, the car alone on the road:

| | 0-60 | 0-100 | after 40 s flat out |
| --- | --- | --- | --- |
| Corsa, Free Drive | 3.2417 s | 5.6583 s | 229.211 mph |
| Scarlatta, Free Drive | 3.2417 s | 5.6583 s | 229.211 mph |
| Corsa, Pursuit | 3.2417 s | 5.6583 s | 229.211 mph |
| Scarlatta, Pursuit | 3.2417 s | 5.6583 s | 229.211 mph |

**Left out on purpose:** the brief's step 6 asks for the OC Hypercar's level in Free Drive. That would be a second
paid car with a power advantage (CLAUDE.md "Never sell power"; the hypercar is the owner's one exception). That is
the owner's call, so it is not built.

It also keeps the Corsa's collision box, although its shell is 6 cm longer at each end and 3 cm wider each side, so
nothing about a run differs between the two.

## The lock (`src/game/castPack.ts`, `Game.syncStoreCars`)

One rule, next to the characters': the store's grant `cast-pack-duo-scarlatta` (nothing sells it today), or in a
test-mode build the TEST switch. While either holds the car is in the garage, outside the slot count, never sold
back, the way the Founder Edition's grant works (`profile.setStoreCars`). When neither holds it leaves. A save that
claims the car without either does not survive a boot.

## The store data

- `catalog.json`: the pack is still `available: false`. Its card now reads "Coming soon. Not on sale yet. The
  Rossini Scarlatta is in the garage to see, locked, while it is finished. No pre-orders." (`p4-store-pack`)
- `cosmetics.json` `cast-pack-duo-scarlatta`: says what is built and what is needed before a sale. Its status stays
  `build`, so the server's copy still reports the pack as not ready to sell.
- **A decision for the owner.** The catalog checker has a rule: a sku that grants a store car (an entitlement with a
  `vehicle` field) must be numbered and sold in the founder window. It was written for the Founder Edition. The pack
  is neither, so declaring `vehicle` would fail `store:check`. I did not loosen the rule: the entry carries no
  `vehicle` field, and the car is tied to its grant in `castPack.ts` instead. Before the pack is sold someone must
  decide whether that rule gets a pack exception.

## Checks

| Check | Result |
| --- | --- |
| `npx tsc --noEmit`, both configs | clean |
| `npm run build` | passes; one `data-build="owner-test"` |
| `npm run store:check` | passes: 24 skus, 13 available, 3 listed, 52 entitlements; server copy in sync |
| `npm test -- --only=boot,scarlatta,progression,store,cast-pack` | 73/73 |
| `npm test -- --only=phone --check=garage` | 2/2 |
| `npm test -- --only=economy-garage,economy-phone,store-founders,store-live` | 24/24 |
| The other five cars' bodies and cockpits, both qualities, and the shared display pictures | 20 fingerprints and the pictures identical to before pass 3 |

New group `scarlatta` (9 checks and the two page-error checks, 11 lines, phone context): the five other cars' ids, names, machines, paints and wheels
unchanged; the store's pack card; locked in the garage and not drivable; the TEST switch unlocks it, outside the slot
count, with no store item; locking again and a forged save; owner mode; a Free Drive covering 1,104 m in 30 s; no
Thrust or Ground Lock on the HUD or the cluster; its own wheel, cabin and hands' grip in the seat; the numbers above.

**Two existing checks were changed, neither loosened.** Both counted or described the garage's cards as five:
- "owner mode: every car drivable from the garage": 5 cards is now 6, with the Scarlatta named as the sixth.
- "garage: the Vehicles carousel": a locked car's chip had to be miles or Founders' Road; the Scarlatta's must now be
  exactly "Chad & Chadaline Pack · 18+".

One game hook changed for the same reason: `Game.founder.ledCars` now lists the cars whose LED strips are Founder
Ice, not every car with LED strips (the Scarlatta's are its own gold), so the Founder Edition check still means what
it says.

## Left before the pack could go on sale

1. The owner's butterfly doors, and the Red Shift skill. Neither is built.
2. An 18+ age check at checkout. The store's rule today is 13+ with a guardian's OK.
3. The catalog checker's numbered-car rule, above.
4. On foot (Lot 57 and the bar) your parked Scarlatta is drawn as a Rossini GT: `src/onfoot` lists five car ids and
   was not to be edited here.
5. The owner's decision on the Free Drive tune, above.
6. The emblem: still the Rossini blade as a placeholder, until the owner picks.
7. The characters' names are still working names.
8. The cabin is the hypercar's layout in this car's trim; the roof is not set forward (pass 3).

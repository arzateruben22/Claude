# OC Vespera

OC Vespera is a distinct two-seat Ultra car design. Its model uses the existing gameplay-earned car's simulation. This folder provides the style rules and reveal timing. It contains no meshes or live integration.

## Permanent collection milestone

1. After a trusted case grant or Style Credit redemption, call `vesperaGrant(collection.owned, styleOwned)` with the updated collection and the separate permanent style inventory. Reconcile existing accounts on load. The Aurora wrap and Black Crown (legacy key `aurora_shift_set`) together qualify. Neither item is consumed.
2. If the result is `oc_vespera`, insert it once under a unique account and style key in the same transaction. Announce only a successful first insert. Preserve the unlock across rotations. No new case entry, odds change, purchase or duplicate award. Keep style IDs outside the case engine.
3. Bind one existing free, gameplay-earnable two-seat model as `donor` using its real catalog ID, seat count and eligibility. Supply its trusted `id`, `seats` and `gameplayEarnable`. Keep this route disabled until a compatible donor and a fitted model exist.

## Preview and equip

Resolve `vesperaLook(donor, request)` with server state. A private, parked `preview` in `private-garage` uses an isolated display copy. Never persist it. Recheck `equip` on the parked active car in `garage` with its exact `modelId`, trusted gameplay-earned `earnedModelIds` and `styleOwned`. Fail closed on null. A player can bank the style before earning the donor.

Only swap visible geometry. Keep the original vehicle ID, collision, steering, acceleration, seats, camera, earnings, eligibility, resale value and garage count unchanged. Preserve any previous wrap selection on removal. Use the standard donor appearance during competition. Test fit, seat and wheel locations, sightlines and lamp signals on the real car.

## Parked reveal

For each viewer, create `createVesperaReveal(look, scene)` once per deliberate private preview or accepted social arrival. Deduplicate event IDs in the host. Sample its returned function with monotonic elapsed milliseconds from the event start. See the test fixtures for all inputs.

Move a soft ruby highlight along two mirrored decorative strips from the center seam outward using `centerToEdge` and `intensity`. Keep ordinary lighting independent. Set `lampsClear` false if a brake, indicator, reverse light, hazard or other signal could conflict. Clear the overlay on null. Motion ends after 900 ms. Skip, reduced motion, unsafe scenes, movement and revoked social consent end the cue immediately. Never restart it on the same event.

Run `node --test vespera.test.mjs` from this directory.

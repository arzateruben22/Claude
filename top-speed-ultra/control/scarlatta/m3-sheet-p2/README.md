# Rossini Scarlatta M3, second pass: its own wheel and a wedge nose (2026-12-01, ~1:45 AM PT)

Branch `claude/scarlatta-sheet` (on `claude/pursuit-one` 6a826d4). Not pushed. Still a showroom shape: not in the
garage or the store.

The owner on the first pass: "Keep rendering the wheel to make it look exactly like the reference image and change the
front to make it look slightly more diff than the OC hyper car still". The front follows a low, sharp wedge attitude
only; every shape is our own and no real car's design, lamps or badge are used.

## The wheel (`src/preview/scarlatta-wheel.ts`, new)

Built to measurements taken off `owner-refs/images/car2/wheel/wheel-ref-1.webp` (0.325 mm a pixel, the hub's middle
the origin). Seven rounds, each close-up kept (`p2-wheel-r1` to `-r7`).

| Item | State |
| --- | --- |
| Rim: thick, six-sided, carbon bar with the red line inset, leather shoulders and grips, flat bottom, stitching | Done |
| Spokes: polished bronze castings framing the pads, two lower spokes, carbon V with the red line | Done |
| Hub: shield in dark leather, slim bronze bezel, the blade emblem in bronze | Done (pillowed, not faceted: closer to the picture) |
| Pads: gloss black, wide and low inside the bronze, thin white icons | Done |
| Cluster: red tach arc, none of the hypercar's readouts (the right bar is the revs) | Done |
| Paddles: bronze blades on the upper arms, minus and plus | Partly (plain flat blades) |

- `cockpit.ts` builds this wheel only for the Scarlatta; the shared wheel code (`wheel-sport.ts`) is back to what it
  was before the first pass.
- `test-scar-wheel.ts`: the wheel alone, lit like the picture (dark cabin, warm key, red glow). Preview light only.
- `test-car.ts`: the bronze takes the car's reflection probe in the seat view, as chrome does.

**Still separates it from the picture:**
1. **The bronze by day.** In the studio light it is polished copper-gold. In the game's cabin by day it reads as a
   flat pale tan, and at night as dark brown: the cabin has little for a mirror to reflect.
2. **Sculpture.** The picture's castings are faceted and flow into the hub and rim as one piece; ours are crowned
   bars on a plate. The picture's leather has panel seams and a flat-faced thumb rest; ours is smooth.
3. **The carbon bar** is slim and dull against the picture's glossy arched bar with a lower lip.
4. **The hands are not fitted.** `hands.ts` still holds the shared rim. This must be done before the car drives.
5. The game's cockpit probe list (PlayerCar) needs `bronze` when the car goes in, as the harness has it.

## The outside

| Item | State |
| --- | --- |
| Front: a low pointed wedge, creases from the nose to the screen pillars, wide centre intake, tall side intakes behind pylons, gold fins set 0.20 m inside, deep splitter with fences, slashes higher | Done |
| Bonnet's ring reflection | Done on the bonnet (cause below); arcs remain on the rear haunches seen from straight above |
| Wheels: dark chrome, seven blades, red calipers | Done |
| Side intake: one scooped opening behind the door, fins inside | Partly (a real wall in the door's scoop; the opening is small and the fins are lit lines on it) |
| Tail: deeper black fascia, taller diffuser, gold-lit fin comb | Done |

- **The ring's cause:** the candy paint was nearly a mirror (metal 0.55, rough 0.16) on a dished bonnet, so the
  showroom's three straight strips came back as closed curves. Now the bonnet is a creased wedge and the paint a
  little softer (metal 0.45, rough 0.22). The black bonnet spine is gone: facing the lights it read as grey primer.
- **Code:** `car-shape.ts` (`SCARLATTA`; new optional `bonnetWedge`, `splitterFence`, `rimRough`, `skinT`),
  `car-body.ts` (each behind its own check), `car.ts` (`rimRough`).

**Still separates it from the sheet:** the body is the code-built family's: smooth flanks, no deep sculpted channel
along the side, a flat tail fascia. The sheet's two rounded intake mouths were replaced by the wedge on the owner's
word. From the side it is still close to the OC Hypercar; from the front it no longer is.

## Proof

- `npx tsc --noEmit` on both configs and `npm run build` pass (one owner-test mark).
- Every garage car and cockpit, at both qualities, fingerprints identical before and after this pass (20 builds:
  `unchanged-cars-*.json`); the OC Hypercar's cluster and console, the Vela's display and the pad pictures hash
  pixel-identical (`unchanged-pictures-*.json`). Method as in `../m3-sheet/README.md`.
- The Scarlatta builds at both qualities (car 159k / 72k triangles, cockpit 173k / 89k). No suite run.

## Renders

`p2-compare.jpg` (sheet, first pass, second pass; then the OC Hypercar beside both passes), `p2-wheel-compare.jpg`
(picture, first pass, second pass; three-quarter; both passes in the seat), `p2-phone-*.jpg` (390x844 at 2x),
`p2-wheel-seat-phone.jpg`, `p2-wheel-seat-phone-night.jpg`, `p2-wheel-seat-1280.jpg`, `p2-wheel-close.jpg`, the rounds,
and the single frames (`p2-m-*`, `p2-vs-*`).

# The Rovente's front, new direction (owner, December 27, 2026, 10:30 PM PT)

The owner, with a picture (their own edit of our six test views):
> go off something more like this. but keep the agressive front hood we have

- The picture: `owner-refs/images/rovente-front-smooth-2026-12-27/owner-target-smooth-front.webp`. Cut into its six views at our size: `target-1.jpg` to `target-6.jpg`.
- **Same cameras as ours.** `bash control/rovente-front-2026-12-27/smooth/overlay.sh <tag> "1 2 3"` (from `top-speed-ultra/`) renders your car from them and lays it over the picture. Use it all the time: the outlines should lie on each other, except the hood.
- Base: `claude/rovente-front-a-2026-12-27` a8b99194e.

## What stays
- **The hood**: B's flat planes, the sharp creases, the arrowhead ducts, the pointed nose with the gold R. This is "the agressive front hood we have".
- The three white arrows a side, the one gold line, the wheels, the back of the car, everything behind the door's front edge.

## What goes
Fangs, claws, sabres, winglets, the folded cheek, the three slashes, the black slit over the fender, the hard edge along the fender's top, the wide black pointed blade. Everything outside the hood is **one smooth, tight skin** with a long clean highlight, like the car's own body in v119. Not melted, not lumpy: every curve one sweep, every opening with an even rolled edge.

## The idea
**Leave the skin whole and cut three openings into it** (lamp, wide mouth, corner intake), each with a rolled painted edge of 8 to 12 mm. The painted strut between the mouth and the corner intake is then simply the skin that is left. No separate painted parts laid on top.

## Sizes, read off the owner's picture with our camera (metres, within about 1.5 cm; |x|, y)
| part | points |
|---|---|
| gold line | (0, 0.25 to 0.29) to (0.34, 0.31) to (0.88, 0.35). A clear V in the middle (our pointed nose), its corners rounded (radius about 6 cm), no hard kink |
| lamp, upper edge | (0.31, 0.353) (0.55, 0.418) (0.91, 0.47), pointed at both ends, the outer end drawn up over the fender; lower edge 1 cm above the gold line. So 8 cm high in the middle, not 15 to 27 as now |
| painted band under the gold line | about 5 cm high in the middle |
| mouth | half width 0.42 at y 0.24, 0.59 at y 0.117; rounded corners; black honeycomb set in about 8 cm |
| corner intake | a rounded triangle (0.51, 0.265) (0.75, 0.275) (0.80, 0.11); honeycomb set in deeper; its outer edge follows the fender |
| strut | from the band at |x| 0.42 to 0.50 out and down to the lip at |x| 0.60 to 0.78; 8 to 10 cm wide, swelling softly |
| lip | carbon, thin (2 to 3 cm), one even curve from wheel arch to wheel arch, y 0.07 to 0.10, no points, no gold edge |
| length | nose tip no further forward than z -2.48, the lip no further than the nose tip plus 2 cm |
| cheek | the fender's own curve, closed from the lamp's outer end down to the lip and back to the wheel arch, no openings, the arch's edge clean |

## Who does what (three machines, so nothing is done twice)
1. **A clears the base first (about 5 minutes) and pushes it**: all parts under "What goes" out, the skin whole, the call `faceCut(ax, y, z) = max(lampCut, mouthCut, cornerCut)` with the last two as stubs that return -1. Then A does the **lamps, the gold line, the nose's lower edge, and joins everything**.
2. **B: the fenders.** From the hood's outer crease outward the smooth round fender again (the old `round` skin), high and full over the wheel as in target-1 and target-3; the straight-edged hood runs into it softly, without a step. The slit and the fender's edge out. From the driver's seat the outline stays calm: `planes-seat.jpg` is the bar.
3. **C: `mouthCut`, `cornerCut`**, their rolled edges, tunnels and honeycombs, the carbon lip and its closed underside, the cheek down to the arch. Start on 7960aa55d or your own smooth body of the first round until A's cleared base is there.

Each pushes to its own branch as a patch or commit on A's cleared base and tells A.

## Rules
- Not like the OC Hypercar (no black band, no upright fins, no two rectangles in the hood), and no real maker's face.
- Tyres free at full lock both ways, at most 300,000 triangles and 60 draw calls, no new shader programs, the other five cars unchanged (`rovente-isolation`).
- No white flash at night on the smooth skin beside street lamps on Ultra; no jagged edge at any opening from 1 m (white paint shows it best).
- Parked at night the lamps are dark.

## Times (PT)
A's cleared base 10:45 PM. Fenders, mouth and intakes 11:05 PM. Joined, with the sheet from `overlay.sh`, 11:15 PM: the main chat looks and shows the owner. Final 11:35 PM, then the menu pictures and the test round.

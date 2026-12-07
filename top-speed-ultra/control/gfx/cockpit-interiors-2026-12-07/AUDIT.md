# The cockpit interiors: phase 1, the audit (2026-12-07 PT)

Brief: `owner-refs/briefs/cockpit-interiors-2026-12-07.md`. Branch `claude/cockpit-interiors`, cut from
`claude/pursuit-one` at `b1ee895b`. No code was changed for this file.

## How the frames were taken

- **Build b0**: `b1ee895b`, built and frozen in scratch; every frame is from the frozen copy.
- **Camera**: `scripts/shoot.mjs` (the night pass's copy of the seat helper `control/gfx/sunday-hyper/frames.mjs`):
  Free Drive on the I-405 North, 45 % along, 90 mph in lane 2, traffic reseeded 405, the world run 5 s ahead and held;
  DPR 2.
- **What was shot** (54 frames; kept lean on a shared machine): Ultra, 390 x 844, all six cars: day with the wheel
  straight and turned left, sunset straight, night straight; Ultra 844 x 390 by day; Retro Low 390 x 844 by day and at
  night. Not shot: the turned wheel at sunset and night, Retro Low in landscape and at sunset (a sunset landscape run
  was queued last and is not counted here).
- **A sun probe** (`scripts/probe.mjs`, the GT, Ultra, day): the same seat on the I-405 South at two places, so the
  sun stands ahead-right, then behind-right, of the car (in the car's frame: -0.56, 0.82, 0.11 on the North; 0.5, 0.82,
  -0.28 and 0.56, 0.82, 0.14 on the South).
- **Measures**: `scripts/boxes.py`, mean sRGB luminance of fixed boxes on the 780 x 1688 frames (the boxes fit the
  four Rossini-shell cabins; on the hypercar and the Rovente they land on other parts, so those rows are a guide only).
- Sheets (crops of the cabin from those frames): `audit-1-ultra-day-seat.jpg` (five cars straight, the GT turned
  left), `audit-2-ultra-sunset-seat.jpg`, `audit-3-ultra-night-seat.jpg`, `audit-4-ultra-day-landscape.jpg`,
  `audit-5-retro-low-day-night.jpg`.

Frame cost at the start (the game's `stats`, Ultra, day, portrait, wheel straight; the world's streaming moves these
by hundreds of calls between two frames of one run, so the pairs in phase 2 will also carry the cabin's own count):
Folata 602 calls / 2,718,943 triangles, Tempesta 796 / 2,818,041, Vela E 914 / 2,825,189, GT 930 / 2,865,169, Rovente
929 / 3,043,385, OC Hypercar 942 / 3,012,559. Retro Low, day: GT 306 / 504,001, Folata 359 / 526,949, Tempesta 358 /
534,836, Vela E 352 / 513,633, Rovente 361 / 564,946, hypercar 367 / 575,359.

## What reads least real, worst first (Ultra)

**1. By day and at sunset the cabin below the dash's lip is a black hole (GT, Folata, Tempesta, Vela E).**
`audit-1`, `audit-2`. Inside the wheel's lower half, under the wheel, the footwell, the console and the lower door:
pure black, in full daylight with the road outside at 160. Boxes, day: inside the rim's lower half 2 (GT), 2
(Tempesta), 10 (Folata), 13 (Vela E); under the wheel 3, 3, 3, 6; the Folata's and the Vela's lower rim 1 and 4.
At sunset with the sun dead ahead: the GT's hub 8, inside the rim 0, under the wheel 5, while the sleeves beside them
read 101. The parts are built (lower dash, console, carpet, seats, door cards); nothing lights them. The cabin's only
light is the sky's map and the hemisphere light, cut by a baked occlusion of 0.15-0.3 low down, on trim whose colour
is 2-3 % (black leather); there is no light bounced round the cabin from the sunlit dash, seats and driver, which is
what lights a real cabin's lower half. The hypercar (its white panels and ambient lines) and the Rovente (its oxblood
leather and amber lines) read better: 26-60 under the wheel.

**2. The sun does not shape the cabin.** `audit-2`, the sun probe. With the sun ahead-right at 55 degrees the GT's
dash top, wheel and fascia look the same as with it behind (the probe's three frames differ by a shade on the dash
top only). At sunset, sun dead ahead through the glass, the wheel's rim, the hub and the fascia stay flat black: no
rim light along the wheel's top, no warm wash on the dash top, the pillars' and header's inner faces black. The
direct light is there (the shadow map covers the cabin) but black Alcantara returns almost none of it, and nothing
carries the sun's colour onto the driver-facing surfaces. The cabin reads the same at every heading.

**3. Ragged black shapes at the windscreen's left foot (Rovente worst, the hypercar next).** `audit-1` (Rovente,
Hyper), `audit-2`. On the Rovente a torn-edged black mass stands where the left A-pillar's foot meets the cowl, with
saw-tooth steps along its lower edge; at sunset it stands against the lit bonnet. The hypercar has a stepped dark
wedge at the same place. It reads as broken geometry, not as a part.

**4. Every material in the Rossini cabins reads as one flat dark grey.** `audit-1`. From the seat at phone size the
rim's leather, the hub's cover, the dash top's Alcantara, the fascia's Nappa and the binnacle are the same untextured
charcoal: no grain, no nap, no sheen where the leather turns to the glass. The stitching is a row of faint dots. The
grain maps exist; with so little light on them, and their scale, they do not reach the screen. The hypercar's carbon
rim is the one material that reads as what it is.

**5. The Rossinis' side displays and the panel they sit in.** `audit-1` (Folata, Tempesta, GT). Either side of the
tachometer a wide flat blue-grey slab (the binnacle's face, mirroring the sky evenly) carries two small displays
whose text is two or three pixels tall at phone size: unreadable, and the slab reads as a painted board. The tach
itself is good; its lower window (gear, speed, clock) is legible.

**6. A dotted white hairline from the cluster toward the right hand (GT, Folata, Tempesta, Vela E).** `audit-1`. The
top edge of the right shift paddle: a one-pixel bright edge, broken into dots, crossing the dark cabin. The paddles
themselves read as flat blue-grey plates (brushed metal mirroring an even sky).

**7. The Folata's lower spoke.** `audit-1`, `audit-2`, `audit-3`. A flat pale grey square, the brightest thing on the
wheel by day and at night, with no shape or detail. (The car pass's note; the owner's call: keep the design, add a
little detail.)

**8. At night the cabins are still mostly black, and the Vela E's wheel is lost.** `audit-3`. After the night pass
the rims read on the GT and Tempesta (lower rim 16), but the Folata's and Vela's lower rims are 0, under every
Rossini's wheel 0, the hub 4-6. The displays glow but light nothing round them: no pool on the hub's top, the rim's
inner edge or the driver's sleeves in the displays' colour. (The night pass left the footwells and under the wheel
dark on purpose; a little is still missing next to the screens.)

**9. Pillars, header, visor and mirror as flat black silhouettes in landscape.** `audit-4`. In 844 x 390 the
A-pillars, the header, the rear-view mirror's housing and the roof fill a third of the frame as one unlit black shape
(the Vela E's pale headliner included). The door mirror's glass reads as a white roll: the sky's map, not the road
behind (the frames are of a held game; to be rechecked running before it is called a fault).

**10. The windscreen shows nothing of the dash.** `audit-1`, the probe. The dash top's ghost in the glass is built
but does not show by day in any frame, with the sun ahead or behind; the dust film is faint. The glass reads as an
opening, not as glass.

**Also seen, lower:** the Vela E's display is crossed by the wheel's rim at the speed (the owner's seat camera and
wheel stand; noted only); the hypercar's hood and cowl are as merged and are not this pass's; the sun's flare rings
over the wheel at sunset are the environment's.

## Retro Low (fix what is broken, keep it stylized)

`audit-5`. Day and night both read as cabins: every wheel, hub, gauge and door is drawn, the floor light holds at
night. Two things only: the tachometer's face washes to pale grey by day on the GT, Folata and Tempesta (the black
dial and its numbers lose contrast), and the Folata's lower spoke is the same flat pale square as on Ultra. The
Rovente's and the hypercar's ragged shape at the windscreen's foot (item 3) shows on Retro too.

## Phase 2, the order

1. The cabin's daylight: light bounced round the cabin and the sun's colour on it, by the car's heading (items 1, 2,
   and 4's sheen), in the cabin's own shader term (no new light, pass or draw call), from the seat only.
2. The ragged shapes at the windscreen's foot (3), if they are the cabin's parts.
3. The Folata's lower spoke (7) and the paddles' edge (6).
4. The Rossinis' side displays and their panel (5).
5. The displays' glow on what stands next to them at night (8).
6. Materials' grain and stitching at the seat's distance (4), the glass (10), landscape's silhouettes (9), as time
   allows.

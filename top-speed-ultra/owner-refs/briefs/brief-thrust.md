# THRUST: the OC Hypercar's Thrust controls and display built into the cockpit, and a bigger Thrust Hop

THE OWNER (2026-11-16 ~12:04 AM PT, with an iPhone portrait screenshot of v19's OC Hypercar seat view at 137 mph on the
I-405: top-speed-ultra/owner-refs/images/bugs/thrust-panel-v19-phone.png,
open it with the Read tool): "Make the thrust option and display more seamlessly integrated and also make the thrust jump be
higher by about the measurement of being able to hop over 2 cars at 200 mph".

What the screenshot shows (v19, portrait): a floating dark HUD box "THRUST 93 % / bar / GROUND LOCK · HOP READY" sits on
top of the steering wheel's centre and lower rim, hiding the wheel hub and the cluster's lower half; the two hexagon
buttons THRUST (blue) and CLEAR PATH (yellow) sit over the wheel's bottom spoke, between the STEER pad and BRAKE/GAS.
It reads as a HUD pasted over the car, not part of it.

Read first: src/game/vehicle/HyperAbility.ts (Cold Thrust, Ground Lock, Thrust Hop: HOP constants and arcFor),
src/game/vehicle/ThrustJets.ts, src/ui/HUD.tsx (~lines 79, 201, 273: the thrust panel and buttons), src/ui/styles.css,
src/preview/car-dash.ts (the cluster/dash display painter that v19 added) and cockpit.ts, PROJECT_OC_HYPERCAR.md §6,
the touch-controls layout code. The other session is fixing the forearm sleeves in src/preview/hands* and the cockpit
camera framing on fix/sleeves: do NOT edit hands* or the camera's FOV/framing.

## Build

1. INTEGRATED DISPLAY. In the seat view (cockpit camera), the Thrust state lives IN the car: draw the tank level
   (THRUST %), Ground Lock (active/idle), and the hop state (Hop ready / charging / refused reason, briefly) inside the
   cockpit's own digital cluster or the dash display (car-dash.ts painter, the same visual language: ice-blue arcs, the
   game's fonts, emissive), readable at 390x844 portrait and 1280x720, updated without per-frame allocation. REMOVE the
   floating HUD thrust box in the seat view. In the chase and hood views (no cluster visible), keep a slim HUD readout
   restyled to match the rest of the HUD (no box over the car's centre: a compact strip near the speed readout).
2. INTEGRATED CONTROLS. THRUST and CLEAR PATH become part of the touch controls' own layout, not floating over the
   wheel: e.g. two slim buttons in the GAS/BRAKE cluster's visual language (THRUST beside/above GAS on the right thumb,
   CLEAR PATH next to it), sized for thumbs (>= 44 px), nothing covering the wheel hub, the cluster or the road; the
   double-tap THRUST = hop gesture unchanged; laptop keys unchanged; a gamepad unchanged. Portrait and landscape both
   designed; HUD styles (Minimal etc.) still honoured.
3. A BIGGER HOP. The owner's measure: at 200 mph the hop clears TWO cars ahead in the lane. Today the default hop (nothing
   to clear) is HOP.peak 1.5 m and the planner raises it only as needed, up to maxPeak 7.5 m / maxT 2.5 s, refusing when
   it can't. Make it: the default hop about 3.5 m high with about 1.6-1.8 s in the air at 200 mph (scaled sensibly at lower
   speeds, never below today's), and the planner reliably clearing TWO consecutive vehicles in the lane at usual traffic
   spacing at 200 mph (and one at lower speeds) with a roof clearance, keeping the honest landing checks (a vehicle where
   the car would come down is still a veto/warning) and the tank cost scaled with the bigger arc. Free Drive Unleashed
   only, as today (never Speed Survival scoring). Camera: a smooth rise with the car (no snapping), landing with a firm
   but not jarring settle; Low/HD/Ultra all.
4. Log the new HOP numbers and why in PROJECT_OC_HYPERCAR.md §6.4 and PROJECT_OC_PROGRESS.md.

## Prove

npx tsc --noEmit (both configs); npm run build (exactly one owner-test mark); npm test -- --only=boot,phone,nav-hud and
the hypercar/abilities checks (find the group names in tests/regression.mjs) plus NEW checks: in the seat view the
thrust box is not on screen and the cluster shows the tank %, Ground Lock and hop state; the THRUST and CLEAR PATH
controls don't overlap the wheel hub/cluster rectangle (bounding boxes) at 390x844 portrait and 1280x720; at 200 mph
with two traffic vehicles placed ahead in the lane at usual spacing, a hop clears both (peak >= roof + clearance over
each, no collision, lands clean) and the default hop's peak is >= 3.3 m; the hop is still refused honestly when the
landing is blocked. FRAMES: the seat view in portrait (390x844 phone viewport copy, isMobile, hasTouch, DPR 3) and
1280x720 BEFORE (c7b0943) and AFTER, day and night; a 6-frame strip of a hop over two cars at 200 mph (chase camera)
and the same from the seat view.

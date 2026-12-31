# Phase 0 | Faces, hands and held objects

Revision `55addddc679ca500d1060b7f3c93c81a285117d2`. Source review and CPU measurements on the unmodified game. All paths below start in `src/onfoot/`. The numbers describe rig and atlas output. Appearance in the studio and in a venue, the crowd's measured frame cost and performance on an iPhone remain NOT PROVEN by this audit.

## Speech

Jordy's mouth followed the timer even when every word changed. Two fresh `buildPerson` instances with `castPerson('mateo-reyes')`, seed 7101, high quality, LOD 1, idle, received `say('Hi.',3)` and `say('Ready, steady, here we go!',3)`. I advanced each for four seconds at each fixed rate. At every rate the two lines produced identical expression sequences, frame for frame. The comma had no effect.

| Updates/s | Visible openings | Total open time | Visible blink time |
|---:|---:|---:|---:|
| 15 | 10 | 1.600 s | 0.067 s |
| 30 | 11 | 1.600 s | 0.100 s |
| 60 | 12 | 1.583 s | 0.117 s |
| 120 | 12 | 1.642 s | 0.117 s |

I read the first changing face UV component on the active skinned mesh after each `p.update(1/hz)`. Round the difference from its initial value times six to get the expression row. Count entries into row 2, frames on row 2 and frames on row 1. A blink can interrupt a visible opening. This method applies to the ordinary cast sheet. Chad and Luna use different UV layouts.

### Where speech actually runs

* `blocky/person.ts:111–164`, `blocky/guest-person.ts:67–98` and `blocky/luna.ts:98–133` each implement a timer. `say(_line, seconds)` discards the words. A seeded generator toggles the mouth open for 90–210 ms, closed for 60–160 ms. At most one toggle occurs per update. Each toggle discards any elapsed time beyond the boundary. The first blink starts after 1.5–4.5 s and subsequent blinks after 2.2–6.2 s. The code subtracts one time step from the 120 ms blink immediately, which can drop a blink at sparse update rates.
* Ordinary cast and Luna select one expression at a time. A blink overrides an open mouth. Heart eyes override blinks. Guests combine blink and speech independently. On all three paths `anim.talkAmount` changes after `anim.update`. A new line resets the timer without first resetting the mouth, so interrupted lines can begin in opposite poses.
* The lines enter through `lot57/npcs.ts:720,781,827,942` and various sports bar paths, including `venues/sportsbar/fans.ts:71–75` and `life.ts:348,644`. Some bubble calls only display text. Check that each speaker's own `say` receives the line once, and that the listener is a different person. The current face timers receive no audio envelope. A turn of the head does not by itself schedule a blink.

### What must stay on each face

* `blocky/faces.ts:24–59,256–323` builds one owned RGBA texture, up to 2,048 × 1,536. Five expression rows include only two mouth states. The sixth row supplies white for the bodies and paint for Chad. The walking page can keep a single 256-pixel column, or two for Chad. Keep the skin fallback and asynchronous decal recovery. Chad's sculpt uses the two half-cells in `blocky/sculpt-skin.ts:13–21`. Luna's `setRow` shifts U and updates her lid geometry. A cast V offset alone would miss both.
* `blocky/guest-faces.ts:19–33,166–214,303–350` builds one 2,048 × 867 sheet. Its 18 closed mouths and 9 open variants encode different identities. `talkOf` gives each person one open shape. `setMood` only changes eye and mouth indices. The shader layers the underlay, eyes, brow, nose and mouth, then glasses. Moving the whole mouth band would move the nose too. Some lip colours with nose 1 or 2 select a talking cell with nose 0. Inspect those before animating that band.
* One extra 256-pixel row across the full cast atlas costs 2 MiB at the base level, about 2.67 MiB with mipmaps, plus its CPU bytes. Four whole new rows would exceed the workstream's 4 MB allowance. Keep the current art. Evaluate a small mouth-only region or local deformation of the existing open shape with six distinct sampled poses. Measure all four face paths, including a blink during speech and an LOD switch. Quantize cues against absolute line time for repeatable commas, stresses, endings and interruptions.

## Hands and props

The live builder is authoritative. `blocky/person.ts:27–28,61–65` limits sculpted hands to Chad and Luna and excludes uniforms and crowd copies. `blocky/luna.ts:81–82` creates Luna's own rig. The opening comments of `figure-hands.ts`, `grip.ts` and the historical `tests/hands-figure.mjs` describe a different rollout. Keep the two real hand rigs and the block hands on everyone else. Keep the shared 26 bones in their existing order.

* `blocky/figure-hands.ts:195–252` attaches 15 bones per hand. `HandRig.update` derives curl from the shared finger bone, selects a closed pose or one of 11 presets, then eases all 21 channels with the same 110 ms time constant. At rest it reads wall time by default. A zero-time update snaps to the requested pose. A pause or seek can change the hands even when the body has not advanced. Preserve the fitted cup poses, ring attachment and Chad's suit adjustment.
* `blocky/grip.ts:7–15` grants the grip for two hand updates. The lifetime is about 67 ms at 30 Hz and 17 ms at 120 Hz. It is consumed even on a zero-time update. A call to `gripAt` changes the grip state. For a bowl it can also rotate the wrist and forearm. Avoid calling it a second time just to draw a debugging marker. Sample the resulting transform after the real placement. Block hands return false and use the venue's fallback.
* `engine/sim/clips.ts:59–62,85–117` supplies hand overrides at clip weight above 0.3. `venues/sportsbar/life.ts:1331–1361` applies clips after the avatar, then calls `Holding.step` and draws props. The hand solver already ran in the avatar update. A new grip therefore usually appears on the next update. `venues/sportsbar/crew.ts:291–299` resolves the cup at radius 0.039 m or 55% from wrist to the shared finger joint. First-person items follow the camera separately. Diamond's NPCs use `lot57/npcs.ts:1246,1268–1281` and a different basket offset.
* `engine/hold-pose.ts:34–45,53–85,114–164` blends a carry over 0.25 s. A sip lifts for 0.8 s, holds, and lowers over the last 0.7 s. The glass tips up to 42° during the last 30% of the lift. The arm solver allows 4 mm at the lips. Setting the glass down takes 0.6 s. Test interruption mid-sip, switching from a basket to a game, and releasing while seated. The endpoint after reach clamping is the relevant contact point.

## Luna's extra motion

`blocky/luna.ts:122–137` runs the shared animator, then `LunaMotion.walk`, `stand`, `toes`, `step`, hand pose and face. The walk and stand callbacks re-solve planted legs through `anim.dance`. Measure planted contacts after those callbacks. The heel correction bends the toe by up to 0.5 rad. Idle begins reaching for the hip after 0.7 s, takes 0.8 s to settle and 0.45 s to release. Test a thumb input halfway through this transition.

`blocky/luna-motion.ts:50–64,142–201,217–264` adds 16 cloth weights and five hair pendulums. It uses up to six substeps, integrates at most 0.1 s and resets after a jump over 0.45 m times scale or a time step over 0.3 s. The skirt clearance loop can visit 96 pleat samples up to 16 times each. Measure the worst stool transition as well as steady walking. `settle` reapplies the cloth to a post-clip pose, then restores the simulated weights. Cloth matrices are written directly. Reading only bone quaternions will miss cloth changes.

Allocation risks already exist in `handsOnThighs`, `turnTo`, `LunaMotion.stand`, `hands`, `step`, `settle`, `clear` and `pose`. For example, a settle snapshots three vectors per weight, and each clearance call constructs 16 move vectors and a typed array. Separate these existing costs from any new work. Profile sustained allocations after warm-up with the same camera, crowd, clothes, seat and replay on both revisions. Check far and worker-built bodies as well as close ones.

## Six standing drink probes

For each default cast outfit, high quality and LOD 1, I ran `ClipLayer.play(p,'drink')` once, then 180 fixed 60 Hz updates in the order `p.update`, `clips.apply`, `holding.step(p,dt,true,false,clips)`, world matrices, cup placement. The first attempt used only `gripAt` and stopped on Jordy's block hand. The completed run uses the bar's 55% fallback on those four bodies. It has no table or basket.

| Person | Bones | Peak elbow bend | Largest wrist displacement in one frame | Maximum gap to rim during hold |
|---|---:|---:|---:|---:|
| Jordy | 26 | 80.0° | 52.3 mm | 4.0 mm |
| Danny | 26 | 84.6° | 19.2 mm | 4.0 mm |
| Leila | 26 | 80.0° | 49.2 mm | 4.0 mm |
| Kate | 26 | 80.3° | 47.1 mm | 4.0 mm |
| Chad | 56 | 104.0° | 73.3 mm | 4.0 mm |
| Luna | 77 | 91.2° | 20.7 mm | 4.0 mm |

Elbow bend measures departure from straight using shoulder, elbow and wrist world positions. The cup rim centre lies 65 mm above the grip along the tilted glass axis from `holding.lean`. The gap is the shortest 3D distance from `p.mouth()` to the 40 mm radius circle. Each person had 55 samples with `clips.sipping(p) > 0.99999`. All 330 samples were within 2 cm. This covers the mouth anchor only. Full mesh clearance, the wrist speed during pickup, seated or moving drinks, first-person placement and the other required contacts still need independent checks. Inspect Chad's 73 mm step at quarter speed first.

# Chad in motion

Start with the [current head, night captures and downloads](review/face-58/README.md). The [viewer, source master and films](review/face-58/Chad-3D.zip) include the revised controls. The [portrait set](review/face-58/Chad-Portraits.zip) includes six original game views. Chad remains an opt-in preview.

## Earlier movement review

[The earlier 12-second run](review/Chad-run.mp4) and [the refined jaw](review/fit/Jaw.png). They show the current gait and profile. The [30-second staging exercise](review/Chad-30s.mp4) uses the earlier December rig. The older loops and lower camera remain in the folder to make comparisons possible. The current body tests and phone limitations appear at the end of this document.

Watch the step from walking into a jog at four seconds. In the sprint around eight seconds the watch rises towards the shirt and the other arm opens behind him. The relaxed arms settle back against his sides at the stop. The new film was rendered at 24 fps from 60 simulation ticks per second. Its SHA-256 is 49a6e0f472e0af16098acd0762d8a90f09922701d02ec1453ccc8e70f8c6266f. See the [decode and edge checks](review/steps/film.txt) and [sixteen matching samples](review/steps/samples.txt).

The previous paired recording used the camera at a height of 1.42 m. After the recording I changed the seated camera in the portable turntable. All 16 replayed walking, jogging, sprinting and stopping frames matched the original source images byte for byte. Its 288 source frames were distinct. Both complete silhouettes stayed inside their windows. The closest clearance was 8 pixels below the shoe in the three-quarter view and 30 pixels at the right edge of the side view. The silent film decoded as a single 816 × 608 H.264 stream, 24 fps for 12.000 seconds. SHA-256 is 4de37cd4f16f536cb5599a560ddc5fd8a522b7b0447701512eed5c552f702e45 for 2,781,997 bytes.

The palm opens to the side camera as the arm comes forward in a walk. The wrist pitch ranges through 10 degrees on the left and 10.64 degrees on the right at a 60 Hz walk. The jog and run close the fingers. The broad open palm at the slowest pace still looks slightly posed in profile.

[Earlier sprint at 60 fps](review/Chad-sprint-cycle.mp4) · [Slow motion](review/Chad-sprint-slow.mp4) · [Landing and toe-off](review/Recovery.jpg)

[Earlier paired film](review/Chad-three-quarter.mp4) · [30-second car and movement study](review/Chad-30s.mp4) · [Ultra wardrobe](review/wardrobe/ultra.jpg) · [Retro wardrobe](review/wardrobe/retro.jpg)

The silent scene uses the actual Rossini body and butterfly door, the revised hand contact, seat transfer and last step from the Dec 31 rig, and a purpose-built review set. At the start he turns out of the car. At three seconds his hands move across the jacket. He walks, raises his right hand, speaks, accelerates through a jog to a sprint and checks his watch after slowing. The gestures use the skeleton. Jacket buttons do not actually move through buttonholes. The exit uses a directed seat transfer and has imperfect shoe contact. This film does not test live player input, camera swaps or collision with a moving door.

The two rooftop drawings are concept art. The review folder shows the actual 3D model. Open [the full-body comparison](review/rooftop/Before-and-after.png), [the glasses portrait](review/rooftop/designer.png), [his eyes](review/rooftop/no-frames.png) or [the earlier two-angle movement study](review/rooftop/Chad-walk-jog.mp4).

## What to look for

Watch [the two-camera review](review/Chad-three-quarter.mp4) with the three-quarter view and profile in sync. He starts walking at 0.35 s, eases into a jog around 4 s, accelerates to a sprint around 7 s, slows near 10 s and settles at 11 s. The speeds on the straight are 1.3, 2.7 and 4.1 m/s. Each image is a real pose of the same actor. The moving camera keeps him centred. The shaded floor is part of the studio.

[The shoulder comparison](review/rooftop/Chad-shoulders-before-after.png) shows the previous shape on the left and the fuller traps on the right. The new slope adds up to 13 mm beside the collar, easing out before the sleeve. It leaves the shoulder span, face and height intact.

The shoulder initiates the swing. The forearm and watch follow with a short delay. The fingers curve at the large and middle knuckles. A slightly different left and right carriage keeps the walk relaxed. In a jog, the hips move forward over the supporting foot. The sprint has a stronger elbow drive and higher heel recovery. The jacket vent and front locks respond to speed and step timing. None of these changes modifies player speed.

## Reuse

The supplied master is parametric TypeScript plus the deterministic Python texture baker. It uses millimetres in the sculpt and metres in the game. No Blender file is required. Run these commands from top-speed-ultra on the branch with its normal dependencies installed. The atlas baker also needs Python, Pillow and NumPy. ImageMagick provides the compatibility encodings.

```sh
python3 tools/chad/bake.py && node tools/chad/export.mjs --body
node tools/chad/build.mjs
node tools/chad/movement.mjs
node tools/chad/reimport.mjs
```

The first command rebuilds tests/out/chad/chad.glb from the master. Its four named scenes have the same 26-joint skeleton and their own levels. The studio page in tests/out/chad/site/index.html embeds the textures and controls. On Ultra, tap Glasses to remove or restore the frames. Tap Walk, Jog or Run to compare the three motions. Drag sideways to rotate, or up and down to change the view height. The studio starts at a camera height of 1.42 m. Walk, Jog and Run now ease between speeds, with a final step before a gesture. The rig and neutral geometry are in the GLB. Motion, eye controls and the expression system run in the TypeScript driver.

For an animated file, the third command produces Chad-motion.glb. This separate 3,641,872-byte Ultra model contains one 12-second in-place performance. All 721 keys on 27 tracks matched the body rig. An independent Three.js import and eight sampled poses retained 44,924 triangles and four draws. The GLB includes wrist and large-knuckle animation. Use the HTML version for the additional finger bends, hem, hair and facial motion. The game does not download either review GLB. The fourth command loads the exported animation in an independent browser scene to inspect the poses and verifies the draw count.

For a game preview, serve the production dist directory including od-chad/ from the same web origin. Set window.__realChad to 'ultra' or 'retro' before loading the page. Select Chad after the optional loader is ready. A model already on screen will keep its original appearance until selected again. The default game continues using the original until approved. In the owner preview, the ten Classic wardrobe sets now fit the new figure. Equipped clothing still requires the same ownership as before. The HTML studio is portable. Opening the game itself over file URLs cannot safely supply these external textures to WebGL, so the source now takes the fallback path there.

## Mesh costs

| Model | Triangles | Triangle limit | Primitives | Primitive limit |
| --- | ---: | ---: | ---: | ---: |
| Original near | 39,430 | | 1 | Existing 1 |
| Ultra | 44,924 | 45,000 | 4 | 4 |
| Retro | 14,806 | 15,000 | 2 | 2 |
| Mid | 10,988 | 12,000 | 2 | |
| Far | 2,472 | 2,500 | 1 | 1 |

The extra Ultra passes separate the textured face, tailored suit, reflective rims and tinted lenses. The last two can be toggled together. Retro folds the eyewear into the portrait. The existing one-call check stays unchanged. See [original limits and baseline](BASELINE.md) for the conflict. All scenes and fallback images in the review GLB occupy 4,780,640 bytes. The four runtime WebPs total 1,229,182 bytes. Estimated RGBA plus mips are 13,981,016 bytes in Ultra and 3,495,256 in Retro. Actual phone CPU/GPU costs, compressed transfer and total working memory remain unverified.

## December results and limits

- The unmodified geometry assertions now pass across the four levels. The test catches 14 deliberate faults. The tallest neutral point measures 1,879.31 mm. The 448 mm shoulder joint spacing and 188 mm hand reach are common to the close models.
- The body test covers the mesh at rest. The separate bend check sampled 704 skinned poses in the Ultra suit over 1,868 ticks. None of the 1,220 sampled hand vertices per pose were inside the coat or trousers. Worst projected skin clearance was 1.94 mm inside the garment. Four planted failures were caught. The lowest shoe point reached 9.90 mm below floor at a seat transition. Rise showed 14.91 mm of low heel/toe midpoint travel, which may include slip.
- The projected silhouette mismatch spanned 0.745–1.186% by area over twelve views. A deliberately widened Retro model failed. This does not measure the maximum distance at any individual edge.
- The static cost test passed and caught four deliberate defects. Eight moods, twelve speech shapes plus rest, blink, gaze, lip closure and disposal passed in the face control test. The far face is static.
- The fallback test passed thirteen CPU cases with simulated decode and time. The run also caught eight deliberate failures. A timeout previously held four decoded images. Failed preflight now retains zero. The additional case verifies that the unsupported game file origin requests no external texture.
- The earlier front-and-profile recording has 360 frames at 30 fps and uses a 60 Hz simulation. Its source page matches the interactive study byte for byte. The touch check exercised the viewer at 390 × 844 and 844 × 390, including Walk, Jog and Run at both sizes. It checked the controls and framing. The movie is the better way to judge motion.
- The isolated in-game picker showed the complete 3D actor at four angles on Ultra and Retro. The smallest margin above or below the figure was 21 pixels in an 880-pixel image.
- [The earlier production picker](review/rooftop/Picker-game.png) on a cold local launch showed the original driver first. After preflight finished, switching away and back showed the replacement from all four angles. The software-rendered stage reported 397 ms to construct him. The first-selection delay and device cost remain open. No errors were recorded in that run.
- The host measurements for Ultra averaged 0.282 ms walking, 0.053 ms jogging and 0.115 ms sprinting per update, excluding rendering and uploads. One 60-frame Ultra talk batch averaged 1.530 ms and a Retro jog batch reached 1.326 ms. The 1 ms phone budget has not been proved.
- The production build completed with a large-chunk warning. All three packaged script blocks parsed, the production actor chunk contains the final forward shift and the four packed maps match their sources. The unchanged cabin and door test passed 32 cases. The fan core passed 26. The default motion studio passed 42 dances and 14 turns after a Chromium launch retry. These default tests do not exercise the opt-in rig.
- At both 30 and 60 Hz the new stride check rejected a locked wrist, frozen elbow, same-side foot timing, lost shoulder rotation, loss of sprint drive and movement after settling. The original and replacement faces are compared in [the equal-distance head study](review/rooftop/Head-comparison.png).

## December observations

A small dip at jogging contact and a very steady front view of the sprint are still noticeable. The roughly 0.6-second hard stop has a brief hip acceleration spike at 60 Hz. The chair transfer needs better shoe contact. The hair still reads as sculpted in places. Sleeve and lapel deformation, long-walk variation and the gaze need more work. The study is a straight-line studio test. It does not cover turning in a venue, getting out of a car or fastening the jacket.

## Wardrobe and hands

The new Wardrobe selector in the downloadable studio shows the same ten Classic outfits as the game. It uses a display-only preview. Fitted sleeves, coat, trousers, shoes, gloves and headwear reuse the portrait skeleton and the existing four level budgets. Motifs and most accessories are simplified for this rig. A separate tint check reads the actual face map and compares the driving and door-sill hands under five controlled illuminants. It checks material response, not what the camera sees through the windshield. In game, the existing wheel and sill geometry now share a skin and cuff palette with the preview when the actor is ready.

```sh
node tests/chad-skin.mjs --self-test
node tests/chad-outfits.mjs --self-test
node tools/chad/outfit-check.mjs
node tools/chad/stride-check.mjs --self-test
```

The CPU checks passed 120 outfit poses across the two close models. The sill and steering checks rejected 30 deliberately incorrect material samples. The independent fallback check passed 13 cases including an unowned item. An early gesture interfered with the stop test. The watch check and jacket adjustment now wait through settling and blend out on movement. Both 30 and 60 Hz stride tests passed after this correction.

Still open are action-by-action cloth fit, finer accessories, the camera match through the entire door transition, a full scene and lighting matrix, real-device measurements and the complete unchanged regression suite. Keep the replacement opt-in.


## Where Chad appears

| Surface | What was checked | Remaining work |
| --- | --- | --- |
| Driver page and model picker | The production phone test opened the new driver on its first tap and recorded four angles. | Verify first selection on a physical phone. |
| Menu icon, garage, store and pack card | These all read the same portrait table. A new 320 × 400 still from the real 3D portrait only replaces Chad after the opt-in model and still are valid. | The portrait menu and loaded offscreen pack asset passed the browser check. Capture the remaining surfaces and landscape menu. |
| Menu film | No film replacement in this round. | Check visible driver identity in the published cut. |
| Vega & Vinnie’s and Lot 57 | The selected third-person preview keeps one close model across camera switches. It receives the venue's fill. | Verify the complete production path at each tier and time. |
| Wardrobe | Captured all ten Classic outfits in Ultra and Retro. Checked the core six poses and tier budgets. | Compare trims and gloves in each moving pose. |
| Car seat seen from outside | The review movie stages the real rig in a Rossini. | No blanket replacement of the separate exterior driver. Verify every car. |
| First-person arms, entry and exit | The real wheel and sill arm material is checked against the face palette. The cabin test passed. | Test the entire transition through the live camera. |
| Photos, results, Unstoppable Heat page | No claim that the new body appears in their saved pictures. | Capture and compare each actual output. |
| Crowd and staff | Both exclusion cases passed in the CPU fallback suite. | No pixel-for-pixel assertion about the entire cast. |

To reproduce the scene and venue captures from the game directory, use the same Playwright and FFmpeg installations as for the other reviews.

```sh
node tools/chad/sequence.mjs seq-02
node node_modules/vite/bin/vite.js build --config src/onfoot/vite.sportsbar.config.ts
node tools/chad/place.mjs dist/sportsbar/sportsbar.html ultra low
node tools/chad/place.mjs dist/sportsbar/sportsbar.html retro low
```

The second argument after the page specifies actor tier. The last argument is world quality. The standalone venue page serves the four maps and portrait over a controlled local origin. A WebGL capture on a shared host cannot establish the 1 ms phone limit.

## December contact corrections

The first directed exit had a 488 mm discontinuity. The replacement movie includes the correction. Its gesture now closes much nearer the coat. The underlying buttons stay attached to the garment. These measures use actual skinned surfaces in the original Ultra suit.

| Measurement | First pass | Revised pass |
| --- | ---: | ---: |
| Right fingertip to button centre, closest | 160.1 mm | 10.2 mm |
| Left fingertip to button centre, closest | 156.3 mm | 9.7 mm |
| Deepest shoe point below floor, all sampled actions | 9.90 mm | 0.63 mm |
| Below floor during walking | 5.54 mm | 0.00 mm |
| Below floor during jogging or sprint | 6.36 mm | 0.00 mm |
| Below floor during sitting | 9.90 mm | 0.00 mm |
| Low heel and toe midpoint travel while rising | 14.91 mm | 15.15 mm |

The hand test rejects an additional 40 mm in front of the jacket. The separate bend check still detects a collapsed elbow, a shirt breach, a trapped hand vertex and an 11 mm floor breach. Flat shoe travel includes pivots and cannot by itself separate rotation from sliding.

```sh
node tools/chad/contact.mjs --self-test
node tests/chad-bend.mjs --self-test
node tools/chad/stride-check.mjs --self-test
node tools/chad/sequence.mjs seq-03 --contacts
```

### Arm carriage during the adjustment

[The 24-frame study](review/Contact-study.jpg) and [the first pinch](review/Jacket.jpg) show the corrected transfer and the earlier, wider elbows. In that pose the right forearm slopes down to the wrist and the other one is nearly level. The latest version brings both elbows under the shoulders, lets the left cuff lead and turns both palms in to keep contact. The upper trapezius and the neck have the same dimensions as before.

| Measurement at the pinch | Earlier | Revised |
| --- | ---: | ---: |
| Right elbow outside shoulder | 123.4 mm | 75.1 mm |
| Right shoulder to elbow drop | 288.3 mm | 303.9 mm |
| Right wrist above elbow | −58.6 mm | −2.9 mm |
| Left wrist above elbow | 3 mm | 66.9 mm |
| Right fingertip to button centre | 10.2 mm | 8.4 mm |
| Left fingertip to button centre | 9.7 mm | 8.5 mm |

The contact test uses the moving jacket front. It checked 1,220 exposed hand and 866 sleeve points for each of 100 poses. No point passed behind the front panel. It rejected the previous wide pose, then caught a deliberate point behind the jacket, two displaced contacts and four elbow faults. The check only covers this gesture in the original Ultra suit. It cannot prove the absence of contact between fingers.

[Compare the same frame before and after](review/Jacket-comparison.jpg) and [look at the eight frames around the new pinch](review/Jacket-sequence.jpg). The right side of the comparison is the newer gesture. The wrists are still sharply bent. The fingers make the adjustment at the actual buttons. There is no separate simulation of a button going through a hole.

## Standing in the game

The [Ultra model at noon](review/storefront/ultra/noon.png), [sunset](review/storefront/ultra/sunset.png) and [night](review/storefront/ultra/night.png) and the comparable [Retro noon](review/storefront/retro/noon.png), [sunset](review/storefront/retro/sunset.png) and [night](review/storefront/retro/night.png) are genuine captures from the standalone sports bar. In these images the world is Low and the model alternates between Ultra and Retro. Clothing, geometry and time are game data. The camera stands on the sidewalk with the HUD hidden. The player has visible feet and no contact patch yet.

The rendered sun altitude moved from 33.393° to 0.937° to −62.447°. Both ankles stayed at 91 mm in each of the six snapshots. The four Ultra surfaces have 44,924 triangles and the two Retro surfaces have 14,806. The two actors match in posture. The Low setting loses the shirt folds in direct sun and much of the suit's shape after dark. A broad band in the sky belongs to the venue.

The next pass reuses the existing people shadow material. Three Low-only patches use spare instance slots, up to six extra scene triangles, outside the actor mesh. A formerly empty crowd batch may become a visible scene draw. This adds no material or contact texture. A 3D footprint test exercises both tiers, raised feet, repeated renders, first-person culling, full and empty batches and the removal of these patches when sun shadows take over. The test also verifies restoration of the original colours on leaving Low.

```sh
node tests/chad-ground.mjs --self-test
node tools/chad/sequence.mjs seq-04 --jacket
```

## A softer arm swing

In the [two-angle study](review/Chad-three-quarter.mp4), watch the left cuff as the other arm comes forward around 2 seconds. The walk, jog and run are easiest to compare at 2, 5 and 8 seconds. This 24 fps version covers twelve seconds on the same 60 Hz simulation. Two cameras render the same pose. The three-quarter view is on the left. Both are from the interactive studio.

All 288 source frames are different. The smallest dark silhouette margins were 11 pixels at the feet in the three-quarter view and 30 pixels in profile. An initial check using a 501-pixel span as an estimate of a visible body flagged several running and jogging frames. I checked all sixteen flagged poses. The feet lifted during the flight phase. The body stayed entirely inside the image. The direct bounding-box check and the 24 fps frame count are more useful here.

Frame 0190 is the second simulation tick after left foot contact. The ankle is 175 mm ahead of the hip. The shoulder centre is still behind the ankle. At mid-contact the shoulder centre moves ahead of the ankle by 10.01°. At this step maximum flat-outsole drift was 0.04 mm. Across this clip it reached 1.01 mm. This is individual vertex movement while the whole sole is within 5 mm of the floor. It excludes rotation onto the toe and cannot be compared to the bend test’s heel and toe metric for rising from a seat. Run `node tools/chad/stance.mjs --self-test --trace` to reproduce the 60 Hz detail.

The upper arm starts moving before the elbow changes direction. Each forearm now finishes its return later, independently of the wrist, and the raising hand rolls slightly inward. The wrist stays closer to a line through the forearm. The shoulder drops more on the return and the fingers loosen behind the body. The stride, top speed and height are unchanged.

| Speed | Peak wrist bend before | After | Peak right wrist acceleration before | After |
| --- | ---: | ---: | ---: | ---: |
| Walk, 1.3 m/s | 7.83° | 6.43° | 10.56 m/s² | 10.27 m/s² |
| Jog, 2.7 m/s | 8.98° | 7.32° | 33.80 m/s² | 32.05 m/s² |
| Run, 4 m/s | 9.12° | 7.37° | 44.92 m/s² | 44.41 m/s² |

These are 60 Hz measurements during the steady portions of the stride test. The bend column uses the greatest absolute local pitch across both wrists. There is still a sharp stop at 60 Hz. Sprint head travel decreased from 24.75 to 22.05 mm and jog travel increased from 31.79 to 32.15 mm. The first revision brought the little finger into the trousers in seven individual vertex samples, as far as 2.51 mm. An extra 0.65° at the upper arm in the walk cleared those contacts. The final bend test found zero hand samples inside the jacket or trousers in 704 poses. This test does not cover all wardrobe details or every intermediate frame.

```sh
node tools/chad/stride-check.mjs --self-test
node tests/chad-bend.mjs --self-test
node tools/chad/walk.mjs walk08 --quarter
node tools/chad/movement.mjs
```

The motion worktree also changes the common animator. This driver still uses its own path when opted in. Recheck the realChad guard and both arm and foot paths when the two branches are integrated.

## Weight transfer and sleeve shape after the paired film

[The same two sprint keys before and after](review/Sprint-landing.jpg) · [The walking and jogging shoulders](review/Sleeve-seam.jpg) · [Sixteen paired poses from the revised rig](review/Running-poses.jpg)

In both comparisons the paired film is on the left and the revised arm and hip positions are on the right. Each half contains the full three-quarter view and the profile. The upper sprint frame shows the early support pose. The lower one shows the roll to the toe.

The profile at frame 0190 showed a slight seated look as the left foot landed. The shoe stayed attached to the floor. The shoulders and hips were late moving over it. I moved the hip forward and up through support, tilted the torso forward and kept the neck counter-rotation. The upper sleeve is now a little flatter and hangs from the clavicle while the arm rotates beneath it. The raised trapezius and the 448 mm distance between the shoulder joints have not changed.

| World-space observation | Paired film | Revised rig |
| --- | ---: | ---: |
| Landing at tick 478, ankle ahead of hip | 175.00 mm | 142.01 mm |
| Landing, shoulder centre behind vertical from ankle | 4.42° | 2.15° |
| Landing, torso pitch from pelvis to shoulder centre | 8.65° | 11.09° |
| Mid-contact, hip height above pavement | 943.27 mm | 954.13 mm |
| Mid-contact, knee flexion | 41.79° | 39.41° |
| Mid-contact, shoulder centre ahead of vertical from ankle | 10.01° | 12.03° |
| Greatest flat-outsole movement across the 12-second recording | 1.01 mm | 1.01 mm |

All 704 sampled poses passed the full rig check with zero exposed hand points in the jacket or legs. The separate bend suite found up to 3.95 mm of travel with the heel and toe both low during the sprint. In the stand from a chair it still reaches 15.15 mm. The higher support pose reduced sprint head travel at 4 m/s from 22.05 to 13.92 mm. Right wrist peak acceleration at 60 Hz dropped from 44.41 to 44.06 m/s². The hip peak during a hard stop rose from 50.81 to 51.26 m/s². The stance trace catches a deliberate 14.1 mm slide.

Use `node tools/chad/walk.mjs poses11 --poses` to draw sixteen exact paired camera keys. This skips drawing between poses and still advances every tick.

## Ground contact and navy under the game light

[Compare Retro before and after in the same three lighting setups](review/grounded/Retro-lighting.jpg). The top row is before and the lower row is after. The original 390 × 844 game frames are [noon](review/grounded/retro/noon.png), [sunset](review/grounded/retro/sunset.png) and [night](review/grounded/retro/night.png). These capture the Low contact and exposure correction. They predate the changes to the upper sleeve.

Each shot had one active people shadow batch with three additional instances for the player. The other 23, 64 and 64 crowd instances stayed in the list. The extra instances did not multiply on a second render. Both ankles were 91 mm above the ground. The suit is now visibly navy against the black wall. The shirt retains warmer detail in the sunset. The contacts are subtle and the night shot retains very little separation between the soles and pavement. No change was made to the venue sky.

## Cold entry and map timing

The original cold Ultra attempt hit the eight-second limit under load. A second attempt with a local map server returned the original driver too. Both failures count. The optional preview now starts the portrait and surface maps with the actor chunk. Its timeout and fallback have not changed. It still requires all four images for Ultra and two for Retro. No images are requested for the standard driver.

The next cold Ultra attempt started in a fresh browser context with HTTP caching enabled, a local server and no seed request. The portrait preflight completed in 6,214 ms. A 5,322 ms main-thread task occupied most of the deadline. All four image decode requests began within 13 ms of entering the loader. Resource timing first reported the four transfers about 5.1 seconds later. Each took 286 to 324 ms. These data come from a shared software host. The run neither proves the cause of both earlier failures nor predicts an iPhone time.

The optional `--warm` flag on `tools/chad/place.mjs` prepares the maps on a separate same-origin page before a repeat test. It uses a separate folder with an explicit warm tag. The successful cold timing above did not use it.

## Revised rig checks

The updated 4,780,640-byte neutral GLB passed the static geometry, draw and allocation checks. The revised animation file had 721 matching times and transforms per track. The new bind meshes passed the four-level body check. All twelve Ultra and Retro silhouettes passed with differences of 0.745 to 1.187 percent by union area. The 120 outfit samples passed. Negative controls caught the 14 body faults, a wider Retro figure, the four budget defects, invalid sleeves, uncovered gloves and all thirty grey-hand samples. A second check retained 8.4 and 8.5 mm minimum contact distances at the jacket and detected bad elbow carriage, an overlap and misplaced fingers.

## Game comparison on the same sidewalk

[Compare the two model tiers](review/grounded/Driver-tiers.jpg) at noon, sunset and night. The upper row uses the Ultra model, the lower row Retro. Both worlds are on Low. [Before and after in Ultra](review/grounded/Ultra-lighting.jpg) shows the original colours and missing contacts above, and the revised version below. The native Ultra images are [noon](review/grounded/ultra/noon.png), [sunset](review/grounded/ultra/sunset.png) and [night](review/grounded/ultra/night.png).

Each recording used the standalone V&V page and the same 390 × 844 camera. The local venue advanced normally, including its cloud and guest movement. Both actors stood at a 91 mm ankle height in all three lighting setups. At noon 23 crowd patches shared the batch with the driver's three. Sunset and night had 64 other entries apiece. The second render of every frame left the count unchanged. All four Ultra surfaces and both Retro surfaces received the venue's light fill. No page error appeared.

These images predate the subsequent adjustment to the returning leg. The Ultra entry was cold and followed the preflight scheduling change. The earlier Retro entry used the first server setup. The pair cannot measure the relative cost of the two tiers.

## December sprint

The new clips cover one second at 4.1 m/s. They show the same sixty consecutive simulation poses from two cameras, at normal speed and 40 percent speed. The original front-and-profile clip predates these corrections. In [the comparison](review/Recovery.jpg) the earlier pose is on the left, the latest on the right. The top row is the landing. The second row is five ticks later as the heel lifts.

The trailing knee now stays behind the front knee at landing. Their projected separation in profile increased from 3 to 176 mm. The change ends before the returning shoe touches down. The supporting ankle is unchanged. Tracking the shoe mesh gave 311 consecutive ground samples and a maximum movement of 1.59 mm in a tick. Over an entire flat contact, the largest distance from a vertex's starting position was 1.01 mm. These figures apply to flat ground in the straight-line study.

All sixty source frames were distinct. Both 816 × 608 H.264 files decoded completely. The tightest visible margin was eleven pixels below the three-quarter figure. No clipping appeared in either view. The hard stop, turns on slopes, vehicle entry and real-time phone performance still need separate checks.

## December stops

Run `node tools/chad/braking.mjs --self-test` from the game directory to check the last 0.6 s of movement plus one second standing. It repeats the acceleration and cruising windows of the existing stride test, releases the stick at five points in the stride and samples the actual ankles and hip at 30 and 60 Hz. Late ankle speed includes the swing from 0.4 s into deceleration. It is different from travel while a foot is on the ground.

| Test | 30 Hz | 60 Hz |
| --- | ---: | ---: |
| Largest late ankle speed across five offsets | 3.79 m/s | 4.05 m/s |
| Original hip acceleration peak, first offset | 8.91 m/s² | 51.26 m/s² |
| Current hip acceleration peak, first offset | 9.89 m/s² | 24.41 m/s² |
| Ankle speed in the last 0.2 seconds at rest | 0.000 m/s | 0.000 m/s |

The five offsets cover part of one left-right cycle. A player can choose many more directions, stop times and step phases. The first 60 Hz stop still has a sharper vertical impulse than the remaining four. The early recordings predate this correction.

## The delivered animation in a fresh scene

[View the eight direct GLB poses](review/Chad-GLB-poses.png). From left to right the upper row shows standing, a walk, a jog and a sprint. The lower row shows the last step at 10.05, 10.50, 10.82 and 11.38 seconds. These are independent imports at normal perspective with no ground plane, game materials, shadow or studio correction. They show the bone animation available to an external application. Use the browser studio for the coat, facial and finger controls.

The importer read one 12-second clip on 27 tracks. The near model rendered 44,924 triangles in four calls. The console recorded no errors. The original GLB camera was at 5.25 m and a vertical 23° field of view. Production Vite and single-file packaging passed. The game chunk still triggers the large-chunk warning. All three embedded scripts parsed. The character chunk contained the final step and the host still referenced its callbacks. The portrait card and four map files matched their individual source bytes. The existing Rovente door geometry test passed 41 poses and tight-bay clearance on each of phone and high quality. That run did not select the optional locked garage card.

## December silhouette and sleeve trials

[Current front, three-quarter, side and back](review/fit/Standing.png) · [A, B and C for each standing view](review/fit/Sleeves.png) · [Measurements](review/fit/proportions.txt)

The unaltered camera in the new full figure sheet uses identical distance, aim, tilt, angle and dimensions to the four original reference frames. The second sheet is a diagnostic. Each group of three shows the existing sleeve, a 13.5 mm outer sleeve taper with a relaxed elbow and then the same taper with more space at the cuff. Each uses 90 idle ticks and the silhouette pass from the outline test. B closes the gap between the cuff and coat. C restores it with the watch wrist 31 mm farther forward than A. Both are unapproved experiments. The first attempt at feeding the masks to ImageMagick through the child process was blocked. Reading the same masks from files worked.

Run `node tools/chad/proportion.mjs` for the skin and coat sections. The 1,879.3 mm figure has a 156.4 mm head breadth, 238.7 mm chin to crown and 7.87 head heights. The [adult male reference, Exhibit 5.12.3.2.1](https://hf.tc.faa.gov/publications/2016-12-human-factors-design-standard/full_text.pdf#page=539) gives 143 to 161 mm and 218 to 247 mm from the fifth through 95th percentiles. His shoulder joints remain 448 mm apart. Cloth spans 523.5 mm at 30 mm above the joints, 565.9 mm through them and 620.4 mm across the upper sleeves 100 mm below them. A comparison of a sleeve seam with a bare shoulder would overstate anatomical width. The chin is 15.3 mm above the highest collar point. The face, skeleton and traps are unchanged.

## January 1 · Shoulder lead and last step

The current rig uses C from [the sleeve study](review/fit/Sleeves.png). The sleeve keeps its inner seam, shoulder cap and cuff. Only the outside of the bicep tapers, by up to 13.5 mm. The watch hand rests slightly farther forward than his right hand. He keeps his chin up in the walk. As the front shoe lands, the opposite arm holds its silhouette for a moment and then passes through the middle faster. Elbow and wrist changes follow the upper arm. The curves are original.

At 60 Hz the forward and backward range of the left wrist changed from 515 to 555 mm at a walk, from 580 to 613 mm at a jog and from 628 to 662 mm in a sprint. The elbow angle spans 75 to 108 degrees in the jog. The measured step rates at 1.3, 2.7 and 4.0 m/s are 100, 159 and 179 steps/min, respectively. Within each gait the change across frame rates was at most 0.01 steps/min after rounding.

The original stop at 120 Hz failed the existing 30 m/s² limit. Frame 118 after release showed the problem. While the shoe was on the floor, the knee extension limit held the hips down. As the shoe lifted, the entire first rise happened in one tick. The new step retains the vertical velocity the body actually reached before asking it to rise. The adjustment acts before leg placement, so the reach limit still has the final say. A separate dip near the end of a full sprint stride occurred at the instant the rear leg straightened. An extra 1.5 degrees of heel lift at running speed made room for that knee.

| Measurement | 30 Hz | 60 Hz | 120 Hz |
| --- | ---: | ---: | ---: |
| Old sprint peak relative hip acceleration, m/s² | 4.72 | 10.00 | 36.34 |
| New sprint peak relative hip acceleration, m/s² | 4.72 | 4.91 | 4.95 |
| Old 0.6-second stop at first offset, peak m/s² | 9.89 | 24.41 | 58.55 |
| New 0.6-second stop at first offset, peak m/s² | 9.88 | 12.11 | 25.65 |
| Greatest movement across a flat shoe plant, mm | 0.07 | 0.06 | 2.81 |
| Greatest movement per consecutive contact sample during sprint, mm | 1.17 | 1.59 | 3.51 |

Reproduce with `node tools/chad/stride-check.mjs --self-test` and `node tools/chad/stance.mjs --self-test`. Both now cover 30, 60 and 120 Hz. The opposition test measures wrist and foot timing in the actual skeleton. The contact test evaluates all qualifying vertices of both shoes, including the toe during roll. The deliberate slide, frozen joints, lost opposition, missing sprint drive, lost shoulder turn, sudden hip movement and incomplete stop were rejected. Sampling at 120 Hz is a simulation check. It does not establish a phone rendering rate.

## January 1 · Lower camera comparison and portable studio

The [lower camera reference](review/fit/Chad-wrist-preview.mp4) uses the January sleeve, hands, shoulder and braking changes. Its two angles share a 60 Hz animation clock. It predates the last 1.5 degrees of sprint heel lift. The studio render is a review of the moving actor under neutral light. There is no speed ramp in the video. The earlier 60 fps sprint loop and the 30-second car scene are separate studies.

All 288 source images were reviewed on six two-second sheets. Each shows both views. Every source image has a distinct file hash and a full-height figure on each side. Per-edge minimum clearances are 57, 35, 89, 11 pixels on the left and 38, 37, 31, 30 on the right, ordered left, top, right, bottom. The silent 816 × 608 H.264 clip decoded completely at 24 fps for 12.000 s. Its 2,790,604 bytes have SHA-256 5f0b0043e637289c25e7252f436547f9c06a95f19ceaf83e2bccc588abc4c1d2.

The new sleeve and wrist pose also passed the 100-pose contact check. The nearest fingertip was 8.4 mm from the right button centre and 8.5 mm from the left reference point. This tests proximity and rejects an intersection. It does not simulate a button passing through cloth.

To capture the current revision with the final heel adjustment at the original review camera, run the following from the game directory. A fresh capture produces a new file. Add `--chest` to the first command for the portable viewer angle.

```sh
node tools/chad/walk.mjs walk-next --quarter
python3 tools/chad/review-reel.py tests/out/chad/walk-next --paired
```

[The chest-height review](review/fit/Chest-height.png) uses the active actor as he stands when the page opens. In all four views the camera is 1.42 m above the floor and the lens is 5.07 m from its aim point. The file [chest.json](review/fit/chest.json) records the angles, render costs and page hash. Use `node tools/chad/review.mjs --body --set=chest24 --chest` to reproduce it. Compare with [the preceding neck at the same height](review/fit/Chest-before-jaw.png). Use the original unaltered camera for direct measurements against the old rig.

## January 1 · Jaw, neck and quick changes of direction

[Isolated three-way comparison](review/fit/Jaw-trials.png) · [Original above, chosen treatment below](review/fit/Jaw.png)

The original profile had a sharp join under the jaw. Increasing the depth of the upper throat alone made the nape too thick. A shadow that depended on the angle around the neck also produced a slight band. The chosen version uses the centre of the throat to soften the turn into the chin. The shadow height follows the depth of each point on the skin up toward the ear. The collar and the head itself are unchanged. The three lenses and lighting match by column. Each picture uses the actual game rig.

The neutral body check still reports 1,879.31 mm standing height, 7.872 head lengths and a 448 mm shoulder joint span. Each of the 12 silhouette comparisons passed. The changed portion of the union occupied 0.699 to 1.209 percent. The primitive and map estimates remain in the table above.

An additional test moved at 1.3, 2.7 and 4.3 m/s, released instantly, restarted after 0.2 seconds, released again and ran through a 90-degree turn. The test reads each arm's local rotation so a body turn cannot be mistaken for a wrist snap.

| Maximum angle in one frame | 30 Hz | 60 Hz | 120 Hz |
| --- | ---: | ---: | ---: |
| Upper arm | 15.72° | 7.84° | 3.93° |
| Elbow | 16.95° | 9.56° | 4.85° |
| Wrist | 2.68° | 1.46° | 0.78° |

Run `node tools/chad/interruptions.mjs --self-test` for the same path and three deliberate joint faults at each rate. The 30 Hz case supplies two simulation positions per rendered update. The check tests rotational continuity. It does not establish zero foot travel during a turn.

The consistency check rejected the old neutral body paired with the refined moving body even though the neutral files had equal lengths. The matching exports have identical Ultra vertex and skin data, 26 joint names, inverse bind transforms and two portrait images. The moving export contains 721 keys on each of 27 tracks. The test also rejected altered geometry and a missing track in memory. The portable HTML and recording pages were byte-identical. Reproduce with `node tools/chad/kit-check.mjs tests/out/chad/viewer23 tests/out/chad/walk24 --self-test` after generating both pages and both GLBs.

Before the throat correction the browser touch run traversed 19 states in portrait and landscape, including both eyewear choices. The layouts fit. On this host the fixed wall-clock delay sometimes captured a movement before the requested one had begun. In particular, Wave still showed the preceding Run. The optional `--settled` flag for turntable-check.mjs counts time in actual rendered frames so gestures have time to start on a slow host.

## January 1 · Refined body checks

| Command or check | Result on the refined figure |
| --- | --- |
| `node tests/chad-body.mjs` | Passed at all four detail levels. The earlier negative-control run caught 14 deliberately damaged properties. |
| `node tests/chad-looks.mjs` | Passed all 12 bind outlines, 0.699 to 1.209 percent disagreement. The deliberately broadened Retro version failed in the earlier test. |
| `node tests/chad-cost.mjs --self-test` | Passed all static limits and rejected a missing level, larger far geometry, another far draw and the wrong Retro maps. |
| `node tests/chad-bend.mjs --self-test` | Passed 704 actual poses in 1,868 ticks at 60 Hz. All four deliberate faults detected. |
| `node tests/chad-outfits.mjs --self-test` | Passed 120 poses. Broken sleeves and missing glove coverage were rejected. |
| `node tests/chad-skin.mjs --self-test` | Passed in Ultra and Retro and rejected all 30 grey-material samples. The first invocation could not launch its Python decoder. See skin24retry for the unchanged rerun with subprocess access. |
| `node tests/chad-fallback.mjs --self-test` | Passed 13 cases and detected eight deliberate failures. This simulates resource failures. |
| `node tools/chad/contact.mjs --self-test` | Passed 100 close poses and all deliberate contact errors. |
| `node tools/chad/braking.mjs --self-test` | Passed five release times per rate at 30, 60 and 120 Hz on the final stride before the throat change. All 15 final ankle speeds printed as 0.000 m/s. Peak relative hip acceleration was 25.65 m/s². |
| `node tools/chad/interruptions.mjs --self-test` | All three rates passed. The injected shoulder, elbow and wrist snaps were detected. |

The bend test made 125,312 projected neck and shirt checks plus 42,240 wrist and cuff checks. The worst signed gap was −1.93 mm. None of the 1,220 exposed hand points per pose entered the coat or trousers. The most compressed sampled section retained 59.2 percent of the bind area. The lowest sole reached 0.63 mm below the floor. A vertex within 4 mm of the ground travelled up to 31.53 mm across samples. This last measure includes rolling and movement off the ground. It is separate from the flat-plant test. The earlier process labelled arm22 still held the previous body and was cancelled. See arm24 for the completed run.

The host timing check used twelve batches of sixty updates after warming a single actor. The table gives mean / slowest batch, in milliseconds of process CPU per update. Uploads and drawing are excluded. Several batches exceed 1 ms.

| Action | Ultra | Retro |
| --- | ---: | ---: |
| Idle | 0.462 / 0.965 | 0.821 / 5.078 |
| Walk | 0.888 / 3.646 | 0.271 / 0.699 |
| Jog | 0.117 / 0.194 | 0.268 / 0.902 |
| Sprint | 0.363 / 2.051 | 0.115 / 0.200 |
| Talk | 0.358 / 1.808 | 0.358 / 1.666 |

The game still needs a physical iPhone measurement of CPU, frame pacing, first appearance, thermal behaviour and total memory. Tap tests here use a mobile browser profile. The final rig uses the existing animation system on its own branch. Part 3 also revises `src/onfoot/people/anim.ts`. In a later integration keep the `driverStride` path exclusive to the real driver. It already eases his arms separately. Avoid applying the regular actor's arm easing to him a second time. The current Part 4 callbacks accept tuple axes. Part 3's `rotate` helper takes a Vector3. Preserve its reusable unit axes when combining the two. Retest the two-position 30 Hz path including the walking flag and the seat transfers. No merge between these worktrees is implied by the results above.

The revised 3,641,872-byte [animated export was opened in an independent scene](review/Chad-GLB-poses.png). I reviewed eight actual poses spanning idle, walk, jog, sprint, brake and stop. The browser reported a 12-second clip with 27 tracks, 44,924 triangles and four calls. It raised no errors. The left wrist position ranged from 0.869 m to 1.228 m in these samples. The GLB carries the body, wrist and main knuckle tracks. The HTML also bends the middle joints of the fingers and animates the cloth, hair and face.

## January 1 · Existing Luna checks

Both unassisted runs of `tests/luna-cases.mjs` failed to load. Node cannot resolve the extensionless `../platform` import in `src/ultra/bridge.ts`. The same fault was present on the base revision. A separate test harness resolved only that specifier to the existing `../platform.ts` file. With this resolver the unaltered Node test file passed with the switch off and again with it on. The application, purchase rules and tests remained untouched. The output counts one test file per pass. This workaround does not fix the documented launch command.

The supplemental resolver in the archive is `checks/platform-only.mjs`. To repeat the supplemental runs from the game directory, set `resolver` to its extracted path.

```sh
LUNA_SWITCH=off node --import "$resolver" --import ./tests/luna-on.mjs --experimental-strip-types --no-warnings --test tests/luna-cases.mjs
LUNA_SWITCH=on node --import "$resolver" --import ./tests/luna-on.mjs --experimental-strip-types --no-warnings --test tests/luna-cases.mjs
```

The separate `luna-markup.mjs` check still fails the original `26 · 170 cm Locked` expectation. The screen uses feet and inches and a different lock placement. This discrepancy also appeared on the base revision.

## January 1 · Matched cameras

[Original above and current below](review/rooftop/Before-and-after.png) · [Equal head camera distances](review/rooftop/Head-comparison.png) · [Ultra and Retro together](review/rooftop/Ultra-Retro.png) · [Both eyewear states](review/rooftop/Matched-portraits.png) · [Ultra, Retro, Mid and Far](review/rooftop/Levels.png)

The frozen neutral body uses the original 24-degree lens, 464 × 870 pixels per angle, at 5.07 m. The four binding poses let the arm length and shoulder breadth be compared directly. The old and current head comparison uses the same 1.344 m camera distance for both faces. The separate four-level and eyewear studies use their own closer lenses. The portrait pose has a slight smirk. No facial shapes or joints were changed between its glasses and no-glasses images.

These stills are useful for comparing geometry. Use the chest-height studio and film to see his actual resting posture, wrist bend and stride. At the very lowest level the hand is a single simplified shape and the shoes and shoulders show their facets. The closer levels keep the separate fingers and the stubble.

## January 1 · Seated camera in the standalone viewer

[Original seated crop](review/fit/Seat-before.png) · [Corrected portrait](review/fit/Seat.png) · [Corrected landscape](review/fit/Seat-wide.png) · [Standing again](review/fit/Seat-rise.png)

The first 19-state pass waited for actual rendered frames. I reviewed each image. The 34-frame sit showed a problem in portrait. Both shoes touched the lower edge of the canvas. In the standalone page the camera now follows up to 19 cm of the seated hip drop, easing to the usual view as he rises. No game camera or recorded walk camera was adjusted.

| Touch state | Size | Bottom clearance |
| --- | --- | ---: |
| Earlier sit | 390 × 844 | 0 px |
| Revised sit | 390 × 844 | 45 px |
| Revised sit | 844 × 390 | 29 px |
| After tapping Idle | 844 × 390 | 18 px |

The last image shows the shoes back at the original standing margin. His hands are still settling. The viewer shows the seated animation in isolation, without a chair. This test measures framing and cannot verify a seat in the car.

```sh
node tools/chad/turntable-check.mjs tests/out/chad/seat25 --seat --before=docs/chad/review/fit/Seat-before.png
```

The game's updated production build completed successfully with levels, TypeScript, 1,007 transformed Vite modules and the single-file packer. Vite warned that some chunks exceed 4,000 kB after minification. The packer reported 12,402 KB of JavaScript plus 31 chunks of 14,350 KB collectively, 499.6 KB CSS and 14,929.1 KB of inlined images. Those are whole-game figures.

The production package check parsed all three script sections. The optional driver registration, lazy load, memory fallback, final footstep and lamp contact hooks were present. Five shipped WebPs matched their source bytes, including the 13,252-byte card, for 1,242,434 bytes in total. The in-memory negative controls removed the lazy request and changed one byte of the portrait. Both faults were detected. Node emitted its standard experimental VM module warning. This static check validates the package contents. It cannot measure first selection time on a phone.

```sh
node --experimental-vm-modules tools/chad/package-check.mjs --self-test
```


## January 1 · Release evidence

The v14 seating page, four-tier comparison page and motion replay page are byte-identical at 3,694,089 bytes. SHA-256 is f6bb2e8f8884c3b29ae2ef4d0bc69d404982dce95ae55761961429f14cabd0d7. The movement replay advanced the same actor through all intermediate simulation ticks. Its 16 requested images matched the original paired recording source JPEGs exactly. This is a sample against the full film. The archive contains the original film and the 16 new images. The GLB geometry, inverse binds and motion channels passed their checks again.

```sh
node tools/chad/walk.mjs poses25 --poses --chest
node tools/chad/kit-check.mjs tests/out/chad/seat25 tests/out/chad/poses25 --self-test
```

The full unchanged seated skirt test was still running at this checkpoint. The level 0 lace dress passed the bar stool case with 49 views. This is one of 135 rows. Other unverified commands and device items remain open.

## January 1 · Tight reversal and slow draws

The previous straight-line and arm tests missed a serious cornering fault. With the actual controller the rear heel could roll up as the direction passed through zero. A change to the support interval could also leave a shoe planted until the knee locked, then skip part of the other swing. A missed draw could lose two whole controller positions. I retained the original [failed comparison](review/turn/before.txt) and [corrected run](review/turn/after.txt). These are the measurement lines from the probes. The temporary skeleton-only tuning script initially omitted its final assertion import. I corrected that script and relied on the separate dressed-driver checks below for acceptance.

The controller keeps two additional positions in a pair of reusable slots. The new driver uses the walking state and heading from each intervening 60 Hz step. In a sharp bend the following shoe releases earlier, the moving leg finishes in physical time and the sole flattens as the direction changes. The ordinary cast keeps its existing animator path. This branch does not change stick handling, travel speeds or the body meshes.

| Test, both Ultra and Retro | Previous | Corrected | Limit |
| --- | ---: | ---: | ---: |
| Largest root displacement between 60 Hz poses | 39.239 mm | 20.382 mm | <24 mm |
| Largest limb rotation between 60 Hz poses | 40.278° | 21.943° | <24° |
| Matched root displacement after dropped draws | 636.276 mm | 0.000 mm | <1 mm |
| Matched rotation after dropped draws | 180.000° | 0.00001° | <1° |

The test moves the real player on unobstructed level ground at 60 Hz. The main trace has 300 ticks, with a reversal at tick 92, a sharp corner and a stop and restart. The delayed pass groups three or four simulation ticks into one draw seven times. It has 282 comparable positions. A further nine timings repeat the reversal from tick 79 through 103 in three-tick increments. Both intentional faults, a displaced root and a snapped shin, were rejected in both tiers. See [negative controls](review/turn/injected.txt).

A second problem appeared when the display drew one controller tick twice. The [120 Hz corner](review/turn/repeat-before.txt) diverged from 60 Hz by 44.773 mm and 85.255°. The replacement driver now stores its clean pose before any venue hand gesture. It restores that pose on a repeated controller tick. [Both display rates](review/turn/repeat-after.txt) matched at the printed precision. The [12 final comparisons](review/turn/rates.txt) include 25 seconds of standing, a two-second run and a six-second turn with braking and restart. In the turning case each alternate rate redraws the frozen pose 12 times at seconds two and four. The largest standing differences were 0.0155 mm and 0.2257°. Run and turn differences were below 0.0001 mm and 0.0001° at 30 and 120 Hz. An inserted 30 mm shift was rejected in each case. These compare animation states at common times. They do not establish phone frame delivery.

```sh
node tests/chad-reversal.mjs --self-test
node tests/chad-rate.mjs --self-test
node tools/chad/interruptions.mjs --self-test
```

The animated GLB rebuilt with exactly the same SHA-256 as before the corner changes. It contains the original straight-line walk, jog and sprint. The steering cases require the interactive player. The earlier v14 handoff predates the reversal and redraw changes. When joining Part 3, keep a single copy of the two controller samples, player clock and pose storage.


## January 1 · Initial menu and first touch

The [portrait menu](review/rooftop/phone/menu.png) is a 390 × 844 phone-sized browser capture from the production code at 456971d32. That build predates the corner adjustment. It used the low-cost scene setting with the Ultra replacement explicitly requested. Without manually preloading or reselecting, the [image check](review/rooftop/phone/menu.json) recorded the new 320 × 400 asset as loaded when the menu opened. The upper-right circular control has a clear dark frame and hair silhouette. Some content below the navigation is visible at the bottom edge. The layout was left unchanged.

The latest reversal probe repeated the same 20.382 mm and 21.943° peaks and the seven delayed-draw measurements for both tiers after the separate display-clock correction. Its text results matched the preceding run byte for byte. The latest interactive page measures 3,695,453 bytes with SHA-256 e435cd4b7db21ee7c5e49530488f91f1bd6b3180f09c1e2d84af6bc6e7f7afd7.

## January 1 · Original cast movement

Run `node tools/chad/cast-poses.mjs --self-test` in a checkout containing the original revision. The tool reads the reference Player and Animator from Git at 55addddc6 and compares them with the new classes running without the replacement stride. Each pair uses the same game skeleton and body settings. Luna uses her own rig. Each driver waits, walks, accelerates, reverses, changes direction, brakes and restarts over five seconds at 30, 60 and 120 Hz.

The [recorded result](review/turn/cast.txt) covers all six base characters plus the original Chad, Chadaline and Luna. All 9,450 matched poses had identical finite positions, rotations and player state, 1,786,050 values in total. The comparator detected a millimetre of inserted hand displacement at each rate on every skeleton. The test stops at the animator, before the independent cloth, fingers, faces and renderer. Full-frame pixel equality and venue interactions remain unverified.


## January 1 · Production picker and latest replay

The [first selection](review/rooftop/phone/first-selection.png) opened the full model on one tap of the menu portrait. The [settled picker](review/rooftop/phone/picker.png) and [wide view](review/rooftop/phone/picker-wide.png) kept him. The 390 × 844 panel shows the full body. In the 844 × 390 viewport the stage extends below the fold at the initial scroll position. The pack portrait passed the 320 × 400 asset check but its card itself was below the viewport. The menu has not been redesigned. The remaining four pictures reposition the existing game canvas for an unobstructed view. The actor, lens settings and lighting stayed under game control.

[Front](review/rooftop/phone/chad-front.png) · [Three-quarter](review/rooftop/phone/chad-three-quarter.png) · [Profile](review/rooftop/phone/chad-side.png) · [Back](review/rooftop/phone/chad-back.png) · [Capture data](review/rooftop/phone/capture.json)

The previous initial-load issue did not reproduce in this test. All five WebP paths returned successfully. The observer saw one new Chad in four meshes, 44,924 triangles, on first appearance and after all four rotations. No page or recorded shader errors were reported. The picker reported 2,907 ms construction under heavy software-rendering load. This is still a hitch risk, with physical phone timing outstanding. The receipt checker rejected late replacement, a stale icon, an incorrect orientation and a changed triangle count in the back view.

```sh
node tools/chad/stage.mjs dist/top-speed-ultra.html tests/out/chad/phone low --model=ultra --phone
node tools/chad/stage-check.mjs docs/chad/review/rooftop/phone --self-test
```

The updated viewer and the latest paired replay page were identical at SHA-256 e435cd4b7db21ee7c5e49530488f91f1bd6b3180f09c1e2d84af6bc6e7f7afd7. The same 16 sampled views matched the original film sources byte for byte. The neutral and moving assets shared their Ultra geometry, 26 joints, bind transforms and two images. All 27 tracks retained 721 keys. A deleted track and changed geometry were each rejected. The interactive viewer and the film show straight-line motion, with reversals checked separately against the game controller.

## January 1 · Updated production package

The production build of the c87186d02 motion code completed. The unchanged levels step, TypeScript, Vite and single-file converter all passed. Vite issued the large chunk warning. The complete HTML SHA-256 is e99e16339ed90647b395284cbe4affde9edba7d866f6e7bb14fd290f579bdfc8. The refreshed package checker parsed all three embedded scripts and verified the optional actor, foot solver, controller history, repeated-pose cache and lamp contact calls. All five packaged WebP files matched their sources.

The earlier production build was deliberately tested against the new requirements. It failed because the redraw cache was absent. The updated build passed, detecting the four in-memory faults of a deleted actor request, removed controller history, missing pose storage and changed portrait. The earlier production menu pictures remain separate from this static file check. No further device performance or venue checks are implied.

```sh
npm run build
node --experimental-vm-modules tools/chad/package-check.mjs --self-test
```

## January 1 · Owner's running reference and 15 cm step

In the eight-second recording the heels turn up behind the runner, the forward arm rises near the collar and the rear elbow opens. The stride repeats in about 35 to 38 ticks at 60 Hz. Chad's movement uses original procedural curves. I used the recording for visual timing only. The walk keeps its small shoulder turn, delayed wrist and relaxed fingers. At a run the elbow folds on the way forward, the hand comes closer to his shirt and the back foot rolls farther onto the toe.

| Measured at steady pace | Earlier | Revised |
| --- | ---: | ---: |
| Full player run cycle at 60 Hz | 44.31 ticks | 37.26 ticks |
| Running steps per second | 2.708 | 3.221 |
| Highest sole angle | 52.6° | 61.7° |
| Left and right knuckles below the collar at the top of the swing | 220 and 209 mm | 28 and 15 mm |
| Left and right wrists from chest centre at that point | 149 and 146 mm | 120 and 118 mm |
| Walking steps per second at 1.3 m/s | 1.669 | 1.669 |

[Earlier measurements](review/steps/earlier-stride.txt) · [Current dress rigs](review/steps/stride.txt)

The controller, collision grid and input remain unchanged. For the replacement driver I sample four points on each shoe and keep a 20 mm heel allowance. The body can travel to a different height while each shoe stays on its own supporting surface. The walk begins moving across an ascending edge at 22% of its swing, then eases forward over the whole remaining arc. At a run it moves ahead earlier. A descending shoe finishes lowering even if the gait clock has just reached stance. Keeping the shin in the knee plane removes a possible half-turn as the leg folds.

The [earlier controller test](review/steps/earlier-kerb.txt) failed 12 of 16 cases. The numbers include an immediate 150 mm drop on an elevated initial placement. Both flat controls in both graphics tiers passed. On the upward running approach the first version placed part of the shoe 138 mm into the step. An intermediate solution briefly jumped by 256 mm across a diagonal edge. Checking the longer approach revealed that fault. The revised walk traversed at most 104 mm horizontally on the same trial, with 13.30° maximum change at the shin.

The [fresh contact test](review/steps/kerb.txt) passed 96 of 96. It covers two starts separated by three metres, both tiers, walking and running, level ground, ascent, descent and diagonal ascent. It evaluates 49 outsole positions per Ultra shoe and 15 per Retro shoe, after skinning, with no measured penetration to the displayed precision of 0.0001 mm. The 60 Hz controller runs at all presentation rates. Duplicate 120 Hz presentations share a single controller pose. The highest observed vertical hip speeds were 1.415 m/s at 30 Hz and 1.652 m/s at 60 and 120 Hz. Maximum adjacent shin rotation was 31.46° at 30 Hz and 22.52° at 60 and 120 Hz. The diagonal is an upward crossing. These synthetic routes do not establish every venue step or arbitrary reversing on a kerb.

```sh
node tests/chad-running.mjs --self-test
node tests/chad-kerb.mjs --self-test --all-rates
```

The checks rejected buried soles, a large pelvis drop, a flipped knee, fixed shoulders, slow cadence, low sole recovery, a low hand and a locked elbow. These are simulated faults applied to measurements. The contact and timing checks are independent of scene rendering and cannot determine iPhone frame rate.

The [new moving rig](review/steps/motion.txt) and [page check](review/steps/viewer.txt) ran after the last contact change. All 27 tracks have 721 keys. The source of this recording and the self-contained viewer are byte-identical. The neutral rig still carries the same four levels and portrait maps.

In the [reversal test](review/steps/reversal.txt), ten different reversal timings reached 20.472 mm at the pelvis and 22.926° at the most mobile joint. Both stayed below the 24 mm and 24° limits for a single 60 Hz tick. Delaying seven draws by three or four ticks produced identical results to the displayed precision on both tiers.

[Draw-rate comparisons](review/steps/rates.txt) covered 25 seconds standing, a straight run and the mixed turning and stopping route. All twelve comparisons with the 60 Hz presentation passed the existing bounds. The largest positional difference was 0.0155 mm and the largest angle difference was 0.2257°, both while standing. Paused and repeated frames were included.

## January 1 · Paired film from the latest viewer

The [new film](review/Chad-run.mp4) has one silent H.264 stream at 816 × 608, 24 fps for 12.000 seconds. I reviewed all 288 distinct frames on six sheets, plus selected poses at full resolution. Both silhouettes stayed within their panels. The nearest clearance was nine pixels below the three-quarter view and 22 pixels in front of the profile. The independent decode passed. All 16 matched samples from the earlier running trial were byte-identical after the final corrections for diagonal travel and heel clearance. This is a controlled studio performance on a flat surface. The separate kerb checks use a real Player on a synthetic grid.

The face and suit still read as Chad. He looks like a stylised adult, particularly when the shoulders turn and the back elbow opens. The black side part remains clear in the three-quarter view. Fine stubble reads more as a shadow at film scale. When I cover the face, the long stride and rising heel convey weight. When I cover the body, the glasses frame, jaw and chin remain clear. The suit has visible weight through the shoulder and sleeve, with a more rigid lower hem. The running hand curls where the old version showed a wide flat palm. The five main visual reservations are the raised profile lapel, dark jaw shadow, slightly posed hand at the slowest walk, rigid lower hem and uniform hair sheen. The separate lapel trial is excluded.

```sh
node tools/chad/build.mjs --out tests/out/chad/viewer42
node tools/chad/movement.mjs
node tools/chad/walk.mjs walk42 --quarter --chest
node tools/chad/kit-check.mjs tests/out/chad/viewer42 tests/out/chad/walk42 --self-test
python3 tools/chad/review-reel.py tests/out/chad/walk42 --paired
```

## January 1 · Production package with pavement contacts

The [new game package](review/steps/package.txt) was built from the movement at 9fe4fe58d. Its HTML SHA-256 is 40085a7eb6c3f5ccfaa3d1baeaeca58955c4edd91ece2e1409c4f60bff2a6c1f. The unchanged command ran the level bake, TypeScript, Vite with 1,008 transformed modules and the single-file packer. The optional driver and its fallback are present. All five graphics files including the card match their sources. Together they occupy 1,242,434 bytes. The model remains off by default.

The [prior package](review/steps/prior-package.txt) correctly failed because it did not include the new elevation method. In the fresh package the checks also detected a removed driver request, missing controller history, missing redraw cache, disconnected foot height callback, omitted height solver and one changed portrait byte.

```sh
npm run build
node --experimental-vm-modules tools/chad/package-check.mjs --self-test
```

The movement and step tests above use the last change. The earlier wardrobe, original-cast and device caveats still apply. No physical iPhone measurements or live car transfer are claimed. The unmodified Luna seating test has recorded 14 passing rows out of 135 so far.

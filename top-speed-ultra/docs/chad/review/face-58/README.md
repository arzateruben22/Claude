# Chad at night

[With sunglasses](Chad-frames.jpg) · [Without sunglasses](Chad.jpg) · [Turn in both looks](Chad.mp4) · [Same head under studio lights](sculpt.jpg)

![Rooftop study with and without frames](pair.jpg)

These two stills use the game mesh with the studio's rooftop, reflection and illustration passes. The drawing supplied by the owner guided the shape. The changing light in the actual venue is a separate check.

## What changed

The front wave now turns back into the temple at different heights. I shifted triangles from the hidden return surfaces to the larger turns, tapered the reflections at the roots and varied the direction of the fine strands in the original texture. The sideburns, ear and neck keep the shape from 57. The light on the temples, face, throat and hands follows the existing venue fill. The extra reflection on dark hair is confined to the head material.

[57 left, 58 right at four angles](comparison.jpg) · [Side by side](profile.jpg) · [Earlier side view and two revisions](profiles.jpg) · [Above the part and under the frames](crown.jpg) · [Eight angles](angles.jpg) · [Two tiers](tiers.jpg)

## Checks

The film lasts 8.5 seconds at 24 fps. I reviewed the 204 frames on contact sheets and examined the larger turns, eyes and glasses change. [Twelve samples](contact.jpg) · [Blink and profile](motion.jpg). The GLB is a skinned model with four neutral scenes. [Independent import](glb.jpg). Animation lives in the game and viewer. [Phone viewport](phone.png).

| Model | 57 triangles | 58 triangles | Limit | Primitives | WebP bytes | RGBA8 with mips |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ultra | 44,954 | 44,992 | 45,000 | 4 | 963,176 | 13,981,016 |
| Retro | 14,238 | 14,238 | 15,000 | 2 | 154,450 | 3,495,256 |
| Mid | 10,526 | 10,526 | 12,000 | 2 | 154,450 | 3,495,256 |
| Far | 2,496 | 2,496 | 2,500 | 1 | 154,450 | 3,495,256 |

Primitives count the model once. A reflected or shadow view can draw it again. The texture column is a calculated cost for the maps used at that detail, excluding staging, renderer allocations and the separate lite pair that Ultra can load. No device performance claim follows from it.

The [two venue material checks](lighting-tests.txt) use the actual wrappers for the bar and Lot 57. They verify the order of the fill and reflection, original textures and stable cache keys. The host test initially imported a prop as an empty object. Using a URL for GLB imports in this check fixed the fixture. Five deliberate defects per surface and tier were rejected. The late start records for [Retro one](retro-late.json) and [Retro two](retro-again.json) show why the existing eight-second deadline selected the fallback, even with the image bytes cached.

[Source and reuse](../../SOURCES.md) · [Earlier review](../face-57/README.md)

[Geometry tests](geometry.txt) · [Pose and fallback results](poses.txt) · [Production build and package](build.txt)

The isolated production build passed with the existing chunk size warning. All five WebP files matched the source, 1,132,330 bytes including the portrait card. The original character stays available. This preview requires explicit activation.

## Integration rehearsal

A throwaway copy based on 65b3b8bd5 built the standalone club at 4,606,810 bytes to the precision reported by Vite. It included earlier city, motion and driver snapshots, before the last wisps, later dialogue and pickup edits. Three files needed manual decisions. I kept the motion implementation of player history and its floor callback in the on-foot entry point. Regular people used the motion animator. The fitted driver imported its own copy of the earlier driver animator. The result is a compile experiment only. It does not verify interactions or the latest branch tips. No branches were merged.

## Thirty seconds with the driver

[Play the sequence](Chad-30s.mp4) · [Contact sheet](sequence.jpg) · [Frame counts and encoding](sequence.json)

The Rossini and its door rig are staged for the camera. The driver steps out, brings his hands to his jacket button, walks, waves, forms two lines of silent speech, runs, slows down and checks his watch. The jacket stays in its cut throughout the button gesture. This sequence does not measure the cost or timing of a live transition.

The simulation ran at 60 Hz. The silent H.264 film decodes to 600 frames at 20 fps, 832 by 468, 30 seconds. All 600 input pictures were distinct. I inspected two 300-frame sheets and selected larger views. The small frames establish the timing and silhouette. They cannot certify every fingertip or contact point.

## Download and compare

[Viewer, GLB and both films](Chad-3D.zip) · [Original pictures and lighting comparisons](Chad-Portraits.zip) · [Verification](review.txt)

Extract both archives before opening them. Chad.html has the interactive controls. The GLB contains four neutral skinned scenes. Use the viewer or the films for motion. The second download contains the rooftop portraits and six 390 by 844 venue captures. The studio and game lighting are intentionally different.

![Previous version, first bounce, final hair reflection](three.jpg)

At 22:00 in the standalone club the earlier driver loses almost the entire crest in shadow. The middle image adds the face and neck bounce. The final one picks up cool reflections along the individual sweeps. The last two images use the same mesh and camera. The middle and right forehead and cheek stay close. The median code value on the crest rises from 6.2 to 12.8 and the cheek stays at 53.4. Moving clouds and small differences in timing make comparison with the oldest version less controlled. See [pixel samples](exposure.txt).

The final shader samples the packed strand area only. No extra material, image, light or draw. [Mesh checks](lighting-tests.txt) distinguish the individual hair coordinates from all other vertex ranges. The far mesh has no independent portrait shader. The first check expected a separate head there and failed. The corrected test checks that the merged far shader excludes the effect.

[Day, sunset and night](venue.jpg) · [Earlier and latest night renders](night.jpg) · [Ultra data](ultra/frames.json) · [Retro data](retro/frames.json)

These are actual standalone venue renders with cached maps. For the final comparison the candidate shader text was substituted directly in the compiled club and the same change applied to the source. The Retro renderer process recorded success. Its surrounding shell reported an inconsistent exit status, so the saved records were independently checked for actor selection, time, feet, contacts, lamp response and errors. The corresponding night screenshots were inspected. Three delayed Retro starts and one delayed Ultra start during the study used the original driver as intended. None of the captures establishes a cold-start guarantee.

The forelock is still tidier than the reference. The stylized cheek and ear read more clearly on the roof than in the club. Retro has a coarse hair part, the sunset is hot on the collar, and the lower suit remains dark at night. The original character is still the default.

## Gaze and update cost

The packed viewer and source include one more CPU change. Rows of the same eye share the same lid curves. The model evaluates the fixed parts once and sends only the changing attributes when the iris moves. Blinks, speech and facial expressions still update the shape.

[Recorded checks](gaze.txt) include 360 poses each on Ultra, Retro and middle detail. Position, color and UV buffers matched the earlier code byte for byte. For each level, 140 of those poses avoided marking positions for upload. The viewer's seven face screenshots are identical down to the PNG bytes. The full-body pictures differ during the idle animation.

The original host run exceeded the 1 ms mean on four Ultra actions. The revised sample averaged 0.140 to 0.825 ms in Ultra and 0.099 to 0.408 ms in Retro. Some 60-frame batches still averaged over 1 ms. Other jobs finished between samples, so these times do not isolate the effect of the change. They include the actor and matrices, excluding graphics uploads and rendering. No physical phone measurement was available.

The Master folder inside the model ZIP contains the procedural character source, tools, textures and provenance. It depends on the surrounding project. Chad.html works independently.

[Final production and package test](build60.txt) · [First build with the stronger hair reflection](build59.txt)

The final TypeScript game build, isolated character check, production bundle and fault injection passed. The build retained the existing large chunk warning. The package check used the experimental VM module interface. The game page contains the optional driver request. The preview stays off by default.

## Moving light in the viewer

[Open face and sunglasses](lamps.jpg) · [Light crossing the crest](sweep.jpg) · [Touch checks](turntable62.json)

Extract [the viewer](Chad-3D.zip), open Chad.html and tap Night. A warm source moves against two fixed edge lights as the head turns. The motion stops when the browser requests reduced motion. Sunset and Ink remain separate. This light is for checking form and colour in the turntable. The six venue views above use the game's own lights.

I checked 13 touch states at 390 × 844 and 667 × 375 in Chromium. No horizontal overflow, external assets or page errors. The two captures of the moving light differ. Switching it off returned the exact initial studio image. Under the light the front wave and the temple separate well. The small loop on top still reads as a single strand and the crest is more orderly than the drawing. The lamp makes the skin warmer than the game in the darkest corners. This remains a preview.

### Checking the two fine loops

The [attachment check](roots.txt) builds the unposed head at all four levels. It follows the hair groups from the scalp, looking for a vertex inside a connected surface using two ray directions. In Ultra 60 groups intersect the head directly, including both crown strokes. The last intersects another connected lock. Every lower-detail group passed as well. Displacing a group by 45 cm failed on each level. This checks for fully detached groups. It cannot judge the curve, the ends, highlights or shimmer in motion.

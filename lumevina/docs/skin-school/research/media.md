1. WHAT EXISTS

All 40 lessons have a clip (docs/school/videos.js); 29 also have a diagram (docs/school/visuals.js; the brief says 13). None has nothing.

Clip only, 3D (9): 2-1 22 s, 2-2 22, 3-3 20, 4-2 24, 5-1 22, 8-2 30.5, 9-3 28.5, 10-1 26.5, 11-1 28.5.
Clip only, flat (2): 3-1 21 s, 9-1 22.
Clip + diagram: the other 29 lessons, all flat clips of 20 to 24 s.
Hero loop: 24 s, 1080p, silent.

Runtime: 909 s, about 15 minutes for the whole course, against 82 minutes on the lesson labels (docs/school/curriculum.js:33-504) and an empty player that says "Video · Evelyn" (docs/school/app.js:328-329).

Weight: img/school is 183 MB. Lesson MP4 96.0 MB (the nine 3D clips are 49.8; 8-2 alone 11.3), lesson WebM 68.4 MB, hero 11.0 MB MP4 / 8.0 MB WebM, 41 posters 5.2 MB, 29 diagrams 2.9 MB (1600x900 JPG).

2. QUALITY

Opened: 13 diagrams, 17 posters. Consistent, but it reads as a machine-made slide deck.

- Wrong room. The page is cream and cocoa (docs/school/style.css:4-9). Every diagram and clip is pure black with a rose-gold gradient headline (docs/school/visuals/build-visuals.mjs:24-36): black slabs in a cream page.
- Diagrams: one template 29 times, bottom third empty. Most are the lesson's bullets retyped in boxes (6-2, 8-1, 11-3, 12-2, 14-1), baked into JPEG with alt="" (app.js:352). Only 1-1 (layer stack), 6-1 (step chain), 13-1 (ruler) and 7-2 (direction arrows) draw anything. Drop all as images; redo those four as live SVG in the page palette.
- Flat clips (31): the same cards animated over generic bokeh dust. 7-2's face is an eyeless egg (docs/school/motion/scenes.mjs:922), 6-3 is two ovals with dots (:385), 14-2 draws four anonymous bottles (:2015) while 66 real product photos sit in img/products. Redo as the figures in section 4; drop as "video".
- 3D clips and hero: the one original idea, skin as a block of cells. 8-2, 10-1, 11-1 (900p, textured) explain through motion: keep as short mechanism loops. 9-3: keep, new poster (no dark spot in frame). 2-1, 4-2, 5-1 (720p, plain cubes; 2-2 not opened) look cheaper, and 5-1 has a red diamond on its headline: re-render or drop. 3-3 dominoes: generic metaphor, drop. hero.jpg: ragged top edge, glow fringe, reads as a game asset: replace with her photograph.
- As a paid course: no. Fifteen minutes, no person, no voice, no hands. The best four pass as supporting animation; nothing passes as the lesson.
- Rule breaks: 12-3 labels reactions "Normal" (scenes.mjs:1156-1158, build-visuals.mjs:147, curriculum.js:454) against knowledge/hard-lines.md:34. Diagram 2-3 says a quarter teaspoon (build-visuals.mjs:89); Evelyn says two finger-lengths (knowledge/concerns/breakouts-and-acne.md:123). 8-3 states "mostly clear by three to six months" as fact (scenes.mjs:445); it is her sentence (knowledge/client-questions/cq-results.md:23) and belongs in quotation marks with her "it depends". MIDJOURNEY.md's generated skin footage: drop.

3. REAL ASSETS

- img/about/evelyn-at-work.webp, 1890x3328: white linen, cryo globes over a client in a rose-quartz eye mask. Best image in the repo; cover, 7-2, 14-1.
- img/about/approach.webp, 1896x3320: overhead, hands on a masked client's shoulders.
- img/press/canvasrebel-evelyn.webp, 1200x1800: studio portrait, white coat, Lumevina logo.
- img/results/r1 to r6, before and after, 12 files near 2000x1250: real treatment-bed photos, eyes covered (index.html:750 onward). For modules 8 and 9, only with each client's consent for course use (not verified) and captions that claim nothing.
- img/products/: 66 WebP product photos, 800 to 1000 px, all eight brands. For 14-2 and the routine builder.
- Not her work: img/about/spa-lobby.webp (1400x788, an architectural render); img/services/ (15 cream texture swatches, stock or generated in look); img/home/opening.webp (3840x3040 macro cheek, provenance unknown).
- Missing: her real room, her hands applying product, her shelf, any video or voice.

4. DEMONSTRATIONS WITHOUT A CAMERA

Each mounts at the lesson's "Try this" line (curriculum.js `try:`, lines 40-511).

1. Two-finger measure (2-3): drag a bead of sunscreen along two SVG fingers. Amount becomes a length you can copy.
2. Cleanse timer (2-1): a 60-second ring walking forehead, nose, cheeks, jaw, neck; night runs two passes. (60 seconds is only in curriculum.js:75, not her answers: confirm.)
3. Order sorter (6-1): drag your products onto AM and PM rails; a wrong slot bounces back with the reason.
4. Same-night checker (6-2): tap two actives; get "same night", "alternate" or "morning and night", with why.
5. Week planner (4-2, 6-3): seven night tiles for exfoliate, retinoid, rest; back-to-back nights warn; saves as a mirror card.
6. Purge-or-reaction path (6-3): four questions from knowledge/concerns/purging-vs-breakout.md:33,49, ending "keep going, ease off" or "stop, send Evelyn a daylight photo".
7. 90-day calendar (8-3; replaces 3-3's dominoes): enter a start date, get your own weeks 2 to 6 band and day 90, tick each night.
8. Label reader (3-1, 2-2): tap an ingredient on a real label from her shelf to see humectant, emollient, occlusive or active. Needs ingredient lists; js/product-details.js has descriptions only.
9. Type-and-condition grid (1-2): timed bare-face test, five taps, a dot on the grid. Worded "looks like", never a diagnosis.
10. Pea and ramp (5-2): a true-size pea and a nights-per-week ramp (knowledge/routine.md:31).
11. Patch-test card (3-2): jaw and inner-arm map with a daily checklist. Numbers are general-layer: confirm with Evelyn.
12. Grain-of-rice ruler (13-1): true-scale ruler calibrated against a bank card (knowledge/client-questions/cq-before.md:27).
13. Aftercare clock (12-2, 13-2): pick the treatment, scrub hour 0 to day 7, watch makeup, gym, acids and sun unlock.
14. Who-to-contact ladder (12-3, 11-3): tap what you see; get Evelyn with a photo, a doctor today, or 911.
15. Dark-mark sorter and photo card (9-1, 9-3): brown or red, scattered or matching; then a four-week same-window photo reminder.
16. Shelf routine builder (14-2, 11-3): real product photos; base three, then one treatment; prints a list for her visit.

5. WHAT EVELYN SHOULD FILM

Phone on a tripod, landscape, by a window; one afternoon, about nine minutes in total.

1. Welcome to camera, 45 s (cover, 1-1).
2. Double cleanse at the sink, 75 s (2-1).
3. Two finger-lengths of SPF over face, neck, ears, 45 s (2-3).
4. A pea of retinoid, spread, moisturizer over, 40 s (5-2).
5. Thin to thick on the back of her hand, 45 s (6-1).
6. Facial massage and gua sha on a model, overhead, 90 s (7-2).
7. Reading a face in daylight on a consenting model, 60 s (1-2, 8-1).
8. Skin right after a treatment, and the daylight photo she asks for, 45 s (12-2, 12-3).
9. Her room, walked through, 60 s (14-1; replaces the lobby render).
10. Her shelf: base three, then one treatment, 60 s (14-2).

Until then: a cream card with her portrait, "Evelyn is filming this one", above the lesson's demo. The slot is videoHtml (app.js:321-330); a file listed in videos.js swaps itself in.

6. PERFORMANCE

- Formats: MP4 (H.264 + AAC) and WebM (VP9 + Opus) per clip, JPG posters; no AVIF or WebP, no caption track (captions burned in).
- Lesson clips already wait for a click (app.js:325), but MP4 is listed before WebM, so the 30% smaller WebM is never chosen: swap the order, as the hero does (docs/school/page.html:46).
- Hero: an autoplaying 1080p loop of 8 to 11 MB (page.html:45-46). Ship a still, or a 720p loop under 1.5 MB.
- Posters (88 to 307 KB): AVIF or WebP near 30 KB, lazy-loaded. Diagrams: inline SVG with live text and real alt text instead of 2.9 MB of JPG.
- Flat clips: retiring them removes 46 MB of MP4; if any stay, drop the 128 kbps music bed (0.35 MB of each 1.4 MB).
- Demos: SVG and small vanilla JS loaded when a lesson opens (school.html is already 346 KB inlined).
- Her footage: 1080p H.264 near 2.5 Mbps, poster, preload="none", VTT captions; portraits at 640 and 960 widths via srcset.

Not verified: clips were judged from posters, metadata and scene code, not played; photo provenance and client consent were not checked.
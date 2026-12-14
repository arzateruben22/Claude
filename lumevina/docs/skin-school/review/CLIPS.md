# Clips: what came over from the original Skin School, and what changed

The original course had 41 short explainer clips rendered from code (31 flat scenes, 9 solid three.js scenes and the
course page's hero). The owner asked to "incorporate them, with revised information", and that motion in the course
"wait for a tap". This file is the audit: every old scene, what was kept, rewritten or cut, and why.

**Six clips survive, rewritten. Thirty-five are cut.** Fewer, truthful clips over many shaky ones: a clip is a
stronger claim than a sentence (a wall that seals, a spot that fades or a counter that reaches day 90 asserts a
result whatever its caption says), so a scene was kept only where its pictures, and not just its words, could be
made true to the rebuilt lesson and its sources.

- Studio (copied, the original is untouched): `docs/skin-school/clips/` (`scenes.mjs`, `scenes3d.mjs`, `render.mjs`,
  and the runtime files `motion.js`, `studio3d.js`, `skinblock.js`, `cinema3d.js`, `metaballs.js`, `skin3d.js`, `vendor/`).
- Rendered files: `img/skin-school/clips/<lesson>.mp4`, `.webm`, `.jpg` (poster). The old `img/school/video/` and
  `docs/school/` are not touched (the live home page uses `img/school/video/8-2.jpg` as its share image).
- Manifest and transcripts: `docs/skin-school/clips/clips.json` (written by `render.mjs`; the builder reads it).
- In the course: the lesson's hero panel (`scripts/build-skin-school.mjs`, `clipFor`/`clipPlayer`/`clipTranscript`),
  `js/skin-school-clips.js`, styles in `css/skin-school.css` under "the lesson's clip".

Sources are cited as the research files do: `A`/`B` numbers are sections of `docs/skin-school/research/verified-facts-a.md`
and `-b.md`; "lesson n-n [k]" is that lesson's own numbered source list; `K/` is Evelyn's `knowledge/` folder.

## How a clip behaves in the course

- It waits for a tap. `<video preload="none">`, no `autoplay`, no `loop`. Only the poster image loads with the page;
  the video file is requested when the student presses play (checked in a browser: no media request before the tap).
- No sound. The original studio laid a music bed under every lesson clip; the rebuild drops it, so there is nothing to
  turn off. Every line is on screen and in the transcript.
- One large play button over the poster (at least 44 px tall, focusable, Enter or Space). After the tap the browser's
  own controls take over. Without JavaScript it is a plain `<video controls>`.
- Every lesson with a clip also has a motion diagram, so the hero shows two tabs, **Watch** (selected first) and
  **Explore the diagram** (arrow keys, Home, End). Leaving Watch pauses the clip. Without scripts the two stand one
  under the other.
- Under the player: "Illustration: a simplified picture made for this course, not anyone's skin. No sound; every line
  is on screen and in the transcript." Then the transcript in a `<details>`. Every kicker in the picture starts
  "Illustration ·".
- Print: the hero (and so the player) is hidden; a print-only copy of the transcript is printed at the top of the lesson.
- Protected build (`--protect`): the poster, the clip and its title stay public, like the lesson title. The
  transcript restates the lesson, so for a paid lesson it travels with the paid text and `js/skin-school.js` moves it
  under the player once the server hands the lesson over. Free lessons (2-3, 3-1) carry it in the page.

## The six clips

### 8-1 Inside one pore (from old 8-2, solid, the voxel pore)

Serves the lesson's skill ("Explain how a pore clogs in your own words, and say why that explanation is not a
diagnosis"). The lesson's `changed` note says a four-panel drawing of one pore was wished for and does not exist;
this is that sequence, in the AAD's order.

| Where | Old | New | Source |
|---|---|---|---|
| Kicker | What acne actually is | Illustration · Inside one pore | house rule (Illustration) |
| Title | Inside a pore, and how it clears. | One pore, told in order. | "how it clears" is a result |
| Shot 1 caption | A pore: a hair, an oil gland, oil flowing up and out. That's the healthy version. | A pore you can see is the opening of a hair follicle. An oil gland joins it, and its oil makes its way out. | lesson 8-1 [3] (a visible pore is a follicle's opening); "healthy version" dropped |
| Shot 2 caption | Dead skin and oil pack the pore. Open to the air it oxidizes dark, a blackhead. Closed over, a whitehead. | Oil and dead skin cells build up into a plug. Where it widens the opening and meets the air, it darkens: a blackhead. Closed over, it stays pale: a whitehead. | B14.3; lesson 8-1 [1] |
| Label | oxidized: a blackhead | meets the air, darkens: a blackhead | B14.3 (AAD: reacts with oxygen) |
| Shot 3 caption | Bacteria feed on the trapped oil. The wall swells red: a papule, then a pustule. | Bacteria that already live on skin can multiply in the trapped oil. Swelling follows, which dermatologists call inflammation: a pimple. | B14.1, B14.3; lesson 8-1 [1] |
| Label | inflammation | swelling: inflammation | same |
| Shot 4 caption | Mandelic acid keeps the pore clear. Benzoyl peroxide clears the bacteria. Judge it at 8 to 12 weeks. | That is one pore's story in general. It cannot tell you what a bump on your own skin is: that takes someone who can look at it. | lesson 8-1 skill; B14 hedges; hard-lines (no diagnosis) |
| Shot 4 picture | two drops (mandelic, benzoyl peroxide) fall, the plug dissolves, the redness fades, a counter runs to 90 days | **cut**: the pore stays as it was at the end of shot 3 while the camera pulls back to the whole section and holds | a result shown, two products as the fix, a results clock (B14.5, B16.1, lesson plan 8-1 "Fix") |
| Labels | mandelic acid, benzoyl peroxide, 0 → 90 days | removed | same |

Code change beyond words: the module plays shot 4 as a continuation of shot 3 (`i = Math.min(st.i, 2)`), so nothing in
the set clears; the camera keys after 17.9 s are replaced by one pull-back to the original wide view; focus no longer
racks to the drops. Duration 26 s → 22 s.

### 1-3 The wall, and a week of three changes (from old 1-3, flat)

Serves "Change one thing at a time, and say why that makes a reaction easier to trace". The lesson keeps the
bricks-and-mortar picture and sets it inside Dana's invented week; the clip now does the same.

| Where | Old | New | Source |
|---|---|---|---|
| Kicker | Why less is more | Illustration · One change at a time | |
| Title | The barrier: bricks and mortar. | The wall, and a week of three changes. | |
| Shot 1 caption | Skin cells are the bricks. Your skin's own oils are the mortar. | The outermost layer of skin, drawn as a wall: flat skin cells for bricks, fats between them for mortar. | A9.4, A9.5 (the mortar is fats: ceramides, cholesterol, fatty acids; "oils" was loose); lesson 1-3 [5] |
| Label | mortar: your skin's oils | mortar: fats between them | A9.5 |
| Shot 2 caption | Too many actives, hot water, scrubbing: the mortar wears. Water leaks out, irritants get in. | The mortar limits how much water gets out, and how much of what lands on skin gets in. Overusing an exfoliant can damage the wall. | lesson 1-3 [6], [1]; A9.10 |
| Labels | water leaks out · irritants get in | more water gets out · more of what lands on it gets in | lesson 1-3 [6] |
| Shot 3 caption | Fewer actives, a gentle cleanser, ceramides, SPF. The wall seals again in days to weeks. | An invented week: a new serum on Monday, an exfoliant every night from Wednesday, a new toner on Thursday. On Saturday her usual moisturizer stings. | lesson 1-3's fictional case; A9.10 (no source gives any recovery time); A9.5 (no source that a ceramide product repairs) |
| Shot 3 picture | three product cards arrive and the wall seals and glows | **cut**: the worn wall stays as it is; four day cards arrive (Monday, Wednesday, Thursday, Saturday: it stings) | a result shown |
| Shot 4 (new) | none | Three changes in four days, and all three are still suspects. One change at a time leaves one new thing to ask about. On screen: a "?" on each change, then "One change at a time: one thing to ask about." | lesson 1-3 takeaways; B28 / lesson 1-3 [2] (an allergic rash can take hours or days) |

### 3-1 The list ranks. It doesn't measure. (from old 3-1, flat)

Serves "Compare two ingredient lists and say what they can and cannot tell you" (free lesson).

| Where | Old | New | Source |
|---|---|---|---|
| Kicker | How to read a label | Illustration · Reading an ingredient list | |
| Title | The front is marketing. The back is the truth. | The list ranks. It doesn't measure. | "the truth" overclaims what a list says (A1.3) |
| Product | Glow Serum | Daily Serum, "invented for this clip · the maker's words" | invented things labelled; "glow" read as a promise |
| Front chips | clean · natural · hypoallergenic · dermatologist tested, each struck through, "no legal definition" | new formula · gentle · lightweight (no strike, no verdict) | lesson 3-1 cut the legal-definition line; A2.8 (no FDA statement for "clean" or "dermatologist tested") |
| Shot 1 caption | "Clean", "natural", "hypoallergenic", "dermatologist tested": none of these has a legal definition for cosmetics. Turn the bottle around. | An invented serum. The front is worded by its maker. The ingredient list on the back follows US rules. | A1; lesson 3-1 [1] |
| Shot 2 caption | Ingredients are listed from most to least, down to 1%. The first five are most of the formula. After the 1% line, any order. | Most first, by US rules. At 1% or less, any order, and nothing on the label shows where that line falls. | A1.1 to A1.4; "the first five" has no source (VF-a, old 3-1) |
| Pills | The first five are most of what's in the bottle. · After the 1% line, anything can be in any order. | Most first. An order inside this one bottle, with no amounts printed. · At 1% or less, any order. Nothing marks where that starts. | A1.3; lesson 3-1 |
| Row highlight | the first five rows | the rows read from the top (no "five") | |
| 1% marker | about 1% (on a fixed row) | 1% here? | lesson 3-1: "On a real label nothing shows where the 1% line falls" |
| Shot 3 caption | If the star ingredient comes after the fragrance, there's very little of it. "Fragrance" can hide dozens of ingredients; sensitive skin often does better without. | Position is not a percentage. In FDA's own example, an ingredient printed after fragrance is there at five times the amount. | A1.5 (contradicts the old line); A1.6 (FDA says "many", no number) |
| Pills | Fragrance is usually under 1%, and can hide dozens of ingredients. · Niacinamide, after it: very little. The name on the front, a trace on the back. | Fragrance has no fixed place in a list and no fixed amount. · Niacinamide, after it: under 1% or over? The list can't say. The maker can be asked. | A1.5; lesson 3-1 |

### 2-3 "Liberally": two pictures of one word (from old 2-3, flat)

Serves the measuring half of "Find the protection level and the directions on any sunscreen, and measure enough for
your face and neck" (free lesson). The lesson leaves clouds, windows and reapplying out on purpose, so the clip does too.

| Where | Old | New | Source |
|---|---|---|---|
| Kicker | The anti-aging step | Illustration · Reading a sunscreen | "anti-aging" is a house-rule word |
| Title | Sunscreen: enough, every day. | "Liberally": two pictures of one word. | |
| Shot 1 (new) | none | A Directions panel: "apply liberally 15 minutes before sun exposure", "liberally" underlined. Caption: A sunscreen's directions say "apply liberally" and stop there. An adverb is not a measure. Label: The whole of what the label says about amount. The number on the front was earned at a fixed amount nobody can measure at a mirror. | FDA Monograph M020 wording (lesson 2-3 [2], its `scope` note); A4 |
| Shot 2 caption | Two finger lengths for your face and neck, every morning. Most people use a third of that. | Evelyn's picture of it: approximately two finger-lengths for the face and neck, adjusting as needed for coverage. | K/concerns/breakouts-and-acne.md (her words, as lesson 2-3 quotes them); "a third" contradicted by A5.11 (20 to 50%); "every morning" left to the label |
| Shot 2 on screen | Two finger lengths. A line of sunscreen down two fingers covers the face and neck. Less than that is less than the SPF on the label. | Evelyn's picture · Two finger-lengths. · For the face and neck, adjusting as needed for coverage. | same |
| Shot 3 (was "reapply") | clock to two hours; Reapply every two hours outdoors, sooner after sweat or water. Indoors by a window, UVA still comes through. | **cut** and replaced: the same two fingers, "The AAD's picture · At least 1 teaspoon. · For the face alone: about the length of the index and middle fingers. Your own sunscreen's directions come first." Caption: The American Academy of Dermatology's: at least 1 teaspoon for the face alone. Two pictures of "liberally", not a dose worked out for you. | A5.3; lesson 2-3 [5]. Reapplying is supported (A5.7) but the lesson leaves it out on purpose |
| Old shot 3 ("daily") | a week of checkmarks, clouds; "It's the one anti-aging step with the evidence behind it." | **cut** | house rule; no source for "the one ... step" (VF-a, old 2-3) |

### 6-1 Thin to thick, until a box says otherwise (from old 6-1, flat)

Serves "Put your own products in a workable sequence, and move any product whose printed directions say where it goes".
The five products are the lesson's own fictional counter.

| Where | Old | New | Source |
|---|---|---|---|
| Kicker | Thin to thick, SPF last | Illustration · A fictional counter | "SPF last, always" is contradicted: the AAD puts makeup after it (A5.6) |
| Title | The order of things, morning and night. | Thin to thick, until a box says otherwise. | |
| Shot 1 caption | Morning: thin to thick. Cleanser, toner, vitamin C, moisturizer, then sunscreen, last, always. | Evelyn's default order: thin to thick. By texture alone, these five invented products would line up like this. | K/routine.md ("Thin to thick"); lesson 6-1 |
| Shot 1 tiles | Cleanser (water-light), Toner (if you use one), Vitamin C (serum; "antioxidant: on clean skin, under everything"), Moisturizer ("seals the water in"), Sunscreen ("SPF 30 or more", badge "last, always") | Gel cleanser (rinsed off), Hydrating toner (thin), Spot gel (thin, clear), Moisturizer (cream · box: nothing on order), Clay mask (the thickest) | lesson 6-1's counter; "seals the water in", "under everything" had no source (A8.7) |
| Shot 2 (was "night") | Night: cleanse, treat, moisturize. The active goes on clean, dry skin. No SPF at night. Tiles: double cleanse, "2 to 3 nights a week to start", "one active a night", "buffer around the active if it stings" | **cut** and replaced: the clay mask moves to second ("box: apply to clean skin, rinse off"), the spot gel to last ("box: the last step"). Caption: Two boxes say where they go. The clay mask: apply to clean skin, rinse off. The spot gel: the last step. Their directions win. | lesson 6-1 (its boxes and its rule); the old night shot carried a schedule and a double cleanse for everyone (A6.6, B13.8) |
| Shot 3 (new) | none | the moisturizer is outlined. Caption: Only the moisturizer kept its place by texture alone. Your own boxes may say something else, and they win too. | lesson 6-1 |

### 13-1 A grain of rice, and what else to ask (from old 13-1, flat)

Serves "Check your hair length and your product list against the instructions of the person waxing you" (optional chapter).

| Where | Old | New | Source |
|---|---|---|---|
| Kicker | Before a wax: length, shaving, timing | Illustration · Before a wax | |
| Title | A quarter inch: a grain of rice. | A grain of rice, and what else to ask. | |
| Shot 1 caption | The wax needs something to grip: about a quarter inch of hair, a grain of rice. Too short and it can't; very long can be trimmed, never shorter. | Evelyn asks her own clients for about a quarter inch, the length of a grain of rice. Too short, she says, and the wax can't grip it. | K/client-questions/cq-before.md (hers, now attributed) |
| Ruler labels | about ¼ inch: the wax can grip · shorter than that: the wax slides off · longer: trim it, never shave it down | about ¼ inch: what Evelyn asks of her clients | same; the two hints were her rules printed as general ones |
| Ruler ticks | 1/4″ 2/4″ 3/4″ 4/4″ | ¼″ ½″ ¾″ 1″ | |
| Shot 2 caption | That's about two to three weeks after shaving, four to six after a wax. Book from there; brows, lip and underarms every three to four. | The American Academy of Dermatology's range for waxing at home runs from a quarter inch to three-quarters. Another studio may want something else. | B24.1; her week counts are a clock (VF-b, old 13-1; no general source for regrowth time, B24.1) |
| Shot 2 picture | two timing cards with filling bars ("2 to 3 weeks", "4 to 6 weeks ... the rhythm that thins the hair over time") | **cut** and replaced: the hair grows on to ¾ inch and a dashed band marks ¼ to ¾ inch, "the AAD's range, for home waxing" | "thins the hair over time" is a result with no source |
| Shot 3 caption | No shaving between waxes: it resets the growth and makes the next one patchier. Exfoliate gently in the days before, nothing scented that morning. | So ask the person waxing you what length they want, and tell them what goes on that skin, a retinol serum included. | lesson 13-1; B24.2 (retinoids before waxing) |
| Shot 3 cards | No shaving between · Exfoliate gently · That morning (clean skin, nothing scented, no tanning) | Ask: What length do you want? May I trim first? · Tell: Everything that goes on that skin, a retinol serum included. · Hers, to her clients: "No shaving, please." | lesson 13-1; cq-before.md (her line, quoted as hers) |

## The thirty-five cut, and why

Each of these asserts something in its pictures that a caption cannot fix, or serves no skill in the rebuilt lesson.
The reasons cite the research files' lists of old text that the sources contradict or do not support.

| Old clip | What it showed | Why it is cut |
|---|---|---|
| hero (solid) | "Know your skin. Then glow for life."; "New cells rise to the surface about every four weeks"; "Spots fade, collagen builds, and the glow comes through" | a results promise in the title and the picture (spots fading, the dermis brightening); four weeks is unsupported (A9.7: 39 to 48 days) |
| 1-1 three layers | "Home products work on the top layer. Professional treatments reach deeper"; a cell rising in "about four weeks"; "judge a routine at 8 to 12 weeks" | the turnover clock and the results clock are cut from lesson 1-1 (A9.7, A8.8); "treatments reach the dermis" has no source; what remains (three layers) is the skin-layers motion diagram the lesson already has |
| 1-2 skin type | four types incl. "normal"; the wash-and-wait "test"; "check again every few months" | contradicted (A8.1: five types), no source for the test (A8.2), a house-rule word |
| 2-1 cleansing (solid) | double cleanse for everyone; "massaged for a full 60 seconds"; "Not tight, not squeaky: that's clean" | no source for 60 seconds (A6.5); double cleanse overstated (A6.6); the timer is drawn as a clock |
| 2-2 moisturizer (solid) | "Every moisturizer is three kinds of ingredients", each with named members; "Everyone needs a moisturizer" | no source assigns ingredients to the groups (A7.6); "every" and "everyone" unsupported or contradicted (A7.3) |
| 3-2 first routine | three steps; one new product every two weeks; patch test on the jaw for 7 to 10 days | clocks with no source (A8.8); the place is contradicted (A8.4) |
| 3-3 ninety nights (solid) | dominoes to day 90; "a few skipped nights don't reset anything" | a results clock and a streak; lesson 3-3 replaced the streak with habit studies |
| 4-1 acid families | glycolic "the strongest", PHAs "the gentlest", BHA "gets inside the pore"; "Sunscreen every morning, no exceptions" | contradicted in principle (A10.9) and unsourced (A10.2, A10.10) |
| 4-2 how often (solid) | a few nights a week, building up; "a shine like plastic"; "the top layer grows back" with a days counter | schedule (A10.6), no source for the sign (A10.7) or any recovery time (A9.10) |
| 4-3 scrubs and blades | at-home dermaplaning ("a fresh blade, light strokes, once a month at most"); "makeup goes on flawlessly" | at-home blades are a hard line (A11.8); "flawless" is a banned word |
| 5-1 vitamin C (solid) | free radicals "chipping at collagen"; L-ascorbic 10 to 20% "most studied"; pale straw fresh, brown past its best; "A slight tingle is normal" | colour rule unsupported (A12.4), strength line unsupported (A12.3), "normal", results claim (A12.2) |
| 5-2 retinoid ramp | a pea, two nights a week rising to six over "eight weeks", the "sandwich" | a dosing schedule for everyone (B13.8), "sandwich" unsourced (B13.7) |
| 5-3 supporting cast | niacinamide 2 to 5% "strengthens the barrier", HA on damp skin, azelaic "gentle", benzoyl peroxide "kills" bacteria | niacinamide on no page opened (B18.7), HA rule not found (A7.4), "kills" vs "reduces" (B16.9); lesson 5-3 is a search exercise |
| 6-2 not the same night | six pairings as rules, incl. benzoyl peroxide and retinol "cancel each other" | contradicted as a general rule (B13.4, B16.12); lesson 6-2 teaches the sorting of such claims |
| 6-3 purging vs breakout | "fades by week six", "Purging means keep going", "Evelyn tells you which" | no source for any window or the location test (B17); a verdict |
| 7-1 Sunday ritual | 20-minute timeline, warm-towel steam, clay for oily, cream for dry | no source (A6.6, A10.1); lesson 7-1 is the short evening |
| 7-2 massage | "center outward, down the neck, toward the lymph nodes"; slip always | no source (B25.5, B25.6); lesson 7-2 audits exactly these claims |
| 7-3 seasons | Santa Ana winds, blotting papers, "a skin check with Evelyn at every change of season" | no source (B27.5, B27.7) |
| 8-1 four causes (flat) | the four causes as a list, "Treat all four and it calms down"; "two to three months to results" | results clock (B14.5); superseded by the revised 3D pore, which follows the AAD's order |
| 8-3 give it 90 days | Evelyn's ninety-day sentence, then a timeline: "real results start" at day 90, "mostly clear" by 3 to 6 months; a visit every 2 to 4 weeks | a results timeline; the visit interval misreports her (lesson plan 8-2); the lesson already draws her sentence in the timeline-90 diagram |
| 9-1 three kinds of spots | names three conditions from where they sit; "red marks are blood vessels" and "fade on their own"; heat sets off melasma | naming from a description is a diagnosis (B18.4); two lines unsourced (B18.5, old 9-1) |
| 9-2 brighteners | "Two together often work better"; "One unprotected afternoon can undo a month of fading" | no source (B18.6, B18.7) |
| 9-3 heat, light, patience (solid) | "Why a dark spot takes months, not weeks"; a month per cycle; "a photo every four weeks"; tinted mineral SPF for melasma | timelines and condition advice (B18.2, B18.6); lesson 9-3 is about photographing in the same light |
| 10-1 what ages skin (solid) | "The sun does most of it. SPF is the shield."; UV reaching collagen | "most" unsupported (B19.2), anti-aging framing, UV and collagen not on the pages opened |
| 10-2 anti-aging routine | one routine for everyone; "Consistency beats strength" race | house rule title, a routine to copy, aphorism (B19.5, B19.6) |
| 10-3 professional treatments | who may perform what in California; "Most of what makes it work comes before and after" | scope not verified (B22.9) and against her own menu; no source (B22.8) |
| 11-1 sensitive skin (solid) | "'My skin suddenly hates everything' is a tired barrier"; a 14-day repair counter; rosacea named | diagnostic, a recovery clock, a hard-line condition (B20, A9.10) |
| 11-2 pregnancy | a "commonly considered fine" list; tinted mineral SPF for melasma | removed from lesson 11-2 (B21.4, A5.14); hard line |
| 11-3 plan for life | "a look every season"; "a base plus one or two actives ... Nothing more" | no source (B27.7); lesson 11-3 has the student write their own card |
| 12-1 before a visit | one pause list for every service, incl. "prescription retinoid off" | her facial answer stretched to every service, and a prescription instruction (VF-b, old 12-1) |
| 12-2 after a visit | one recovery timetable for every service; "or until the skin feels normal" | universal clocks (B23.1 to B23.4), "normal" |
| 12-3 normal or not | "Pink and tight is the treatment working"; message Evelyn for spreading redness; "a doctor today" for facial swelling | the banned word, and slower than the sources twice (B23.5, B23.7) |
| 13-2 after a wax | "Small red bumps ... are normal"; exfoliate from day two or three; "every four to six weeks" | "normal", her calendar printed as a rule (B24.5, B24.6); lesson 13-2 decides from the skin, not the day |
| 14-1 first visit | Acne Bootcamp; "monthly, or every two weeks for severe acne"; "Parking is free" | a retired name, a schedule, a fact in none of her notes |
| 14-2 her shelf | "the website chat can check stock and put it in your bag for pickup" | a shopping funnel; lesson 14-2 treats any link as optional and has not had her answer |

## Still needs Evelyn's approval (and the owner's)

1. **Her name on the clips.** Every frame carries "Lumevina Skin School · Evelyn Romero" in the corner, as the original
   did. She has not watched these six.
2. **Her lines, as shown.** 2-3: "approximately two finger-lengths for the face and neck, adjusting as needed for
   coverage" (and the open question in VF-a, Evelyn list item 3: her "2 thin fingers" against the AAD's face-only
   teaspoon). 6-1: "Evelyn's default order: thin to thick". 13-1: "about a quarter inch, the length of a grain of rice",
   "Too short ... the wax can't grip it", "No shaving, please."
3. **8-1, the pore.** The account is the AAD's, but the picture is an illustration of a medical topic: a clinician's
   look is advised, as for the lesson.
4. **Whether to keep any.** The owner asked for the clips; the lessons stand without them. Cutting one is a deletion
   from `clips.json` (or its files) and a rebuild.
5. **No sound.** The music bed was dropped. If music is wanted, `docs/school/motion/add-music.mjs` can be pointed at
   these files, and it must stay off by default.

## Render settings and sizes

Rendered with `docs/skin-school/clips/render.mjs` at 1280×720, 30 fps, H.264 (CRF 22, yuv420p, faststart) and VP9
(CRF 33), no audio, poster as JPEG at quality 88 from the frame named in each scene's `poster`. The solid clip uses
the original's "blocks" look and film finish (SwiftShader WebGL). Chromium at `/opt/pw-browsers/chromium`; ffmpeg
from `/usr/bin/ffmpeg` (already installed). Review sheets were checked with `--quick` first, then the final render.

| Clip (lesson) | From | Length | Size | MP4 | WebM | Poster | Render time |
|---|---|---|---|---|---|---|---|
| 1-3 | old 1-3 | 26 s | 1280×720 | 1.30 MB | 1.00 MB | 117 KB | 97 s |
| 2-3 | old 2-3 | 20.5 s | 1280×720 | 1.09 MB | 0.65 MB | 107 KB | 80 s |
| 3-1 | old 3-1 | 21 s | 1280×720 | 1.02 MB | 0.68 MB | 127 KB | 79 s |
| 6-1 | old 6-1 | 22 s | 1280×720 | 0.91 MB | 0.69 MB | 102 KB | 77 s |
| 13-1 | old 13-1 | 21 s | 1280×720 | 0.88 MB | 0.56 MB | 112 KB | 76 s |
| 8-1 | old 8-2 | 22 s | 1280×720 | 5.90 MB | 4.69 MB | 147 KB | 1481 s |

All files together: 20.1 MB (target was under 40 MB). The five flat clips render in under two minutes each; the solid pore took about 25 minutes (2.2 s a frame, run beside the flat renders). The original 41 clips with music came to 181 MB.

Commands (from `lumevina/`):

```
CHROMIUM=/opt/pw-browsers/chromium node docs/skin-school/clips/render.mjs --only 1-3 --quick   # review sheet only
CHROMIUM=/opt/pw-browsers/chromium node docs/skin-school/clips/render.mjs --only 1-3           # the clip, poster, clips.json
node scripts/build-skin-school.mjs                                                               # puts it in the lesson
```

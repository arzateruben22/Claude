# Skin School motion figures

Private working copy. Nothing in this folder has been reviewed or approved by Evelyn.
Last checked: December 14, 2026.

A motion figure is a still figure the student can move. It is an animated line diagram in the same quiet style as the
ten drawings one folder up, and it exists only where a process or a comparison cannot be shown by a still picture.
It is never decoration, never a looping background, never video, and never a stand-in for footage of Evelyn.

| File | What it is |
|---|---|
| `<name>.svg` | One figure. Self-contained. Opened by itself it shows its poster frame. |
| `barrier-wall.svg` | The reference figure. Copy its structure; its `<style>` block is commented line by line. |
| `_harness.html` | The test page. Written by a command, never by hand. |
| `../../../../scripts/skin-school-motion.mjs` | Turns a figure into page markup, checks it, builds the test page, runs the browser test. |
| `../../../../css/skin-school-motion.css` | How a figure and its controls look. |
| `../../../../js/skin-school-motion.js` | The controls and the one play-through. |

An artist edits only `<name>.svg` and adds a section to this file. The three shared files are finished; if a figure
seems to need a change in one of them, write the need down in the figure's section here and leave the file alone.

## Start here

1. Read "The rules" below and open `barrier-wall.svg` beside it.
2. Copy `barrier-wall.svg` to `<name>.svg`. Replace `barrier-wall` with your name everywhere in the file (the root
   class, every id, every selector, every `@keyframes` name, `"name"` in the data).
3. Draw the poster frame first, as a still figure that is complete without motion. Then add the motion.
4. From `lumevina/`, run `node scripts/skin-school-motion.mjs --check <name>` until it passes.
5. Run `node scripts/skin-school-motion.mjs --test <name> --shots <a folder of your own>` and look at every image.
6. Add your figure's section under "The figures" in this file, on the pattern of "barrier-wall". Someone else may
   be adding theirs at the same moment: insert your own section and change nothing else in the file.

## The rules

### 1. The file

- One file per figure, `docs/skin-school/figures/motion/<name>.svg`, name in lower case with hyphens. Under 40 KB.
- Well-formed XML. No `<script>`, no SMIL (`<animate>`, `<set>`, `<animateTransform>`, `<animateMotion>`), no
  `<image>`, no `<foreignObject>`, no links, no `url()` or `href` to anything outside the file, no gradients, filters,
  patterns or masks. A `clipPath` is fine.
- The root, exactly in this form:

  ```xml
  <svg xmlns="http://www.w3.org/2000/svg" class="skm skm-<name>" viewBox="0 0 720 H" role="img"
       aria-labelledby="skm-<name>-title skm-<name>-desc" font-family="Jost, system-ui, sans-serif" font-size="28">
  <title id="skm-<name>-title">…</title>
  <desc id="skm-<name>-desc">…</desc>
  <metadata class="skm-data">{ … }</metadata>
  <style> … </style>
  … the drawing …
  </svg>
  ```

  No `width` or `height` on the root. `<title>` names the figure. `<desc>` tells the whole process in words, start
  to end, for someone who will never see it (60 to 130 words: the page reads it out as the drawing's name).
- Every `id` starts with `skm-<name>-`. Every class inside the drawing starts with `skm-`. Once the figure is set
  inline, its ids and its stylesheet belong to the whole page, so nothing may be named loosely.
- A figure appears once on a page.

### 2. The drawing

- `viewBox="0 0 720 H"`. Keep a clear margin of 28 units on the left and on the right: the drawing itself runs from
  x 28 to x 692. On the page that margin hangs outside the reading column, so the edges of your drawing line up
  exactly with the words above and below it and with the controls. Nothing may be drawn or lettered in the margin.
- How large it is on a screen. The drawing between x 28 and x 692 is as wide as the reading column:

  | Screen | Reading column | One unit is | 28 units of lettering |
  |---|---|---|---|
  | 320 px phone | 276 px | 0.42 px | 11.6 px |
  | 390 px phone | 346 px | 0.52 px | 14.6 px |
  | 548 px and wider | 504 px | 0.76 px | 21.3 px |
  | 960 px and wider | 560 px | 0.84 px | 23.6 px |

  Draw for the phone. A part that carries meaning should be at least 12 units across (5 px on the smallest phone).
- Colours: only the eight, as literal hex. Paper `#FBFAF7`, tint `#F2EFE9`, ink `#171717`, ink-2 `#403D39`,
  ink-3 `#6B625A`, rule `#D8D4CD`, accent `#245A6B`, accent tint `#E3ECED`. The accent marks one thing per figure
  (in `barrier-wall` it is water). The page is paper coloured, so a paper fill hides what is under it.
- Lettering: live `<text>` in Jost, sentence case, never smaller than 27 units (11.2 px on the smallest phone). Use
  28 for labels and 32 at weight 500 for a heading. Keep each label inside x 28 to x 692 with room to spare: with
  Jost blocked, the fallback face is wider.
- Lines: stroke widths 1.5 (rules and edges), 2 (ink outlines), 2.5 (the accent). These are one step heavier than the
  still figures because a motion figure is set smaller on a laptop. A wide flat stroke used as a filled band is not a
  line and may be any width.
- A fictional label, product, face or person says "Fictional" inside the drawing, in lettering.

### 3. The motion

Everything moves through one number. The page sets a custom property, `--t`, on the figure: 0 is the first frame, 1 is
the last. Every animation in the file is paused, lasts exactly one second, and is held at second `--t` by a negative
delay. So **a keyframe percentage is a place on the slider**: what you write at `50%` is what the student sees at
`t 0.5`.

- One shared rule, written once, exactly so (with your name and your poster):

  ```css
  .skm-<name> .skm-a { animation: 1s linear both paused; animation-delay: calc(var(--t, POSTER) * -1s); }
  ```

  `POSTER` is the number in `"poster"` in the data. It is the fallback, so it is the frame the file shows whenever
  nothing sets `--t`: opened by itself, on a page without the script, in print, and under reduced motion.
- Every moving part has class `skm-a` and one more class that names its keyframes:

  ```css
  .skm-<name> .skm-hook { animation-name: skm-<name>-hook; }
  @keyframes skm-<name>-hook { 0%, 40% { opacity: 1; } 46%, 100% { opacity: 0; } }
  ```

  A part without `skm-a` never moves.
- Every selector starts with `.skm-<name>`. Every `@keyframes` name starts with `skm-<name>-`.
- Change `transform`, `opacity` and `stroke-dashoffset`. Anything else needs a reason written in the comment beside
  it (the reference animates one `stroke-width`, and says why). Never animate `d`, `fill`, a colour, or a size in
  lettering.
- No `transition`, no `infinite`, no iteration count, no `running`, no `@media`, no animation in a `style` attribute.
  The page handles print and reduced motion; a figure never does.
- No less-than sign and no ampersand anywhere inside `<style>`, comments included. The file must stay well-formed.
- A CSS `transform` on an SVG part replaces its `transform` attribute, and its lengths need units
  (`translate(12px, -8px)`; one px is one unit). To turn a part about its own middle, give it
  `transform-box: fill-box; transform-origin: 50% 50%`. Do not put `var()` inside a keyframe: give each part its own
  short `@keyframes` instead, as the four lifting cells have.
- Give each part's own attributes the poster frame where that is cheap: `opacity="0"` on a part the poster does not
  show, a moving marker placed where it ends. Then the file still shows the poster where no stylesheet is read.

### 4. Frames that read as stills

- **The poster** is one frame that is a complete figure with no motion and no controls. Choose the frame that says the
  most alone. It should be one of the stages, and it is usually the last.
- **Every stage is at rest.** At each stage's `t`, nothing is half faded and nothing is half way. Hold the keyframes
  on both sides of a stage (`0%, 14% { … }`, `97%, 100% { … }`), and leave at least 6 hundredths of rest at the very
  start and 3 at the very end, so a student who presses Play sees the first state before it changes.
- **Words change at the half-way point.** The page shows stage 2's sentence from half way between stage 1 and
  stage 2. A word in the drawing that is only true of one stage should change there too (in the reference, "Intact"
  gives way to "Disrupted" at 21 to 25, and the half-way point is 25). Two words that take turns in one place fade
  one after the other, never through each other.
- **Nothing the student needs exists only in motion.** Each stage has a sentence a student can read instead of
  watching, and the poster carries every label it needs.
- **Nothing jumps.** A part that appears fades in over at least 3 hundredths. A part that moves is given a keyframe
  for everywhere it has to be. The browser test steps through 200 frames and reports a part that leaps.
- Write "the score" as a comment at the top of `<style>`: which hundredths each change occupies. Write it first.

### 5. The stage data

Inside `<metadata class="skm-data">`, as JSON (escape `&` as `&amp;` and `<` as `&lt;`):

```json
{
  "name": "barrier-wall",
  "title": "The outer layer as a wall, from intact to disrupted",
  "seconds": 6,
  "poster": 1,
  "drive": "scrub",
  "stages": [
    { "t": 0, "label": "Intact", "say": "One plain sentence." },
    { "t": 0.5, "label": "Lipids missing", "say": "One plain sentence." },
    { "t": 1, "label": "More water escapes", "say": "One plain sentence." }
  ],
  "note": "Illustration. Not to scale. …"
}
```

| Field | Rule |
|---|---|
| `name` | The file name without `.svg`. |
| `title` | The same words as `<title>`. It names the controls for a screen reader. |
| `seconds` | How long one play-through takes: a number from 4 to 8. About two seconds for each stage after the first. |
| `poster` | The `t` of the poster frame, 0 to 1. The same number as the fallback in `var(--t, …)`. |
| `drive` | `"scrub"`: the figure plays through once when first seen, then the student drives it. `"scroll"`: the drawing follows its own place in the window instead. Use `"scrub"`. Ask the editor before using `"scroll"`: it suits only a figure about moving down a page, and none is planned. |
| `stages` | Two to five, in order. The first at `t` 0, the last at `t` 1. |
| `stages[].label` | One to three words, sentence case, no full stop, 18 characters or fewer if you can (longer wraps on a phone). It becomes a button. |
| `stages[].say` | One plain sentence, ending in a full stop, under 170 characters, that a student could read instead of watching. It says what the drawing shows at that stage and nothing the drawing does not show. |
| `note` | The caption line. It must say "Illustration" when the drawing simplifies (it nearly always does), "Not to scale" where that applies, "Fictional" for anything invented. If the motion could be read as a clock or an order of events, say here that it is neither. |
| `autoplay` | Optional, off by default (owner, Dec 14: figures wait for a tap). `true` plays one silent play-through the first time the figure is half in view. |

### 6. Truth, and the words

- A figure shows only what a source supports. The sources are `../README.md` (what each still figure may show, and
  why), `../../research/verified-facts-a.md` and `verified-facts-b.md`, and Evelyn's own answers in `knowledge/`
  (verbatim only). No invented numbers, curves, percentages, timings or schedules.
- Motion adds claims a still does not make: an order, a speed, a cause. Draw only the ones a source supports, and
  disown the rest in the note. `barrier-wall` moves between two states and its note says it shows neither how fast
  nor in what order.
- A motion version of a still figure keeps that figure's lettering and facts. List every difference in your section.
- Every word on a figure, in its data, in `<title>` and in `<desc>`: never call skin, a skin type or a reaction
  "normal"; no promise or hint of a result; no brand names; no prices of Evelyn's products or services; no em or en
  dash as punctuation; no exclamation mark; US English.
- Evelyn's limits (`knowledge/hard-lines.md`): nothing that diagnoses, nothing that advises on a prescription,
  nothing that teaches an at-home blade, needle or professional peel.

## Recipes from the reference

**A part that fades.** `opacity` between two holds. Three or four hundredths is quick, eight is gentle.

**A part that moves or turns.** `transform`, with `transform-box: fill-box; transform-origin: 50% 50%` to turn it
about itself. See `.skm-lift-1`.

**A line that draws itself.** Put `pathLength="100"` on the path and `stroke-dasharray: 100 100` in its rule. Then
`stroke-dashoffset: 100` shows none of the line and `0` shows all of it. See `.skm-climb-1`, where the offset starts
at 92.47 because the first 7.53 hundredths of that line (a short stem) are drawn from the start.

**A marker that rides a line** (the arrowhead at the tip of the climbing water). Draw the marker once at `0 0`,
pointing up, and move it by `transform: translate(Xpx, Ypx) rotate(Adeg)`. It needs one keyframe wherever the line
changes direction: one where the line enters a corner and one where it leaves. The percentage for a point at length
`s` along the line is

    p = p0 + (s - s0) / (L - s0) × (p1 - p0)

where the line draws from `p0` to `p1` (50 and 92 in the reference), `L` is the whole length of the path
(`path.getTotalLength()` in a browser console) and `s0` is the length already drawn at `p0`. If that is more than the
figure needs, let the line draw and fade the arrowhead in where the line ends.

**Something that thins and breaks.** Behind the cells along the two paths lies a copy of the edges that face each
seam, stroked in the paper colour, in one group. The group's `stroke-width` grows, so the lipid draws back from the
cell walls, thins, breaks into islands and is gone. See `.skm-thin`.

**Something that draws back from an edge.** A paper-coloured cover with a ragged edge, inside a `clipPath`, slid in
with `translateY`. See `.skm-top`.

## What the page does with a figure

The builder calls one function and gets this markup (it is the whole figure where there is no script):

```html
<figure class="sk-fig sk-motion" data-motion="<name>">
<div class="sk-motion-stage" role="img" aria-label="<title>. <desc>"><svg aria-hidden="true" focusable="false" class="skm skm-<name>" …>…</svg></div>
<ol class="sk-motion-steps"><li><b>Label.</b> Say sentence.</li>…</ol>
<figcaption><span class="sk-fig-n">Fig. 2</span> Lesson caption. Note.</figcaption>
</figure>
```

The inline copy of the SVG has its comments removed, its stylesheet packed, and its `<title>` and `<desc>` moved onto
the frame around it (so no tooltip follows the pointer). The stage data stays inside it, for the script.

`js/skin-school-motion.js` then adds, between the drawing and the caption:

- a **Play** button (it reads Pause while playing, and Replay at the last frame once it has played);
- a **slider**, a real `<input type="range">`;
- the **stages** as numbered buttons, the current one under a heavy rule;
- the current stage's **sentence**.

and puts the numbered list away on screen. What it does:

- Before the student has seen the figure it waits on the first frame. When half of the drawing has been in view for
  half a second it plays through once, at the speed `seconds` gives, and comes to rest on the poster. It never plays
  by itself again and never loops. A figure scrolled straight past keeps its play-through for later.
- A stage button glides to that stage. The slider and the Play button do what they say. From the student's first
  touch of any control, nothing moves unless they move it.
- Dragging on the drawing does nothing, with a mouse or a finger, so a thumb scrolling the page over a figure scrolls
  the page.
- With "reduce motion" set, nothing plays by itself: the figure stays on its poster (the stylesheet holds it there
  even if the script were to misbehave). The stage buttons jump with no glide. The slider works. Play still plays,
  because then the student has asked for it.
- A `"drive": "scroll"` figure follows its place in the window: first frame when the middle of the drawing is 85% of
  the way down, last frame at 35%. The first use of any control ends that for the visit. With "reduce motion" set it
  is an ordinary figure on its poster.
- In print, and whenever the script is missing: the poster frame, whatever was on screen, then the stages as a
  numbered list, then the caption. No controls.

### Accessibility

- The drawing is one image whose name is the `<title>` followed by the `<desc>`.
- The controls are a labelled group ("Controls for the drawing: <title>"). Tab reaches Play, then the slider, then
  each stage button; all are native elements, at least 44 px tall and wide, with a 2 px focus ring.
- The slider is named "Move through the drawing" and reads its place as "Stage 2 of 3: Lipids missing". Left and
  Right Arrow move two hundredths of the way, Page Up and Page Down move a stage, Home and End go to the ends.
- The stage on show carries `aria-current="step"`.
- The sentence is a polite live region, switched on by the student's first use of a control. The play-through that
  starts by itself, and scroll driving, announce nothing.
- Nothing flashes, nothing loops, and the height of the figure never changes while it is used (every stage's
  sentence is set unseen in the same place, so the tallest holds the room).

## Testing

All from `lumevina/`. None of these commands touches the course pages or runs the site builder.

```
node scripts/skin-school-motion.mjs --check [name ...]
node scripts/skin-school-motion.mjs --harness
node scripts/skin-school-motion.mjs --test [name ...] --shots <folder>
```

- `--check` reads the file against the rules above: well-formed, the root, ids, selectors and keyframe names, the
  `--t` rule and its poster, nothing that loops or runs, nothing from outside, the stage data, lettering sizes, the
  eight colours, line weights, and the words (dashes, exclamation marks, "normal", promises, US spelling). "fix" lines
  must be fixed. "look" lines are for your judgment.
- `--harness` writes `_harness.html`: every figure in this folder, set by the same function the builder will call,
  inside the wrappers of a lesson page, loading `css/styles.css`, `css/journal.css`, `css/skin-school.css`,
  `css/skin-school-motion.css` and `js/skin-school-motion.js`. To look at it yourself, serve `lumevina/` on a port
  of your own (`python3 -m http.server <port> --bind 127.0.0.1`), open
  `/docs/skin-school/figures/motion/_harness.html`, and stop the server by its process id when you are done.
- `--test` runs the check, then serves the folder to itself on a free port and opens the test page in Chromium at
  320 x 700, 390 x 844 and 1440 x 900. It needs Playwright, which is installed here. It takes about a minute a
  figure, so allow it three minutes before deciding it has hung. Name your figure and the page it tests holds only
  that figure, made in memory, so a half-drawn figure of someone else's cannot disturb your run. For each figure and size it confirms: the figure waits, plays once, rests on the
  poster and does not play again; at `t` 0, 0.25, 0.5, 0.75 and 1 every visible label is at least 11 px, inside the
  drawing and clear of every other label; every control is 44 px and named; each stage button arrives and shows its
  sentence; Tab order, arrow keys, Home, End, Page keys, Space and Enter; dragging on the drawing does nothing and
  dragging the slider works; no part leaps between frames; no sideways scroll; no console errors. Then again with
  reduced motion, again with JavaScript off, the file opened by itself, and print. With `--shots` it saves a
  screenshot of each of those and a PDF.
- **Then look.** The test cannot see whether a frame reads. Open every image from `--shots` with the Read tool,
  the 320 px ones first. For each of the five frames ask: would a student know what this shows if it were the only
  frame they saw; is the accent on one thing; has any label lost its subject; does anything touch that should not.
  Look at `<name>-320-noscript.png`, `<name>-print.png` and `<name>-alone.png` as figures in their own right.

Not covered by the test, so say so in your report: Safari and Firefox (only Chromium is installed here), a real
phone, a real screen reader, and paper.

## The figures

### barrier-wall (lesson 1-3)

The motion version of `../barrier-wall.svg`. Read that figure's section in `../README.md` first: the facts, the
sources and their standing are the same and are not repeated here. Nothing new was looked up for this figure.

- Shows: one section through the outermost layer, surface at the top. At the start, flat cells stacked like bricks
  with lipid (accent tint) in every seam and three arrows of water turning back under the wall. Scrubbed forward, the
  lipid draws back from the top, thins and breaks along two winding paths, and the four top cells lift. Then the two
  arrows under the opened seams stop turning back, climb the paths and leave through the top. The arrow under the
  middle seam, which keeps its lipid, goes on turning back.
- Stages: Intact (`t` 0), Lipids missing (0.5), More water escapes (1, the poster). Six seconds.
- Words in the drawing, all from the still figure: Intact. Disrupted. Surface. Less water escapes. More water
  escapes. Skin cell. Lipids between the cells.
- Facts: bricks and mortar, the intact layer holding water, and more water leaving a disrupted one, as sourced in
  `../README.md` section 2 (sources 13, 14 and 15 there, which that file marks as read through a fetch tool and
  still to be compared with the page by eye) and `verified-facts-a.md` A9.4 to A9.6.
- What the motion adds, and how it is kept honest: a still shows two states; a slider between them could be read as
  a clock, or as the order in which things happen in skin. No source gives either. The note says so: "It does not
  show how fast, or in what order, anything happens in skin". Dragging backward is the same drawing in reverse and
  is not a picture of repair; nothing on the figure says repair.
- Differences from the still figure:
  1. One wall that changes, in place of two walls side by side. On a 320 px phone the two walls of the still are
     139 px wide each; this one is 276 px, and the change is what the student moves. The poster is the disrupted
     state; the intact state is the first stage, in the drawing and in words.
  2. At the end, the middle arrow still turns back, under a seam that still holds its lipid. The still's disrupted
     panel draws no arrow there. This is the still's own intact arrow left where the wall is still intact, and stage
     3's sentence says it ("while it still turns back where lipids fill the seam"). To remove it, give that arrow the
     classes `skm-a skm-hook` so it fades with the other two, and end stage 3's sentence at "escapes".
  3. The cells do not shrink along the paths (the still trims them to open the seams). Only the top row moves.
  4. Lettering is 28 and 32 units in place of 22 and 24, and lines are 1.5, 2 and 2.5 in place of 1, 1.25 and 1.5.
  5. "Intact" and "Disrupted" take turns in one place, as do "Less water escapes" and "More water escapes".
- Left out, as in the still: irritants getting in, how long repair takes, what repairs it, any way to judge one's
  own barrier.
- Simplifications: as in the still (real cells are far flatter and the layers far more numerous; the path between
  cells is drawn wide open for clarity), plus the one stroke whose width is animated, which stands for lipid thinning.
- Evelyn must check: everything the still's section lists (the words Intact and Disrupted against her own
  "compromised" and "impaired skin barrier"; that the lesson around it says nothing about a reset clock), the three
  stage sentences, the note, and difference 2 above.
- Suggested lesson caption (the note is added after it by the builder): The outermost layer, drawn as a wall: flat
  cells for bricks, lipids in the seams. Where the lipids are missing, more water finds a way out.
- How it was drawn: by a small throwaway script (seeded, so the cells are the same on every run), as the still
  figures were. The script is not part of the project. The file is the source now and is meant to be edited by hand.

### layering-order (lessons 3-2 and 6-1)

A new figure. It has no still version one folder up.

- Shows: Evelyn's morning order of steps as six bars that land one at a time and pile up from the bottom, each bar
  thicker than the one under it, each named as it lands. A thin arrow at the left says the pile is read upward. Her
  rule, "Thin to thick", stands beside the heading in the accent colour, and the bars are the accent too: the accent
  marks the rule and the bars that show it. Two lines under the pile never move.
- Stages: Six steps (`t` 0), First two (0.33), Next two (0.67), Last two (1, the poster). Seven seconds. The stage
  names are short on purpose: with four stages a button on a 320 px phone is about 60 px wide, and "Moisturizer" broke in two.
- Words in the drawing: Morning. Thin to thick. 1, 2, 3, 4, 5, 6. Cleanser. Toner. Serum. Eye gel. Moisturizer. SPF.
  Skip the steps you don't own. A product's printed directions and a prescriber's instructions outrank this order.
- Facts and where they come from:
  - The six steps and their order, hers, word for word: "Morning: cleanser, toner, serum, eye gel, moisturizer, SPF."
    (`knowledge/routine.md`, "The order of steps, morning and night"). Lesson 3-2's reference card quotes the same
    line (claim 3-2.c8); the two were compared and agree. Nothing was added to her list.
  - The rule, hers, word for word: "Thin to thick, and a spot treatment goes on last, only on the spot." (the same
    answer; claim 3-2.c10). Only the first three words are drawn.
  - "Skip the steps you don't own." is the note on lesson 3-2's reference card ("The full order from my client notes.
    Skip the steps you don't own."). It is the course's line, written in her voice; it is not in `knowledge/`.
  - "A product's printed directions and a prescriber's instructions outrank this order." is the course's rule, not
    hers. Lesson 3-2's card has it as "What outranks it: A product's printed directions, and anything your prescriber
    or pharmacist told you." (claim 3-2.c11, marked `pending-evelyn` there); lesson 6-1 as "A printed direction
    outranks a general order, mine included. A prescriber outranks both."
  - The evening order in the note is lesson 3-2's card, word for word: "Cleanse (double cleanse if you wore makeup or
    SPF), toner, your treatment product, serum, eye gel, moisturizer." The card leaves out four of her words after
    "treatment product" ("(your active or acne med)", claim 3-2.c9), and so does the note.
- The evening order is in the caption line and not in the drawing, for three reasons. It holds "your treatment
  product", whose place is set by its own directions or by a prescriber, which is the very thing the figure says
  outranks the order; a bar of some drawn thickness for it would be invented. A second pile would halve every bar on
  a phone, or need a second poster. And the evening differs from the morning by two steps, which a sentence says
  completely. The note cannot be dropped by a lesson, so the evening order travels with the figure.
- What the motion adds, and how it is kept honest: an order is the one thing a still cannot enforce (a pile can be
  read from either end), and here the order is the fact. The bars also say something a list does not: that each step
  is thicker than the last. That is her rule applied to her list, not a measurement, and the note says so: "They
  measure no product and are not a picture of what stays on skin." No skin is drawn. A cleanser is washed off and an
  eye gel covers only the eye area, so a drawing of six films on a face would have been false.
- Deliberately left out: the spot treatment ("goes on last, only on the spot"), her reminder to wash hands before eye
  products, makeup, waiting times, any second product in a step, and the American Academy of Dermatology's shorter
  general order (verified-facts-a.md, A5.6), which lesson 6-1 gives in words.
- Simplification to know about: the bars thicken evenly from the first step to the last. Lesson 3-2's own exercise
  calls toner "the thinnest thing here" and gives no reason of thickness for cleanser coming first. The drawing makes
  cleanser the thinnest bar because her sentence puts the rule under the whole list. If she says cleanser is first for
  another reason, bar 1 should be drawn as an open outline, and the first two stage sentences changed to match.
- Evelyn must check: that her rule may be drawn across all six steps, cleanser and SPF included; "Skip the steps you
  don't own" (not her words); the outranking line (not her words; her own advice to clients is to follow the routine
  she gives them); and that her evening order may be printed in a caption without "(your active or acne med)". Her
  notes elsewhere put serum before toner for dry skin (claim 3-2.c8, uncertainty): the figure shows `routine.md` only.
- Suggested lesson caption (the note follows it): Evelyn's morning order, one step at a time. The rule under it is
  thin to thick, so each bar is drawn thicker than the one before.
- How it was drawn: by a small throwaway script, not part of the project. The file is the source now.

### breakout-forms (lesson 8-1)

A new figure. It has no still version. Lesson 8-1 is still a draft (`docs/skin-school/drafts/m08-breakouts/8-1.mjs`).

- Shows: one pore in section, enlarged, under a flat skin surface, with an oil gland at its side. Scrubbed forward:
  oil (accent tint) rises in the pore and small flakes (dead skin cells) arrive in it, and a plug outlined in the
  accent closes the opening; small dark rods (bacteria) appear inside; then the pore grows from its floor and the skin
  on either side of the opening rises. The accent marks one thing: the oil, and the plug it makes with the cells.
- Stages: Open pore (`t` 0), Plugged (0.33), Bacteria (0.67), Swelling (1, the poster). Seven seconds.
- Words in the drawing: Inside one pore. Not to scale. Surface. Opening. Oil gland. Oil and dead skin cells plug the
  opening. Bacteria. Swelling. ("Opening" gives way to the plug's label in the same place.)
- Facts and where they come from, all from `docs/skin-school/research/verified-facts-b.md`, section B14 (American
  Academy of Dermatology, pages checked 2026-12-14 by the source desk; nothing new was opened for this figure):
  - Stage 2: "A whitehead forms when excess oil and dead skin cells build up and plug the opening of a pore." and
    "Acne develops when pores become clogged." (B14.3 and B14.1; Acne: Signs and symptoms,
    https://www.aad.org/public/diseases/acne/really-acne/symptoms, and Acne: Who gets and causes,
    https://www.aad.org/public/diseases/acne/causes/acne-causes).
  - Stage 3: "Sometimes excess oil, dead skin cells, and bacteria get trapped inside a pore." (B14.3, the same page).
  - Stage 4: "When a pore fills with enough excess oil, dead skin cells, and bacteria to cause inflammation (swelling)
    that goes deep into the skin, an acne nodule or cyst develops." (B14.3). The drawing shows the swelling. It does
    not name what the Academy says develops.
  - The oil gland: "During puberty, hormones called androgens increase the size of the skin's oil glands. These
    glands start making more oil, which can clog pores." (B14.2). Only "oil glands make oil" is used.
  - The last sentence of the note: "Sometimes, it's difficult to tell what types of breakouts you have. If you're
    unsure, a dermatologist can tell you." (B14.4; Acne: Overview,
    https://www.aad.org/public/diseases/acne/really-acne/overview).
- Drawn from general anatomy, not from a quoted sentence: the shape of the pore, that the oil gland joins it at the
  side, and where in the pore the oil, the cells and the bacteria sit. `../skin-layers.svg` draws the same gland beside
  a hair follicle and says the same of itself. No hair is drawn: B14 does not mention one.
- What the motion adds, and how it is kept honest: the source is itself a sequence (build up, plug, trapped, fills,
  swelling), so an order is supported, and a still of the last frame cannot show what came first. Two things the
  motion could seem to claim are disowned in the note: that every pore goes through every step ("The later steps do
  not always follow: its word is 'sometimes'") and how long anything takes ("The drawing shows no timing"). Oil
  rising from the floor of the pore is a way to draw "build up"; no source says where it starts.
- Deliberately left out, so that the figure explains a process and sorts nobody's spots: the names whitehead,
  blackhead, pimple, nodule and cyst; the dark top of a blackhead and the Academy's apple comparison (the lesson tells
  it in words); pus; any view from the surface; colour for redness; hormones; picking; any treatment; and the draft
  lesson's "bacteria that already live on skin can multiply quickly", which is on the Academy's page but not in B14.
- Simplifications: a real pore is far narrower and holds far more than a dozen cells and ten bacteria; bacteria
  cannot be seen at this scale; swelling is drawn as the pore growing by about an eighth and the skin over it rising
  34 units.
- Evelyn must check: that "Swelling" may stand for the Academy's "inflammation (swelling)"; that she is content for
  the course to show this at all (her notes say "Acne is multifactorial"; what is wrong with one person's skin is on
  her hard-lines list, and the figure and its note stay on the general side of that line). A reviewer who knows
  histology should look at the anatomy once, as for `../skin-layers.svg`.
- Suggested lesson caption (the note follows it): One pore, in the order the American Academy of Dermatology tells
  it [1]: oil and dead skin cells plug the opening, bacteria are sometimes trapped inside as well, and a pore that
  fills far enough swells.
- How it moves, for whoever edits it: the oil is one tinted sheet sliding up inside a `clipPath` the shape of the
  pore. The swelling is a `scale` of the whole pore about its lowest point, so the floor stays put, the sides move
  out and the opening rises 34 units; the lines inside grow about an eighth heavier with it, which cannot be seen. The raised
  skin is two shapes that start 34 units too low and slide up from behind a second `clipPath`. A stroke that keeps its
  weight (`vector-effect`) was tried and dropped: it ignores the drawing's own scale and comes out twice as heavy on
  a phone.

### week-readback (lessons 4-2 and 6-3)

A new figure. It has no still version.

- Shows: a ruled record of one invented learner's week, Monday to Sunday, evenings only, read back a day at a time.
  It starts as seven day names on blank lines. Each evening's entry arrives in turn. Two products with different
  names that both exfoliate are set in the accent colour with a dot, and each evening that has either adds one to a
  running count at the right-hand edge. On Sunday both are used, a bracket is drawn round the two and labelled
  "Doubled up", and the count goes up by one, not two. The last stage sets the count under the record.
- Stages: Blank week (`t` 0), Weekdays (0.33), Weekend (0.67), The count (1, the poster). Eight seconds.
- Words in the drawing: One week of evenings. Fictional. Exfoliates. Evenings counted. Monday to Sunday. Glow toner
  (four times). Retinol serum (twice). Nothing extra. Glow pads. Doubled up. 1, 2, 3, 4. 4 evenings with something
  that exfoliates. 1 evening doubled up.
- What is made up, and where it comes from: all of it. The week is the evening column of the invented week in lesson
  4-2's table ("Glow toner", "Retinol serum", "Glow toner", "Retinol serum", "Glow toner", "Nothing extra", "Glow
  pads, glow toner"), so the figure and the table beside it never disagree. The count is that column added up.
  Lesson 4-2 counts mornings as well and reaches twelve uses; the figure counts evenings only and says so in its
  heading, its sentences and its note.
- The one fact, that both accent products exfoliate: lesson 4-2 gives the toner's back label glycolic acid and the
  pads' lactic acid. "The most common AHAs in cosmetic products are glycolic acid and lactic acid." (FDA, Alpha
  Hydroxy Acids, `../README.md` source 6; verified-facts-a.md, A10.10). "Chemical exfoliation uses chemicals, such as
  alpha and beta hydroxy acids, to dissolve dead skin cells." (AAD, How to safely exfoliate at home, source 9 there;
  A10.2). The words "Doubled up" follow Evelyn's "what matters is not doubling up: two exfoliants, two retinoids or
  several actives at once" (`knowledge/client-questions/cq-routine.md`, line 15), which lesson 4-2 quotes.
- No schedule and no right number, on purpose: "How often you exfoliate depends on your skin type and exfoliation
  method." (AAD, A10.6: it gives no schedule). The figure shows what happened and counts it. It does not say four is
  many or few, does not show the toner's invented "up to three evenings a week", and marks no evening as wrong. Even
  "Doubled up" is a description: two things that exfoliate on one evening.
- What the motion adds: the skill of the lesson is counting while reading, and the running count at the edge goes
  up in step with the entries, so the student watches a total being made instead of being handed one. It also shows
  the one thing a finished table hides: Sunday's second product adds no evening. This is a smaller gain than the
  other figures make. As a still, the poster is a complete table.
- Deliberately left out: mornings (lesson 4-2's table has them); the retinol serum's place in the story (the lesson
  says it "matters anyway", and why; the figure leaves it in ink and does not count it); what any label says about
  how often; strengths; the learner's skin.
- Evelyn must check: nothing here is hers except the phrase behind "Doubled up". A note for the editor: the lesson's
  invented names "Glow toner" and "Glow pads" sit close to a serum on her shelf whose name begins "GlowTone". If the
  lesson changes them, change the seven entries here and the three sentences that name them.
- Suggested lesson caption for 4-2 (the note follows it): The evenings of the same invented week, read back a day
  at a time. The mornings are in the table above. For 6-3: One invented week of evenings, read back a day at a time.
  The method is the point: write down what happened, then count.
- How it was drawn: by a small throwaway script. The file is the source now.

### sun-day (lessons 2-3 and 10-1)

A new figure. It has no still version. Read `../README.md`, section 5 (drug-facts), beside it: the two directions
are the same two lines that panel prints.

- Shows: a strip of hours from 7 a.m. to 5 p.m., a tick an hour, with a dotted arc above it and a small sun that
  crosses the arc as the day is played, always above the hour it shows. One invented person is outdoors from ten
  until two: a bar on the strip that fills as the time passes, and a bracket under it labelled "Outdoors". Three
  marks in the accent colour land on the strip: Apply at 9:45, with the 15 minutes to ten o'clock bracketed, and
  Reapply at 11:45 and at 1:45, each joined to the mark before it by a span labelled "2 hours". Under the strip, the
  two directions are set word for word. Everything a label says is in the accent; the day is in ink.
- Stages: Morning (`t` 0), Apply (0.3), Reapply (0.6), The day (1, the poster). Eight seconds.
- Words in the drawing: One day outdoors. Fictional. 10 a.m. Noon. 2 p.m. Outdoors. Apply. 15 minutes. Reapply
  (twice). 2 hours (twice). Directions on a sunscreen label. "apply liberally 15 minutes before sun exposure".
  "reapply at least every 2 hours".
- Facts and where they come from (`docs/skin-school/research/verified-facts-a.md`, section A4; the monograph was
  read by the source desk on 2026-12-14 and was not reopened for this figure):
  - "(ii) The labeling states '[bullet] apply [select one of the following: 'Liberally' or 'generously'] [and, as an
    option: 'And evenly'] 15 minutes before sun exposure'." (A4.9; FDA, Over-the-Counter Monograph M020, section
    M020.50(e)(1)). The drawing chooses "liberally", as `../drug-facts.svg` does.
  - "(4) For products that do not satisfy the water resistance test ... The labeling states '[bullet] reapply at
    least every 2 hours [bullet] use a water resistant sunscreen if swimming or sweating'." (A4.8; M020.50(e)(4)).
    A water resistant product's label says more ("after 40 minutes of" or "after 80 minutes of" swimming or sweating,
    "immediately after towel drying", and "at least every 2 hours", M020.50(e)(3)); the note says so.
  - The last sentence of the note uses the label's own phrase: "if used as directed with other sun protection
    measures" (A4.5; M020.50(c)(2)). The same section calls labeling that implies sunscreen alone does the work
    misbranded, which is why the note says the other measures are missing from the picture.
- What is made up: the day, the person and the hours outdoors. Ten until two is the made-up Saturday of lesson 2-3
  ("Tomorrow you'll be outdoors from ten until two"), so the figure and that lesson's case agree. The two reapply
  marks are the latest moments the direction allows after the mark before; "at least every" allows sooner.
- **Not drawn: the American Academy of Dermatology's advice to seek shade when the sun's rays are strongest.** The
  brief asked for it from section A5, with its hours. Section A5 holds no such sentence, and neither research file
  gives any hours for it (both were searched for "shade", "strongest", "10 a", "2 p.m." and "midday"). What the
  project does hold is the Academy's list without a time of day, quoted in lesson 10-1 (claim 10-1.c10): "You can
  protect your skin by seeking shade, covering up with sun-protective clothing ... and using sunscreen that is
  broad-spectrum, SPF 30 (or higher), and water-resistant." A measure with no hour has no place on a strip of hours,
  and an hour without a source is an invented number, so the strip carries the label's two directions only. When the
  source desk records the sentence with its address, it can be added as a band on the strip between the two hours it
  names, lettered in its own words. The fictional time outdoors would not need to move.
- What the motion adds, and how it is kept honest: the two directions are lengths of time, and the strip is drawn to
  scale (60.8 units to the hour), so the student sees how short 15 minutes is beside 2 hours, and how many times "at
  least every 2 hours" lands in four hours. The moving sun gives "now". The arc is the sun's path across the sky and
  nothing else: the note says it "measures nothing". There is no curve of ultraviolet light, no index and no "peak".
- Deliberately left out: SPF numbers, how much to apply (the label gives no amount, A4.9; lesson 2-3 has Evelyn's
  measure), swimming and sweating, makeup, windows and days indoors (A5.7; hers), clouds, the shade advice above,
  and Evelyn's own "Reapply every two hours while outdoors" and "every 2-3 hours" (two of her notes differ, A4.8).
- Simplifications: the strip shows ten hours, not the whole day, so that 15 minutes is 15 units wide (6 px on the
  smallest phone); the sun is highest at the tick marked Noon; sunrise and sunset are not shown.
- Evelyn must check: nothing here is hers. She should say whether a figure that shows the label's "at least every 2
  hours" may stand in lesson 2-3 beside her own reapplication lines, which differ from each other (verified-facts-a.md,
  A4.8, "Conflict to flag").
- Suggested lesson caption for 2-3 (the note follows it): The made-up Saturday, ten until two, with the tube's two
  directions set on it to scale. For 10-1: One invented day outdoors, with the two directions every US sunscreen
  label carries set on it to scale.
- How it was drawn: by a small throwaway script. The sun has one keyframe for every quarter of an hour it travels,
  worked out from the circle its arc is cut from, so a hand edit of the arc means working those out again.

### shelf-sort (the course entry page, and the worked example on the Shelf Edit page)

A new figure, and the only one driven by the page's scroll (`"drive": "scroll"`, as its brief asked). It has no
still version: it is the owner's workbook example, "The shelf edit", page 1.

- Shows: three line drawings standing in a row, each under its workbook label: a jar (At home, Half a jar left), a
  jar with a lid (In your cart, A second moisturizer) and a small tube (Free sample, Directions rubbed off). Under
  each is an empty shelf with a word: Stays, Goes, Waits. As the page is scrolled, the half jar comes down to Stays,
  then the jar from the cart to Goes, then the sample to Waits, one at a time; a line is drawn under each word as its
  thing arrives, and a pale copy of each drawing stays where it stood. The accent marks the three words.
- Stages: Three things (`t` 0), Stays (0.33), Goes (0.67), Waits (1, the poster). Seven seconds if played.
- Words in the drawing: One way to sort it. Fictional exercise. At home. Half a jar left. In your cart. A second
  moisturizer. Free sample. Directions rubbed off. Stays. Goes. Waits.
- Where every word comes from: `docs/skin-school/course.mjs`, `shelfEdit.worked` (which CONTRACT.md, section 10,
  says is the owner's wording, used as written). `sortK`: "One way to sort it". `objects`: "At home" / "Half a jar
  left", "In your cart" / "A second moisturizer", "Free sample" / "Directions rubbed off". `rows`: "Stays", "Goes",
  "Waits" and their three sentences. `foot`: "Fictional exercise. The price is illustrative." The labels are set in
  sentence case, as `course.mjs` has them (the page sets them in small capitals with a style).
- The three sentences are the stage sentences, word for word, each after three or four words that say which thing
  moved: "The half jar at home: I use my usual moisturizer most nights. I like how it feels, and I still have plenty
  left." "The second moisturizer in your cart: I take the $38 jar out of my cart. I can't think of anything I'd want
  it to do differently." "The free sample: I'll set the sample aside. I want to read the full directions before I
  decide whether to try it." So the sentence arrives under the drawing as its thing lands, in the page's own type,
  and without a script or on paper the numbered list under the poster reads as the workbook's list does. The check
  reports "more than one sentence" for these three: that is the owner's wording and was left alone.
- Why the sentences are not lettered inside the drawing: each is about 95 characters. Set beside its drawing at the
  smallest legible size they made a figure over 950 units tall whose text was smaller than the same sentences on the
  page around it, and the second and third drawings could not reach their rows without crossing a row already
  filled. The page already owns a place for one sentence at a time, at reading size.
- The footer is the figure's note, in full and alone: "Fictional exercise. The price is illustrative." The drawing
  itself says "Fictional exercise". The price ($38) appears only in the Goes sentence.
- The drawings are the three on the Shelf Edit page (`skin-school/shelf/index.html`, `svg.sk-obj-art`), path for
  path, set 1.5 times as large, with the bodies filled in the paper colour so each hides its pale copy until it moves.
- Lettering is 33 and 36 units here, not 28 and 32, because this figure does not stand in a lesson's column. Measured
  with the figure set into copies of the two real pages (made in memory; no file was changed):

  | Page | Screen | Drawing is | Smallest lettering |
  |---|---|---|---|
  | Shelf Edit, in place of the row of three drawings | 320 px | 276 px | 12.7 px |
  | Entry page, inside the tinted panel | 320 px | 241 px | 11.0 px |
  | Shelf Edit | 1440 px | 560 px | 25.7 px |
  | Entry page | 1440 px | 429 px | 19.7 px |

  On a laptop the Shelf Edit page therefore shows nine short labels at display size. That is the price of 11 px in
  the entry page's panel on a phone.
- What the motion adds: one decision at a time, which is the workbook's own point ("One decision is enough"), and
  the mapping of thing to word made by the thing itself moving. It is a modest gain over the still row of drawings.
- Scroll driving, as measured. The first frame holds until the middle of the drawing is 85% of the way down the
  window and the last arrives at 35%; this figure also rests for its first 8 hundredths and its last 11, so it reads
  as finished a little before the end. On the Shelf Edit page as it is built today the drawing's middle is at 109%,
  88% and 88% of the window when the page opens (320 x 700, 390 x 844, 1440 x 900), so it starts on its first frame
  at all three and reaches its last. Three things the page should know:
  1. A figure whose middle is already above 85% when the page opens starts part of the way through. If the worked
     example ever moves up the page, set `"drive": "scrub"` here (one word in the data) and it will play once when
     seen, like the others.
  2. If the page ends soon after the figure, scrolling cannot bring it to 35% and it stops short. On the test page
     at 390 x 844, with one paragraph under it, it stopped at 0.985. Both real pages run on long after it: scrolled
     by wheel at the three sizes, each copy went from its first frame to its last without a step backward.
  3. Following "Go straight to your turn" jumps past it. When the student scrolls back up to it, it shows its last
     frame and then runs backward as they go on up, which is what scroll driving means.
- Needs from the builder: set it as wide as the column allows (inside the entry page's panel it is 241 px on a 320 px
  phone; lettering is then exactly 11 px, with nothing to spare). The frame around every motion drawing is painted in
  the paper colour, so inside the entry page's tinted panel the drawing stands on a paper-coloured rectangle; say if
  that should be the panel's tint and the frame can be given it for that page (`--sk-motion-paper`; the three sorted
  drawings would then show as paper-coloured shapes on the tint, which suits them). It can stand in
  place of the row of three drawings (`ul.sk-objs`); if the sorted list under it (`dl.sk-sorted`) stays, each sentence
  is then on the page twice while its stage is on show, and the list could go, or the figure's sentences could be
  shortened to the first few words. That is the editor's choice.
- Evelyn must check: nothing new. The words are the owner's workbook's, which CONTRACT.md already lists for her
  approval ("A recurring exercise, proposed for Evelyn's approval").
- Suggested caption: none. The note is the workbook's footer and should stand alone.
- How it was drawn: by a small throwaway script that scales the page's three drawings. The file is the source now.

### skin-layers (lessons 1-1 and 8-1)

The motion version of `../skin-layers.svg`. Read that figure's section in `../README.md` first: the facts, the
sources and their standing are the same and are not repeated here. Nothing new was looked up for this figure.

- Shows: the still's section through skin, with the outermost band of the epidermis in the accent. At the start a
  drop of product hangs above the surface and the layers under the band are drawn in outline only, with the hair and
  its follicle. The drop falls, lands and spreads into a film that lies on the surface and stays there. Then each
  layer is drawn in, top to bottom, and its bracket and words follow: the epidermis (its cells), the dermis (its
  tint, fibers, the small vessel, the oil gland, with "Oil gland" and "Hair follicle"), the subcutaneous layer (its
  tint and fat).
- Stages: A drop (`t` 0), The surface (0.25), Epidermis (0.5), Dermis (0.75), Subcutaneous layer (1, the poster).
  Eight seconds.
- Words in the drawing, all from the still figure: Outermost layer / what you put on acts here first. Epidermis /
  the outer layer. Dermis / fibers, glands, vessels. Subcutaneous layer / mostly fat. Hair. Oil gland. Hair
  follicle. Not to scale.
- Facts: three layers, what the dermis holds, the subcutaneous layer as mostly fat, the outermost layer, and "acts
  here first", all as sourced in `../README.md` section 1 (source 12 there, read through a fetch tool and still to be
  compared with the page by eye; source 4, opened; `verified-facts-a.md` A9.1, A9.4 and A9.6). The stage sentences
  add three describing words the still's own section and alt already use: "thin" for the epidermis, "thicker" for
  the dermis, and "rows of cells down to a wavy base". Those are general anatomy, not a quoted sentence, like the
  shapes in the drawing.
- What the motion adds, and how it is kept honest: a drop that lands, and layers that appear from the top down. A
  reveal that moves downward could be read as the product travelling down. It is not: the film never leaves the
  surface line, nothing is drawn entering the band, and the note says so ("Nothing here shows a product moving
  through skin, or how far or how fast anything travels"). The still's hedge is kept: the words say "first", and
  the drawing does not say nothing goes further.
- Differences from the still figure:
  1. The section is the still's own paths, moved down 72 units to make room for the drop and rewritten as relative
     paths to one decimal place (the file would otherwise pass 40 KB). Nothing was redrawn. Left out because they
     cannot be seen: the paper fill under the epidermis, and the fibers and fat lobes that lie wholly outside the
     block.
  2. A drop and the film it becomes are new marks, in ink. The poster shows the film on the surface.
  3. The tint under the dermis and the subcutaneous layer is in two pieces that meet at the bracket's tick, so each
     can arrive with its own layer. Side by side they are the still's one tint.
  4. The heading stands at x 270 (still: 318) and its leader at x 424 (still: 420). The bracket is three pieces.
  5. "Hair follicle", "fibers, glands, vessels" and "Subcutaneous layer" are each set on one more line.
  6. Lettering is 28 units in place of 22 and 23, and lines are 1.5, 2 and 2.5 in place of 1, 1.25 and 1.5.
- Left out, as in the still: a sweat gland, nerves, any thickness, any claim about what reaches which layer.
- Simplifications: as in the still. The film is a flat lens far thicker than a product on skin.
- Evelyn must check: everything the still's section lists (the plain names; the line "what you put on acts here
  first", which is not hers), the five stage sentences, and the note.
- A histology reader should look once, as the still's section asks. The motion changes no shape.
- Lesson 8-1 also uses this drawing, to point at the hair follicle and its oil gland. The motion is about the
  surface, and with the script "Oil gland" and "Hair follicle" are not on show until the dermis stage. Lesson 8-1
  should keep the still.
- How it was drawn: by a small throwaway script that read the still's paths. The script is not part of the project.
  The file is the source now.

### label-anatomy (lesson 3-1)

The motion version of `../label-anatomy.svg` as that file stands now. The still was changed on December 14 while
this figure was being drawn: it now sets the jar at home from lesson 3-1 (the fictional Daily Moisture Cream), marks
niacinamide in place of fragrance, and draws one dashed line above the row that holds niacinamide and one below it.
Section 4 of `../README.md` still describes the earlier drawing (the fragrance list). This figure follows the file,
and lesson 3-1's own caption and claim 3-1.c17, which describe the file. Nothing new was looked up.

- Shows: the still's ingredient list, which never changes. At the start one dashed line stands above the row that
  holds niacinamide and asks "1% line here?"; that row and everything under it is shaded (at or below 1%, any order),
  and a bracket marks the four rows above as above 1%, most to least. The line slides down one row and asks "Or
  here?": now niacinamide is above it, its row is plain, and both brackets have followed the line. In the last stage
  a second line arrives where the first began, the upper bracket draws back above it, and the row between the two
  lines is striped. That last frame is the still.
- Stages: One guess (`t` 0), Another guess (0.5), Nothing marks it (1, the poster). Five seconds.
- Words in the drawing, all from the still figure: Ingredients, then the same fifteen names in the same order and
  the same line breaks, Niacinamide in the accent. Above 1%: most to least. 1% line here? Or here? At or below 1%:
  any order. Nothing on the label marks the line. Niacinamide could be on either side of it. Fictional label.
- Facts: descending order above 1%, any order at or below it, and that the label need not show concentrations, as
  quoted in `../README.md` section 4 from source 1 there (opened), and as lesson 3-1 registers them (claims 3-1.c6
  and 3-1.c17).
- What the motion adds, and how it is kept honest: the still shows both candidate lines at once. Here the student
  sees each reading by itself first: niacinamide below the line, then niacinamide above it, on a label that has not
  changed. Both places are invented, and the note says the line need not be in either. Dragging backward is the same
  drawing in reverse and means nothing more.
- A change from the brief: the brief asked for at least three places for the line. The still, as changed, has two,
  and lesson 3-1's caption says "either place". A third place would be a claim the still does not make and would
  contradict the caption, so there are two. A three-place drawing of the earlier fragrance list was made and tested
  before the still changed; it is not in the project.
- Differences from the still figure:
  1. One line moves between the still's two places in place of two fixed lines. The poster is the still.
  2. In the middle stage the niacinamide row is plain and the upper bracket covers five rows. The still has no
     such state: it is the second of the two readings the still's stripes stand for.
  3. "Fictional label" stands in the title row of the label, beside "Ingredients", in place of the foot.
  4. The dashed lines start at the label's edge (x 28) in place of overhanging it, because nothing may be drawn in
     the 28 unit margin. "At or below 1%: any order" breaks after "below", not after the colon.
  5. Lettering is 28 units in place of 22 and 23, and lines are 1.5, 2 and 2.5. The label is 456 units wide
     (still: 404) to hold the same line breaks at that size.
  6. While the line is on its way down the row it is drawn faint, so no frame shows a firm line through the names.
- Left out, as in the still: color additives and drug active ingredients, which have rules of their own.
- What is made up: the list (lesson 3-1's), and the two places.
- Evelyn must check: nothing here is hers. She should confirm she wants to teach the limit this way, and read the
  three stage sentences. The stage names use the word "guess", which is not in the still.
- For whoever keeps `../README.md`: its section 4, its table row and its suggested caption and alt still describe
  the fragrance drawing.
- Known limit: with Jost blocked, the longest row reaches the label's right edge and one note runs 3 units into
  the right margin. Nothing overlaps.
- How it was drawn: by a small throwaway script. The file is the source now.

### drug-facts (lesson 2-3)

The motion version of `../drug-facts.svg`. Read that figure's section in `../README.md` first, the two "not
verified" items above all: they stand here unchanged. Nothing new was looked up for this figure.

- Shows: the still's fictional sunscreen panel, read from the top down. At the start the first part (active
  ingredient and purpose) stands out with its note, and the four parts under it are faint. Each part then comes
  forward in turn and its bracket and note arrive in the margin: uses, warnings, directions, inactive ingredients.
  The last frame is the still: the whole panel, every note, the active ingredient and the directions tinted and
  bracketed in the accent.
- Stages: Active ingredient (`t` 0), Uses (0.25), Warnings (0.5), Directions (0.75), Inactive ingredients (1, the
  poster). Eight seconds.
- Words in the drawing, all from the still figure: Drug Facts. Active ingredient / Purpose / Zinc oxide 12% /
  Sunscreen. Uses / helps prevent sunburn. Warnings / Stop use and ask a doctor if rash occurs. Directions / apply
  liberally 15 minutes before sun exposure / reapply at least every 2 hours. Inactive ingredients. What protects,
  and how much. What it is for. When not to use it, when to stop. How to use it: how much, when, how often.
  Everything else in the formula. SPF and "Broad Spectrum" are printed on the front. Fictional label. Gray bars
  stand in for the rest of the text.
- Facts: what each part is for, the sentences on the panel, and what is printed on the front, as quoted in
  `../README.md` section 5 from sources 3, 4 and 5 there (all opened).
- Still not verified, exactly as for the still: the printed order of the parts (21 CFR 201.66 was not opened), and
  "12%" (invented; that a sunscreen states the amount as a percentage was not read on a page).
- What the motion adds, and how it is kept honest: an order of reading. The motion leans on the one thing the
  still's section marks unverified, the order of the parts, so that check matters more here than for the still:
  hold the drawing against a sunscreen in hand before a student sees it. The note says a real panel has more parts
  than the five drawn. The faint parts are still readable; nothing is hidden.
- Differences from the still figure:
  1. "Fictional label" stands in the title row of the panel, beside "Drug Facts", in place of the foot of the
     figure. "Gray bars stand in for the rest of the text" is still at the foot, on a line of its own.
  2. Fewer gray bars: one before the warning sentence in place of two, one under the directions in place of two,
     one under the inactive ingredients in place of two.
  3. "reapply at least every 2 hours" is on two lines, and the note "When not to use it, when to stop" on three.
  4. Lettering is 28 units (the title 36) in place of 22, 23 and 31, and lines are 1.5, 2 and 2.5.
  5. The veils are new: paper at 0.72 over each part not yet reached.
- Left out, as in the still: "Other information" and "Questions or comments?", water resistance, the SPF value.
- Evelyn must check: everything the still's section lists (whether she would rather show a real panel; that the
  reapplication line is the label's and not hers), the five stage sentences, and the note.
- Known limit: the drawing is 836 units tall, so on a laptop the panel and the controls do not both fit one
  window (the still is taller on a laptop than this is). With Jost blocked, two lines run about 12 units into the
  right margin and nothing overlaps.
- How it was drawn: by a small throwaway script. The file is the source now.

### timeline-90 (lesson 8-3)

The motion version of `../timeline-90.svg`. Read that figure's section in `../README.md` first. The open question
there comes first here too: whether Evelyn's sentence may be used in a figure at all.

- Shows: the still's strip of ninety day marks with her sentence set in two halves. At the start a marker (a pin in
  the accent) stands at day 1 and the days ahead of it are faint. It travels to day 90, the days behind it drawn at
  full strength, and stops there as one mark. Then its round head goes and ten marks leave it to each side, shorter
  the farther they go, the last running off the right edge, and the baseline goes on as dots: the still's last frame.
- Stages: Day 1 (`t` 0), Day 90 (0.5), It varies (1, the poster). Six seconds.
- Words in the drawing, verbatim and in order, on every frame: "I tell everyone give it 90 days to start seeing real
  results but it varies by severity of skin concerns, consistency, and proper home care and following it
  correctly". Then: Evelyn, from her client notes. Her experience, not a promise.
- Source, hers only: `knowledge/concerns/breakouts-and-acne.md`, line 52. The script that drew the file refused to
  write it unless the five lines of the sentence, joined, were a word-for-word run of that file. They are.
- What the motion adds, and how it is kept honest:
  1. The brief asked for "but it varies" to arrive at the end. Here it does not arrive: her whole sentence, with "but it
     varies" in the accent, and the line "Her experience, not a promise." are on every frame, the first included.
     Shown alone, the first half reads as a promise, and a student can stop the slider anywhere.
  2. A marker moving along a strip of days is a clock of the ninety days she names and of nothing else. The note
     says so, and says the spread has no measured width and is not a chart of when anyone sees anything.
  3. No stage sentence restates her words about results. Each describes the drawing, and the last quotes three
     of her words: "but it varies".
- Differences from the still figure:
  1. The marker is new. On the poster its upright is the middle mark of the spread and is heavier (2.5) than the
     other twenty (1.5); the still draws all twenty-one alike. Its round head is not on the poster.
  2. The marks stand where the still has them and are a quarter taller.
  3. Her sentence is 30 units (still: 26 and 24). The line under the rule is on two lines.
  4. The faint days ahead of the marker are new, and are gone by the time it reaches day 90.
- Not drawn, as in the still: her first answer to the same question ("3 to 6 months", line 50).
- Evelyn must check: whether her sentence may be used in a figure at all ("anything about results or guarantees" is
  on her hard-lines list). If she says no, this figure is not used. Then the three stage sentences and the note.
- Whether it earns its motion: least of the six. The still already says the whole thing, and the gain here is
  only that the student sees one hard mark turn into a loose one. If the editor wants fewer motion figures, this is
  the one to leave as a still.
- How it was drawn: by a small throwaway script that read the still's mark positions. The file is the source now.

### who-answers (lessons 11-3 and 12-3)

The motion version of `../who-answers.svg`. Read that figure's section in `../README.md` first, the review it
needs beyond Evelyn above all: a clinician must approve or replace the list of urgent signs before a student sees it.

- Shows: the still's ladder. The top rung, its words and "Urgent signs never wait. They skip every rung." are at
  full strength on every frame. At the start a question (a small circle with a question mark) sits on the bottom
  rung, the label, and the words for rungs 2, 3 and 4 are faint. The question climbs one rung at a time and each
  rung's words come forward when it gets there: the maker, an esthetician, a pharmacist or doctor. It does not climb
  to the top rung. It fades, and the line that skips every rung is drawn in the accent from the ground straight to
  emergency care, over a pale track that was there all along.
- Stages: The label (`t` 0), The maker (0.25), An esthetician (0.5), Pharmacist or doctor (0.75), Emergency care (1,
  the poster). Eight seconds.
- Words in the drawing, all from the still figure: the five headings and their ten lines, and "Urgent signs never
  wait. They skip every rung." One mark is new: the question mark inside the circle.
- Facts: the top rung from source 11 in `../README.md` (opened); the label rung from source 3; the pharmacist or
  doctor rung from Evelyn's hard lines; all as set out in `../README.md` section 8.
- What the motion adds, and how it is kept honest: a climb. A climb through every rung could be read as "every
  question visits every rung", or as "ask an esthetician before a doctor about a reaction". Neither is meant. The
  note says a question stops at the first rung that can answer it and that some belong on a higher rung from the
  start. Emergency care is never dimmed and never waits for its stage: a student who stops the slider at any point
  can read it. The urgent line is not climbed by the question; it starts from the ground.
- Differences from the still figure:
  1. The question is new, and is not on the poster. The poster is the still.
  2. The urgent line has a pale track under it, visible before the accent line is drawn.
  3. Rungs are 122 units apart (still: 106), lettering is 28 units in place of 22 and 23, lines 1.5, 2 and 2.5.
  4. The veils are new: paper at 0.72 over the words of rungs 2, 3 and 4 until the question reaches each.
- Left out, as in the still: a same-day clinic visit for something less than an emergency.
- Review this needs: as the still's section says. The urgent signs are a short, incomplete list by design, the
  note says so, and anything but the FDA sentence is `pending-source` until a clinician approves it.
- Evelyn must check: what the still's section lists (whether the ladder may send a student past her), the five
  stage sentences, and the note.
- Lesson 12-3 is the help card. There the figure should not ask anyone to wait: use the still, or add
  `"autoplay": false` to this file's data so it rests on the poster until the student moves it.
- How it was drawn: by a small throwaway script. The file is the source now.

### hair-length (lesson 13-1)

The motion version of `../hair-length.svg`. Read that figure's section in `../README.md` first. Nothing new was
looked up for this figure.

- Shows: the still's enlarged ruler, the skin at zero and the two dashed guides at zero and a quarter inch, none of
  which moves. At the start two hairs of the same short length grow out of the skin; the upper one is labeled
  "Shorter: the wax can't grip it" and stays as it is. The lower hair lengthens until its tip meets the quarter-inch
  guide, and "About a quarter inch" arrives. Then a grain of rice slides in from the right and lies between the two
  guides, and "A grain of rice" arrives. The last frame is the still.
- Stages: Too short (`t` 0), A quarter inch (0.5), Grain of rice (1, the poster). Five seconds.
- Words in the drawing, all from the still figure: Skin. Shorter: the wax can't grip it. About a quarter inch. A
  grain of rice. 0, 1/4, 1/2, 3/4, 1 inch. Evelyn's instruction for her own waxing services. Enlarged. Hair, rice
  and ruler are drawn to one scale.
- Source, hers only: `knowledge/client-questions/cq-before.md`, line 27. Only the length is drawn.
- What the motion adds, and how it is kept honest: a hair that lengthens. That is growth, and growth takes time, so
  the slider could be read as weeks. There is no time axis, no count of weeks anywhere in the drawing or its words
  (her "2 to 3 weeks" and "4 to 6 weeks" are left out on purpose, as in the still), and the note says the drawing
  does not show how long hair takes to grow. The shorter length is still made up, and the note says it is not a
  measurement.
- Differences from the still figure:
  1. At the start the lower hair is as short as the upper one. In the still it is always a quarter inch.
  2. The rows are farther apart, the skin strip ends above the rice, and the rice lies 22 units lower.
  3. The last line is on two lines. Lettering is 28 units in place of 22 and 23, and lines 1.5, 2 and 2.5.
  4. The scale is the still's: 592 units to the inch, zero at x 64.
- Not true size, as in the still: the `rice` measure is the true-size one.
- Evelyn must check: what the still's section lists (that a quarter inch holds for every area she waxes; that
  "Shorter: the wax can't grip it" is a fair shortening), the three stage sentences, and the note.
- How it was drawn: by a small throwaway script. The file is the source now.

## For the builder

Wired in since Dec 14 2026, in one place only: the course player's panel at the top of a lesson
(`HERO` and `heroPanel()` in `scripts/build-skin-school.mjs`). Fourteen lessons show a motion figure there; when the
lesson's body has the still of the same drawing, the still is kept for print only (no duplicate on screen), and the
moving figure becomes figure 1. In a protected build a paid lesson's motion figure travels inside its paid text and
`js/skin-school.js` puts it in place after sign-in. The page plays it once when it is first seen (see point 3 below:
the contract decision is still open). A `{ type: "motion" }` body block, the checker and the contract are still not
done; what follows is what that takes.

**The import and the call**

```js
import { motionFigureFile, MOTION_STYLES, MOTION_SCRIPTS } from "./skin-school-motion.mjs";

// in renderBlocks(), beside case "fig":
case "motion": {
  const n = ++ctx.figures;
  let html = null;
  try { html = motionFigureFile(b.name, ctx.root, { n, id: `fig-${n}`, capHtml: b.cap ? t(b.cap) : "", alt: b.alt }); }
  catch (e) { ctx.warnings.push(`motion figure "${b.name}": ${e.message}`); }
  if (!html) { ctx.warnings.push(`motion figure "${b.name}" is not drawn yet`); /* fall back as case "fig" does */ }
  ctx.motion = true;
  return html;
}

// where the lesson page is framed:
frame({ …, styles: ctx.motion ? MOTION_STYLES : [], scripts: ctx.motion ? MOTION_SCRIPTS : [] })
```

- `motionFigure(svgText, root, opts)` is the pure function: the same text in gives the same markup out, and it reads
  no file. `motionFigureFile(name, root, opts)` reads `docs/skin-school/figures/motion/<name>.svg` and calls it; it
  returns `null` when there is no such file and throws when the file has no usable stage data.
- `root` is the page's prefix to the site root (`../../../` for a lesson). The figure's markup holds no addresses, so
  it is the same on every page; `root` is accepted so the call matches the builder's other renderers, and
  `motionAssets(root)` uses it to give ready `<link>` and `<script>` tags for a page not made with `frame()`.
- `opts`: `n` (the caption opens "Fig. n"), `cap` (plain text) or `capHtml` (already set by the builder's `t()`),
  `alt` (replaces the file's own title and description for a screen reader), `id`. The figure's note is always the
  last sentence of the caption; a lesson cannot drop "Illustration".
- `checkMotionSvg(svgText, "<name>.svg")` returns `{ errors, warnings }` and could be called from the checker.

**What a page with a motion figure must load**, in this order: `css/styles.css`, `css/journal.css`,
`css/skin-school.css`, then `css/skin-school-motion.css`; and `js/skin-school-motion.js` with `defer` (before or after
`js/skin-school.js`; neither needs the other). The script finds every `.sk-motion` at load. A page that adds a figure
later calls `SkinSchoolMotion.mount(figureElement)`.

**Where the figure must stand**: as a direct child of `.jr-body`, as a still figure is. There it takes the reading
column on every screen, and the drawing's 28 unit margins hang into the page margin. They never pass it: the overhang
is 28/664 of the column, which is 11.6 px on a 320 px phone and at most 21.3 px on any screen whose page margin is
the phone's 22 px. Anywhere else the figure fills its container with no overhang.

**Changes the existing files need** (none of them was made):

1. `scripts/build-skin-school.mjs`: the `case "motion"` above, and `styles` and `scripts` on the lesson's `frame()`.
2. `scripts/check-skin-school.mjs`: accept a body block `{ type: "motion", name, cap, alt }`; count it toward the
   figures in a lesson (it warns above two); report a name with no file; optionally run `checkMotionSvg`.
3. `docs/skin-school/CONTRACT.md`: a `motion` row in section 6 and the motion figures listed in section 7. And one
   decision for the editor: section 2 says "no … autoplay" and "Everything still by default". A motion figure, as
   briefed, plays through once when first seen. Either the contract says so as the one exception (it is silent, it
   never loops, it does not run under reduced motion, and it announces nothing), or every figure carries
   `"autoplay": false` and waits for the student. The runtime supports both; the choice is one line in each file.
4. `js/skin-school.js` and `css/skin-school.css`: nothing. The figure was tested inside two built lesson pages
   (the fixture and 3-1) beside the course engine, with no error and no change to either file.

## Known limits

- Tested in Chromium only. The scrub (a paused animation held by a negative delay that follows a custom property)
  is a long-standing technique in Safari and Firefox too, but nobody has watched this figure in either. A phone
  running Safari is the first thing to try.
- On a laptop the lettering in the drawing (23.6 px) is larger than the body text (20 px), as it is in the still
  figures (24 px). The drawing is one size relative to its column; only a different drawing would change that.
- Before the script runs, a figure shows its poster; then it steps back to its first frame to wait. A figure that is
  on screen the moment a page opens shows that step once. Figures stand part-way down a lesson, so it is rare.
- The play-through that starts by itself carries on if the student scrolls away from it part-way; they come back to
  the poster and a Replay button.
- With Jost blocked the lettering falls back to a wider system face. `barrier-wall` still fits with the fallback on
  the test machine; a new figure should leave room.
- The drawings assume the page's paper background, as the still figures do.

# G1 "Clear": report (2026-12-22, after the repair round)

The file is `g1.css`. Pictures: `shots/g1-*.jpg`, 44 of them. 42 come from `node shoot.cjs g1`, 12 of those with the game's own
buttons laid in (`-hud`). The other two are sheets: `g1-arrival-p.jpg` (the arrival, frame by frame) and `g1-webkit-check.jpg`
(WebKit beside Chromium).

**Lowest words now: 4.98:1**, the small "Test: only between tabs" label in the drive's chat, by day, sideways. The rule is 4.5.

**Still open:**

- **A real iPhone.** Nobody has looked at this on one.
- **By day the glass still darkens what is behind it.** The brief asks for "slightly brightens". White words over a noon sky do not
  allow it. Only the night and indoor glass got lighter.
- **Six changes the game's own code needs** (see "Putting it in the game"). Without them the tails, the blur limit and the solid
  tint for iPhone do not work as drawn here.

## What changed in this round

| Finding | Now |
|---|---|
| Tails hung off the corner | They hang from the straight edge. Checked at an iPhone's 3x with one-word lines, heads at the screen's edge and bubbles under the head |
| Bubbles on top of each other | None. The study now drops one that would overlap, as the game does |
| Fading blur at the right and bottom edges | Gone: `shoot.cjs` uses a true 2x screen, and stops if the screen is not 2x |
| Eight blurs in the drive | One slab, one blur |
| Drive chat on the STEER pad | Ends at 302 px, its rim at 305; the pad starts at 312. More lines cannot push it lower |
| "Chat" (on) too faint by day | 8.2:1 on the review's own frame (it was 4.1) |
| 14 px lines | 15 px |
| Panel over the speaker's face, sideways | At the foot of the screen; the faces are clear |
| Tails cut by the next bubble | 14 px between stacked bubbles |
| "Type your own" faded away | Its right and bottom edges read 2.7 to 5.7:1 (they were 1.5 to 1.8) |
| Smoky glass | Night and indoors only, see below |
| Names over a noon cloud | 4.8:1 or better |
| Typed words cut short | Lines that fit |
| Shade cut off square; 320 px phone | Both fixed |
| Game's buttons missing; white tick | 12 new pictures; painted out of `bg-lot-bright-p.jpg` |

**Where I did not follow the review's numbers:**

- **Bubbles at night.** Its 0.7 brightness alone still left a flat grey box over a black ceiling, because a contrast of 0.62 lifts
  black. Bubbles use contrast 0.8, brightness 0.64, and a wider light at the edge. Over a ceiling of 3 (of 255), the middle of Aisha's
  bubble was 36, about 42 with the review's numbers, and is 28 now. Panels use the review's numbers.
- **"Type your own".** The slab's own rim stays faint at the bottom right, as the brief says; the buttons got a brighter line of
  their own. Their middle is clearer than suggested, so the words read better.
- **The drive's lines.** Whole lines only: the last three upright, the last two sideways, a long one cut with "...". The game keeps
  six; sideways, six would run over the STEER pad. Upright there is room for more, and three keeps the road clear.
- **Small words** have a slightly denser shade behind them. This is what lifts names over a cloud.
- **Not asked for:** no last line of a single word, where the browser can do it.

**What the sideways bubble pictures leave out.** When a far person stands right behind the speaker, there is no room above, so the game
drops that bubble onto the speaker's face. It does so today, and 14 px of room makes it land 8 px lower. I picked other people for
those pictures. The game needs a rule for it (item 3 below).

## The material in three lines

1. **Body**: the game itself, softened by 6 px, its brights held back and its darks lifted so white words read, its colours kept.
2. **Ring and rim**: just outside the body, 1.5 to 3 px of the game untouched and lit (the thick edge of a lens), then one thin line
   of light, bright at the top left and faint at the bottom right.
3. **One solid thing**: the white answer (and Send). Everything else is clear glass on the glass. Cyan (look B's `--tint`) appears
   only in the text cursor and the focus ring.

| The brief's recipe | Now | Why |
|---|---|---|
| blur 24 px | 6 px (bubbles 5, far 4) | 24 turned the game to fog |
| brightness 0.72 to 0.8 | contrast 0.62, brightness 0.57 by day; lighter at night and indoors | with the recipe, white words over a pale shirt read 3.2 to 3.9:1 |
| saturate 1.8, first | 2.6 by day, 1.8 to 2.3 when dim, last | saturating first turned the wooden table red |
| panel radius 28 | 38 upright, 31 sideways; typing box and drive chat 30 | the corner follows the two-line answer inside it |

## Contrast (4.5:1 or better is the rule)

Measured the review's strict way: the letters' own colour against the brightest tenth of the pixels 2 to 3 px outside them, and the
words' colour against the glass right behind them; the lower of the two counts. Chromium, true 2x. 470 readings.

- **On the same 26 pages: 5.1 now.** Before, 2.0 on the overlapped names, and 4.8 without them.
- **Night words gave some up on purpose**, because the glass is lighter there. Aisha's line went from 7.1 to 5.2.
- **Icons**: 5.0 or better in the scenes (they need 3).

| Talk panel | Way up | Name | Line | "Answer" | Answer's words | "Or" | Type your own | Its edges |
|---|---|---|---|---|---|---|---|---|
| Diamond Boulevard, night | upright | 9.1 | 8.1 | 6.0 | 16.6 | 10.2 | 10.6 | 3.8 |
| Diamond Boulevard, night | sideways | 5.8 | 6.7 | 6.1 | 16.8 | 9.4 | 8.1 | 3.2 |
| Diamond Boulevard, noon | upright | 9.5 | 8.5 | 6.1 | 16.6 | 10.3 | 10.7 | 4.1 |
| Diamond Boulevard, noon | sideways | 7.6 | 7.0 | 6.1 | 16.8 | 9.3 | 9.2 | 4.2 |
| Vega & Vinnie's, night | upright | 6.5 | 5.2 | 6.1 | 16.8 | 7.8 | 6.9 | 2.8 |
| Vega & Vinnie's, night | sideways | 5.9 | 6.3 | 6.1 | 17.2 | 8.9 | 6.6 | 2.7 |
| Vega & Vinnie's, noon | upright | 7.4 | 8.1 | 6.1 | 16.6 | 7.6 | 7.1 | 3.3 |
| Vega & Vinnie's, noon | sideways | 10.6 | 7.5 | 6.0 | 16.6 | 7.7 | 7.7 | 4.4 |

| The lowest of each | Way up | Typing: small words | Typed words | Bubbles: names | Bubbles: lines |
|---|---|---|---|---|---|
| Diamond Boulevard, night | upright | 7.6 | 8.3 | 8.1 | 11.9 |
| Diamond Boulevard, night | sideways | 9.7 | 8.8 | 5.7 | 9.0 |
| Diamond Boulevard, noon | upright | 8.8 | 8.6 | 5.9 | 6.7 |
| Diamond Boulevard, noon | sideways | 6.8 | 9.0 | 6.6 | 6.8 |
| Vega & Vinnie's, night | upright | 6.5 | 6.2 | 10.1 | 12.8 |
| Vega & Vinnie's, night | sideways | 10.3 | 13.8 | 6.8 | 5.1 |
| Vega & Vinnie's, noon | upright | 7.5 | 7.6 | 11.7 | 12.7 |
| Vega & Vinnie's, noon | sideways | 7.6 | 11.6 | 9.0 | 6.1 |

| The drive's chat | Upright | Sideways |
|---|---|---|
| Night | 5.4 ("Voice off") | 12.8 |
| Day | 6.8 ("Voice off") | 5.0 (the label) |

- **Five more daytime frames of the game** (hood, seat and chase views, upright): 5.1 or better.
- **The noon cloud's colour behind everything**: 4.8 or better.
- **A pure white screen** (no scene is this bright): 11 of the readings fall under 4.5, the lowest 4.2.
- **The solid tint**: 5.9 or better.

## Targets and type

Checked by script on nine phone shapes, 320 to 932 px, with and without a notch: no target under 44 px, no word under 12 px, no
spoken line under 15 px, nothing off the screen or in the safe areas, no tail past a corner.

## WebKit, and why its blur looked weaker

I ran WebKitGTK 2.52.6 again, privately; nothing was installed on the machine. It reads the lines marked IPHONE, day and dim, with the
right numbers, and draws every kind of chat box and the solid tint correctly.

**The weaker blur is that build's own doing.** On a plain test page, `blur(6px)` spreads 5.4 px on a 1x screen but 2.7 px on a 2x one. An
ordinary `filter: blur(6px)` does the same, so it is not our file. For the check sheet I doubled the numbers in a private copy, and the
sheet says so. **I cannot tell from here whether an iPhone does this too.** Look at one before changing any number.

The IPHONE lines and the variables carry the same numbers: drawn both ways in Chromium, 14 pages match to within 1 level of 255.

## What it relies on, and the iPhone Safari that has it

Versions from [MDN's compatibility data](https://github.com/mdn/browser-compat-data), read on 2026-12-22.

| Feature | iPhone Safari | Without it |
|---|---|---|
| `-webkit-backdrop-filter`: blur, contrast, brightness, saturate | 9 | the solid tint |
| `backdrop-filter` without the prefix | 18 | not needed; Safari uses the prefixed line |
| `-webkit-mask` + `-webkit-mask-composite: xor` (the rim, the tail) | 9 or older | |
| `mask-composite: exclude` | 15.4 | the `-webkit-` line above it does the work |
| CSS variables | 9.3 | |
| `inset`, `translate`, `scale`, `gap` in a flex row | 14.5 | this is the real floor: iPhone Safari 14.5 |
| `:focus-visible`, `caret-color` | 15.4, 11.3 | no focus ring; the normal cursor colour |
| `text-wrap: pretty` | 26 | lines break as they do today |
| `prefers-reduced-motion`, `prefers-contrast` | 10.3, 14.5 | |
| `prefers-reduced-transparency` | **none** ([WebKit 175497](https://bugs.webkit.org/show_bug.cgi?id=175497)) | see "The fallback" |

Three Safari faults shaped the file (read as search summaries only; bugs.webkit.org is not reachable from here):

- A `var()` inside a backdrop filter draws no blur in several Safari 18 versions
  ([289149](https://bugs.webkit.org/show_bug.cgi?id=289149), [289800](https://bugs.webkit.org/show_bug.cgi?id=289800),
  [297620](https://bugs.webkit.org/show_bug.cgi?id=297620)). So six lines marked IPHONE repeat the numbers. **Change both.**
- A mask on the element that blurs drops the blur in Safari 17 ([279115](https://bugs.webkit.org/show_bug.cgi?id=279115)). Nothing that
  blurs is masked.
- Glass inside a box that is fading loses the game behind it (seen in both engines). Glass fading by its **own** opacity is fine.

Two more were found by running WebKit: a `var()` inside the mask shorthand loses the rim, and a blur on a `::before` picks up the slab's
own words.

## The fallback

A solid dark tint at 88% in the same shape, with the rim, the white answer and the light inside the edge kept. It shows with
`html.no-glass`, with no backdrop filter, with "Reduce Transparency" where a browser reports it, and with "Increase Contrast". All four
were tested again, day and night, in Chromium; `html.no-glass` in WebKit too. With reduced motion nothing moves.

## Putting it in the game

The class-to-element table is at the top of `g1.css`. The first six are needed; the rest is how to lift it.

1. **Tails** (`speech.ts` 182): 34 in place of the two 14s. Add an `<i aria-hidden="true">` after the `<span>`, and drop `.say::after`.
2. **Stacking** (`speech.ts` 171, 173, 174): 14 px apart in place of 6, with 12 px up and down in the hit test in place of 4.
3. **Bubbles** (`speech.ts`): three at most on every setting (six today), and only the speaker's while the talk panel is up; that keeps
   Vega & Vinnie's at three blurs. Do not show a far one that would have to drop onto the speaker's face. Keep them inside a
   notched phone's side safe areas (line 164 allows for 8 px only). Not built or tested in the game.
4. **Day or dim**: put `data-light="dim"` on the page's root at night and indoors, on foot. Without it the glass stays on its day numbers.
5. **A setting that puts `no-glass` on `<html>`.** An iPhone never tells a page about "Reduce Transparency". The same class can serve the
   Low graphics setting.
6. **Vega & Vinnie's, sideways**: the talk panel 12 px from the foot, and the chat button hidden while it is up
   (`#hud:has(#talkPanel.on) #chatBtn { display: none; }`). "Type your own" opens the same box.
7. `.far` is new: set it from `e.dist` before the bubble is measured.
8. Arrival: use `.say.on` for the bubbles, so each arrives when it is shown.
9. Delete the old `border`, `background` and `backdrop-filter` on these elements: their id selectors outrank classes.
10. A slab looks 1.5 to 3 px larger than its box on each side (the ring).
11. The drive's dock also has a warning strip and the "Nearby" list. The study does not draw them; they still need this look.

Cost: one blur for the talk panel, the typing box or the drive's chat, and one per bubble. Not timed: there is no live 3D here.

## About the study itself

- **New scene, `drive-day`**: the drive by day in the Retro look, which a new player gets and which has the whitest clouds. Taken from the
  same build as the other frames, the way `tools/drive.cjs` does it, with `time: 'day'`, `style: 'retro'` and the hood camera. The frame
  was held, so the pictures with and without the buttons show the same moment.
- **The buttons in the `-hud` pictures** are cut from the game's own frames, not redrawn. Vega & Vinnie's chat button is left out on
  purpose (item 6).
- **Not updated**: `assets/README.md` and `inventory.md` do not list the new frames and still give 93 px for the sideways drive (the game
  says 73). `shots/base-*.jpg` are from before these changes.

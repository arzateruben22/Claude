# G1 "Clear": review (2026-12-22)

**The glass is good, and better than today's boxes. The pictures are not ready for the owner yet.** Seven things must be fixed
first. Three of them (2, 3 and 7) are in the study's own page or pictures, not in the glass.

- **Is it Liquid Glass?** Yes. A lit edge with the game sharp inside it, a soft picture behind, big round corners, one white
  capsule. One line of the brief is not met: the glass darkens what is behind it by day instead of brightening it (see 11).
- **Is it better for a player?** Upright, clearly: you see the speaker's arms and the table through the panel, and the white
  answer is the obvious thing to tap. Speech bubbles at night change least: over a black ceiling they still look like dark grey
  boxes, now with a soft light edge.
- **The one change that would help most:** sideways at Vega & Vinnie's, put the talk panel at the foot of the screen (see 8). Now
  it covers the face of the person you are talking to.

I tried every fix marked "tested" together, in private copies of the three files:
`/tmp/claude-0/s/578810119474/scratchpad/glass/review-g1/patched/` (`g1.css`, `base.css`, `shell.html`; pictures beside it in
`true-final/`). That folder is temporary. The study's own files were not touched.

## Must fix

1. **Tails hang off the rounded corner.** `g1-vv-bright-bubbles-p.jpg` (Megan). Half the tail floats in the air and the rim stops
   short of it. It will happen to anyone near the edge of the screen, and to every one-word line ("Hi!"): the new tail is 26 px
   wide and the corners 18 to 21 px round, but the tail may sit 14 px from the end.
   *Fix (tested):* `shell.html` line 157 and `speech.ts` line 182: `Math.max(34, Math.min(w - 34, ...))` in place of the two 14s;
   `.cg-bubble { min-width: 72px; }`.
2. **Two bubbles on top of each other.** `g1-lot-night-bubbles-l.jpg`, `g1-lot-bright-bubbles-l.jpg`. Dani's rim cuts Priya's name in
   half (3.4:1 at noon, 3.8:1 at night) and her line reads only "go back". The game never shows this: `speech.ts` takes such a
   bubble down, and the study left that check out. Marco's bubble also covers Dani's eyes.
   *Fix (tested):* in `shell.html`, before `el.style.transform` is set:
   `if (placed.some(function (p) { return x < p.x + p.w && p.x < x + w && y < p.y + p.h && p.y < y + hh; })) { el.remove(); return; }`.
   In `HEADS['lot-l']` keep Dani and use your own line in place of Marco and Priya, as upright does; his face is then fully clear.
3. **All 26 glass pictures show a fault the glass does not have** (the two solid-tint ones are clean). Along the right and bottom of each slab the blur fades out and sharp bits
   of the game show inside it. Plainest in `g1-lot-bright-typing-l.jpg`, `g1-vv-bright-talk-p.jpg`, `g1-lot-bright-bubbles-l.jpg`. It
   comes from Playwright's emulated 2x. The builder's report says so but left it in.
   *Fix (tested):* in `shoot.cjs`, one launch per shape with
   `args: ['--force-device-scale-factor=2', '--window-size=390,844', '--hide-scrollbars']` (844,390 sideways) and
   `newContext({ viewport: null })`. Shoot everything again.
4. **Eight live blurs at once in the drive.** `g1-drive-drivechat-p.jpg`, `-l.jpg`. The limit is three, and today's drive chat has none.
   It also looks like a pile of pills, not one drop of glass.
   *Fix (tested):* one slab for the whole dock, code below. One blur, and 34 px shorter upright.
5. **Sideways, the drive chat lies on the STEER pad.** `g1-drive-drivechat-l.jpg` does not show it, because the game's controls are
   left out. The dock is about 30 px taller than today's for the same words and ends at 316 px; the pad starts at about 311. The
   study also draws the dock 20 px too low (103 px; `today-drive-l.jpg` has it at 83).
   *Fix (tested):* the one slab ends at 303 px. In `base.css` line 166, `--pc-top: 73px`.
6. **"Chat", when on, is too faint by day.** 4.1:1 on the game's own daytime hood view (4.6 right at the letters), because "on" makes the
   glass lighter. The study has no daytime driving picture, so nobody saw it.
   *Fix (tested, 7.9:1):* make it darker: `.cg-quick .cg-btn.on { background: rgba(8, 10, 18, 0.2); }`, bright rim kept. Add a daytime
   frame, for example `control/gfx/cars-2026-12-16/audit/garage/rossini-gt-hood-ultra-day.jpg`.
7. **Spoken lines under 15 px.** Far bubbles and the drive's lines are 14 px; the brief says 15 or larger.
   *Fix (tested):* `base.css` lines 140 and 156, `font-size: 15px`.

## Should fix

8. **Sideways at Vega & Vinnie's the panel covers the speaker's face.** `g1-vv-night-talk-l.jpg`, `g1-vv-bright-talk-l.jpg`. Today's does too,
   but clear glass turns the face into a smear behind the words. *Fix (tested):* `base.css` line 108,
   `bottom: calc(12px + var(--cg-sa-b))`, as at Diamond Boulevard. In the game, hide the chat button while the panel is up
   (`#hud:has(#talkPanel.on) #chatBtn { display: none; }`); "Type your own" opens the same box. If the panel stays where it is, use
   80 px: its new edge stops 1 px from that button (4 px today).
9. **Tails cut off by the next bubble.** Marco in `g1-lot-night-bubbles-p.jpg` and `g1-lot-bright-bubbles-p.jpg`, Angela in
   `g1-vv-bright-bubbles-p.jpg`; and sideways Dani's tail lands on Marco's bubble. *Fix (tested):* stack them 14 px apart, not 6
   (`shell.html` line 154, `speech.ts` lines 173 and 174), with 12 px instead of 4 up and down in the hit test just above.
10. **"Type your own" fades into the panel.** Its right and bottom edges are 1.4 to 1.7:1 against the glass round them, plainest in
    `g1-lot-night-talk-l.jpg`. *Fix (tested, 2.2 to 3.0:1):* `--lg-rim-soft: 1`;
    `--lg-fill: linear-gradient(180deg, rgba(255,255,255,.16), rgba(255,255,255,.08))`; the last stop of `--lg-rim` .15 to .42.
11. **The glass is smoky, not clear.** At noon the bubbles over the Diamond Boulevard wall and sky are 22 to 38 points (of 100)
    darker than what is behind them. White words need that by day. At night they have room to spare. *Fix (tested):* `brightness(0.7) saturate(2.3)` at night and
    indoors, in the variables and in the three IPHONE lines. Leave 0.57 by day: at 0.7 names over a noon cloud fall to about 3.5:1.
12. **Names over a cloud.** With the noon cloud's own colour behind a bubble the small names read 4.1:1. *Fix (tested, 4.5):*
    `--lg-ink-2: #ffffff`.
13. **Typed words cut short**, with a gap before the cursor: "Same, door dings are t...". The four upright `-typing-p` pictures.
    *Fix (tested):* lines that fit 193 px: "Door dings are the worst", "Offside is offside", "Thanks! Who is playing?".
14. **The iPhone's blur may not match the pictures.** The three lines an iPhone reads were not used in any of the 28 pictures, and
    the WebKit half of `g1-webkit-check.jpg` shows about 3 px of blur where 6 was asked for. The report does not mention it.
    *Fix:* look at it on a real iPhone before tuning anything.
15. **"Reduce Transparency" never reaches the page on an iPhone** (MDN's data of 2026-12-17: no version has it). The builder says so too.
    *Fix:* the game needs its own switch that puts `no-glass` on `<html>`.
16. **Vega & Vinnie's can reach seven blurs** (six bubbles and the panel), as it does today. *Fix:* use the Low limit of three bubbles
    everywhere, or give glass to the nearest two and the solid tint to the rest.
17. **The shade behind a bubble's words is cut off square** (faint). *Fix (tested):* on `.cg-bubble .cg-name` and `.cg-line`, 12 px of side
    padding and -12 px of side margin.
18. **On a 320 px wide phone a long bubble runs 2 px off the right.** *Fix (tested):*
    `max-width: min(calc(28ch + 30px), calc(100vw - 19px))`.
19. **No picture has the game's own buttons in it**, so the owner cannot see white glass next to the teal pills and the red "Leave",
    though today's pictures do show them. *Fix:* add one of each venue.
20. **A small white tick on the panel's top right corner**, `g1-lot-bright-talk-p.jpg`. It is a gap in the game's own hand model showing
    through the edge, not the glass. *Fix:* paint it out of `bg-lot-bright-p.jpg`.

## Contrast, measured again

**How:** I drew every page twice, once as delivered and once with the words hidden, to find the letters exactly. Then, in the delivered
2x picture, the letters' own colour against the pixels 2 to 3 px outside them, taking the brightest tenth. 211 readings. This is
stricter than the builder's (which took the 70th percentile), so my numbers are lower; the order is much the same.

| What | Lowest | Where |
|---|---|---|
| Speaker's name | 6.2 | Vega & Vinnie's, noon, upright |
| The line | 6.9 | Diamond Boulevard, noon, sideways |
| Main answer's words | 16.0 | the solid tint, night (16.3 on glass) |
| "Answer" / "Or" | 6.1 / 5.9 | Vega & Vinnie's, noon |
| Type your own | 6.2 | Vega & Vinnie's, noon, sideways |
| Near bubble: name / line | 4.8 / 6.8 | Diamond Boulevard, noon |
| Far bubble: name / line | 4.7 / 6.4 | Diamond Boulevard, noon |
| **Priya's name (overlapped)** | **3.4** | Diamond Boulevard, noon, sideways |
| Typing box: small words | 5.7 | Diamond Boulevard, noon, sideways |
| Drive, night | 5.5 | "You", upright |
| **Drive, day (my test on a real frame)** | **4.1** | "Chat", on |
| Close x (an icon, needs 3) | 4.9 | Diamond Boulevard, noon, sideways |

With every tested fix in, the lowest word in any real scene is 4.5 ("Hide", drive by day); everything outside the drive is 5.2 or
better.

## Sizes

Nine phone shapes, 320 to 932 px, with and without a notch. No target under 44 px, no word under 12 px, nothing in the top 59 or
bottom 34 px upright, or in the side insets of a notched phone sideways. The two misses are 7 and 18 above.

## iPhone Safari

| Check | Result |
|---|---|
| `url()` in a backdrop filter | none (the only `url()`s are the tail's masks) |
| `-webkit-backdrop-filter` | present, plain numbers, same as the variables |
| Masks | every one has its `-webkit-` form; nothing that blurs is masked |
| Newer than iOS 16.4 | nothing the look depends on (checked against MDN's data) |
| No blur / Increase Contrast / Reduce Motion / `no-glass` | all four work in Chromium |
| Looping animation | none: 220 ms once, and one 900 ms sheen |
| More than three blurs | yes: eight in the drive (4); up to seven at Vega & Vinnie's (16) |

## Not checked

A real iPhone. Speed on a phone. WebKit: I read the builder's picture but did not run it again, because the disk is 97% full and other
jobs share it. The builder's two check sheets are five minutes older than the last edit of `g1.css`; the Chromium half still matches it.

## The drive's chat as one slab (tested)

In `shell.html`, move the class `cg-glass` from the label, the lines and the field row to the dock (`<section class="cg-chat cg-glass">`).
In `g1.css`:

- take `.cg-quick .cg-btn` out of every glass, ring and rim rule, and put `.cg-chat` in place of `.cg-chat-test, .cg-msg, .cg-chat-box`;
- in the clear-control rules, write `.cg-btn.ghost` for `.cg-chips .cg-btn.ghost`, so the row's buttons get them too;
- replace the section "the drive's chat" with:

```css
.cg-chat { --lg-r: 30px; padding: 8px; gap: 6px; }
.cg-chat-test { color: var(--lg-ink); text-shadow: var(--lg-read); padding: 3px 6px 0; }
.cg-msgs { gap: 2px; }
.cg-msg { padding: 0 6px; }
.cg-chat-box { padding: 0; }
.cg-quick .cg-btn { padding: 0 10px; border-radius: var(--lg-r-key); }
.cg-quick .cg-btn i { color: var(--lg-ink-2); }
.cg-quick .cg-btn.on { background: rgba(8, 10, 18, 0.2); }
.cg-quick .cg-btn.on::after { background-image: var(--lg-rim-on); }
.cg-quick .cg-btn:active { background: var(--lg-fill-on); }
```

If the night values of 11 go in as rules of their own, mark the "no glass" rules `!important`, or they lose to them on an iPhone.

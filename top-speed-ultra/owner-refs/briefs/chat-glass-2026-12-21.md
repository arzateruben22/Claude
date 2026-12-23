# Chat boxes in Liquid Glass (2026-12-21)

## The owner's words (2026-12-21 ~3:52 PM PT)

> Make the chat boxes more aesthetic too, maybe try Liquid Glass design ?

Said right after the talk menu was tidied (one answer plus "Type your own"). An hour earlier the owner picked menu
look B, "Neon" (`owner-refs/briefs/menu-look-2026-12-21.md`).

## The owner's pick: G1, "Clear" (2026-12-21 ~4:08 PM PT)

"Let's do G1 for the chat boxes", from the description in chat. G2 is dropped; the study draws G1 only. The rest of
this brief stands.

## What "chat boxes" covers

1. **The talk panel** on foot, both venues (`#talkPanel` in `src/onfoot/index.html` and `sportsbar.html`,
   `lot57/hud.ts`): the speaker's name, the line, the main answer, "Type your own", close.
2. **The typing state**: the field the player types in, send, cancel, with the phone's keyboard up.
3. **Speech bubbles** over people's heads.
4. **The drive's chat panel** (`src/ui/ProximityChat.tsx`) and its quick replies.

Anything else that shows a line of conversation is found by the study's inventory and added to this list.

## What Liquid Glass means here

Apple's 2025 look. A chat box is a floating slab of clear glass, not a dark box: it blurs and slightly brightens what
is behind it, a thin bright rim runs round it like light catching the edge of a lens, a soft glow sits inside the top
edge, a faint shadow sits under it, the corners are large and round (buttons are capsules), and the words on it stay
crisp. It should look like a drop of glass resting on the game.

It must work in iPhone Safari, which is what the game ships in:

- `-webkit-backdrop-filter` and `backdrop-filter` with `blur()`, `saturate()` and `brightness()` only. No `url()`
  filter in a backdrop filter (iPhone does not draw it), so no true refraction: the rim and the glow do that work.
- The rim is a gradient border made with a pseudo-element and a mask, with the `-webkit-mask-composite: xor` form
  beside the standard one.
- With no backdrop filter, or when the phone asks for less transparency (`prefers-reduced-transparency`), a solid
  dark tint at about 88% so the words still read. With reduced motion, no sheen and no spring.
- Words: 4.5:1 or better against the worst frame behind them (a bright day frame), measured from the pictures.
  Nothing under 12 px; the line 15 px or larger; every target 44 px or larger; inside the safe areas, upright and
  sideways.
- Type: Chakra Petch for the speaker's name, Inter for the rest (the two faces of look B; the files are in
  `control/ui/menu-look-2026-12-21/fonts/`).

## Two takes, shown as pictures

| | G1 "Clear" | G2 "Neon glass" |
|---|---|---|
| The idea | The closest to Apple's: light, see-through, calm | Liquid Glass wearing look B: darker glass, neon light in the rim |
| Body | Blur about 24 px, saturate about 1.8, the backdrop dimmed just enough for white words; a faint white tint | Blur about 20 px, saturate about 1.6; a dark blue tint at about 45% |
| Rim | White: bright at the top left, faint at the bottom right | The cyan, violet, magenta gradient of look B at low strength, with the white top highlight kept |
| Main answer | A bright white capsule, dark words | The look B gradient capsule, dark words |
| "Type your own" | A clear glass capsule with a hairline rim (no dashes) | The same, with a neon hairline |
| Speaker's name | White, small capitals | Cyan (`--tint` of look B), small capitals |

The same markup and layout for both; only the material differs.

## The study (`control/ui/chat-glass-2026-12-21/`)

No game code changes. Real frames of the two venues with the HUD hidden are the backdrops (night and a bright
daytime frame at each venue, upright 390 x 844 and sideways 844 x 390). The chat boxes are drawn over them from the
game's own markup, in both takes. Pictures in `shots/`; contrast numbers and the iPhone support list in `report.md`.

## The study is finished (2026-12-21 ~7:00 PM PT)

`control/ui/chat-glass-2026-12-21/`: `g1.css` is what the game lifts (variables at the top, a table from the study's classes to the
game's elements, four rules that keep Safari right); `report-g1.md` has the numbers, the Safari list and every change the game
needs. Pictures to look at first, with the game's own buttons round the glass: `shots/g1-vv-night-talk-p-hud.jpg`,
`g1-lot-bright-talk-p-hud.jpg`, `g1-drive-day-drivechat-l-hud.jpg`. Checked in Chromium and in WebKit, not on an iPhone.

- Lowest contrast 4.98:1; every line 15 px or larger; at most three blurs on screen.
- What the game must add: `data-light="dim"` at night and indoors; a setting that puts `no-glass` on the page (iPhone never tells a web
  page about Reduce Transparency), and the Low graphics setting may use it if the blur costs frame time; in `speech.ts` at most
  three blurred bubbles, and a far speaker's bubble that never lands on the near speaker's face; the drive's chat keeps the last
  three lines upright and two sideways.

## After the owner picks

- Apply the pick to the game: both walking pages, the speech bubbles and the drive's chat panel. This waits for the
  Fan Club work to merge (it edits the same HUD files); the Fan Club button takes the same glass.
- A blur over the live 3D picture costs phone graphics time: measure the frame time with the talk panel open at Low on
  the phone budget pages. If it costs too much, the Low setting gets a smaller blur or the solid tint.
- Checks: the talk checks in `tests/onfoot-talkwalk.mjs` still pass; a new check for sizes, targets, contrast and the
  fallbacks.

# Inventory: every place the game shows a line of conversation (2026-12-21)

For the Liquid Glass study (`owner-refs/briefs/chat-glass-2026-12-21.md`). Paths are under `src/` unless written in
full. Line numbers are as of this checkout (2026-12-21, no game code changed). "Size at 390 x 844" is measured from the
frames in `assets/today-*.jpg` (CSS px) or computed from the rules where no frame shows it; each says which.

Nothing conversational is drawn into the 3D picture. Every line of conversation is DOM/CSS over the WebGL canvas. The
only words drawn in 3D are signs, screens and the car's own cluster. The speech bubbles are DOM elements moved with a
transform to the head's projected screen point (`onfoot/venues/sportsbar/speech.ts`), not sprites.

## 1. The talk panel (both venues)

The panel opens when someone speaks to you and a reply is waiting (`Hud.replies()`, `onfoot/lot57/hud.ts` 133-143).
It holds who speaks, their line, the default answer, "Type your own" and a close.

**Markup** (the same on both pages: `onfoot/index.html` 185-189, `onfoot/sportsbar.html` 515-519):

```html
<div id="talkPanel" role="group" aria-label="Conversation: answer, type your own, or close">
  <div id="caption" class="panel" role="status" aria-live="polite"><b>Dani</b>I park at the back so nobody dings it.</div>
  <div id="chips" role="group" aria-label="Your reply">
    <button id="reply0" data-r="0"><small>Answer</small>Smart. I'm right by the gate.</button>
    <button id="reply1" data-r="1" hidden></button>
    <button id="replyType" data-type aria-label="Type your own reply"><small>Or</small>Type your own</button>
  </div>
  <button id="talkClose" type="button" aria-label="Not now (close; Escape)"><svg>…x…</svg></button>
</div>
```

`<b>` (the name) and the text node are written by `Hud.caption()` (`lot57/hud.ts` 119-124). The small labels say
"Answer" and "Or" on a touch screen and "Answer · 1" and "Or · 2" with a mouse (`coarseHint()`, line 194, used in `replies()` 138-142). `#reply1`
(the engines' second line, their "not now") stays hidden: closing is "not now".

**CSS today**

| | Diamond Boulevard (`index.html`) | Vega & Vinnie's (`sportsbar.html`) |
|---|---|---|
| Panel (`#talkPanel.on`) | 134: grid `"line x" / "chips chips"`, columns `1fr 44px`, gaps 8, padding 10 10 10 14, radius 16, `--panel` rgba(12,35,40,.82), 1 px `--line`, blur(8px), shadow 0 8 24 | 369: the same grid; radius 18, rgba(18,16,24,.9), 1 px rgba(255,255,255,.22), blur(10px), shadow 0 8 26 |
| Where | 134 `bottom: 132px + safe-b`; upright (146) `bottom: 200px`; sideways (148) `bottom: 12px`, `width: min(480px, 100% - 360px)`, padding 8 8 8 12, row gap 6 | 369 `bottom: 176px`; upright (379) `196px`; sideways (381) `bottom: 76px`, `width: min(460px, 100% - 380px)` |
| Width | `min(560px, 100% - 24px - safe-l - safe-r)` | the same |
| Name (`#caption b`) | 73: `--cond` (Avenir Next Condensed …) 13 px, uppercase, 0.08em, `#ffd9a6` | 113: 12 px × `--ts`, uppercase, 0.08em, `--lime` |
| Line (`#caption`) | 135: 16 px / 1.35 (sideways 149: 15 px), left | 370: 16 px × `--ts` / 1.35 (sideways 382: 14.5 px) |
| Answer (`#reply0`) | 137-138: `flex 1 1 0`, min-height 50 (sideways 46), padding 6 12, 15 px bold, radius 16, 2 px cream border, `--red` fill | 372-373: the same box, `--lime` fill, `--violet` words |
| Type your own (`#replyType`) | 125 + 137: the same box, teal rgba(18,51,58,.94), **dashed** 2 px border | 372 + 374: `--panel` fill, dashed border |
| Small label (`button small`) | 78: 11 px, 600, 0.06em, opacity .7 | 117: 11 px × `--ts`, 700, opacity .75 |
| Close (`#talkClose`) | 141: 44 x 44 circle, 1 px `--line`, rgba(243,230,196,.08) | 376: 44 x 44 circle, rgba(241,239,231,.08) |
| Hidden while typing | 145 `#hud.typing #talkPanel.on { display: none }` | 378 `#hud.chatting #talkPanel.on` |

**Size at 390 x 844** (measured from `assets/today-lot-night-p.jpg` and `today-vv-night-p.jpg`): Diamond Boulevard 366 x
140, top 504, bottom 644 (200 px over the foot); Vega & Vinnie's 366 x 141, top 506, bottom 647. Each answer button about
166 x 68 (two lines of words), close 44 x 44. Sideways (844 x 390): Diamond Boulevard 480 x 115 at the foot (12 px up);
Vega & Vinnie's 460 x 150, 76 px up. Note the small labels at 11 px are under the brief's 12 px floor.

## 2. The typing state (the chat box)

"Type your own" (or `chatBtn` at Vega & Vinnie's) opens the chat box; the talk panel and the stick and action buttons
step aside (`#hud.typing …` `index.html` 126, 145). Logic: `onfoot/venues/sportsbar/chat.ts` `ChatBox` (both venues;
Diamond Boulevard imports it, `lot57/doings.ts` 9, 349-360).

```html
<div id="chatBox" role="dialog" aria-label="Say something">
  <div class="cbw">
    <div class="cbm"><span><b>Say something</b> <span id="chatTo">to Dani</span></span><span id="chatCount" aria-hidden="true">0/80</span></div>
    <div class="cbr"><button class="x" data-close aria-label="Cancel">…x…</button>
      <input id="chatInput" type="text" maxlength="80" enterkeyhint="send" placeholder="Type a line (80 max)">
      <button id="chatSend">Send</button></div>
  </div></div>
```

`index.html` 194-198 and `sportsbar.html` 686-691. CSS `index.html` 153-165, `sportsbar.html` 385-397:
`#chatBox` is fixed, `bottom: var(--kb)`, padding 6 (10+safe-r) (10+safe-b) (10+safe-l); `.cbw` max 560 px wide, centred,
padding 8 8 8 10, radius 22, rgba(18,51,58,.95) (V&V rgba(18,16,24,.93)), blur(10px); `.cbm` 12 px, the name colour
`#ffd9a6` (V&V `--lime`); `.cbr` flex gap 8; `#chatInput` min-height 44, radius 14, 16 px; `#chatSend` min 64 x 44,
radius 14, cream (V&V `#B9D9F2`) fill, 800 15 px; `.x` 44 x 44 circle.

**The keyboard**: the game has a layout for it. `ChatBox.place()` (`chat.ts` 136-140) sets `--kb` to the keyboard's
height from `visualViewport` (`innerHeight - (vv.height + vv.offsetTop)`), so the box sits directly on top of the
keyboard. The study draws it there, over a grey block 291 px (upright) / 200 px (sideways) tall. The bottom safe-area
padding stays on while the keyboard is up (the game's rule; with a notch it adds 34 px between the box and the
keyboard in the study).

**Size at 390 x 844** (from the rules; no frame of the game with the keyboard up was taken): the box 370 x 82 inside a
390 x 98 strip directly over the keyboard; the field about 226 x 44.

## 3. Speech bubbles over heads (Vega & Vinnie's only)

How `say(text, seconds)` reaches the screen:

- **Diamond Boulevard**: a person's `p.say(text, seconds)` (`onfoot/people/face.ts` 877-880) only moves the mouth
  (visemes). The words go to the HUD's caption: `lot57/npcs.ts` 746-751 `say()` calls `onCaption(who, text, …)`, which
  `main.ts` 359 routes to `hud.caption()`. `lot57/doings.ts` 422 says it outright: "Lot 57 has no bubbles over heads".
  So at Diamond Boulevard a line is either in the talk panel (a question waiting on you) or in the free caption (#4).
- **Vega & Vinnie's**: `life.ts` 197 `sayBubble()` → `Speech.say()` (`venues/sportsbar/speech.ts`). Pooled DOM, made
  once (line 65-66): `<div class="say"><b>Megan</b><span>That's a yellow all day. All day!</span></div>` in
  `<div id="speech" aria-hidden="true">` (`sportsbar.html` 525), with `#speechLive` (526) a polite log for screen
  readers. Placed each frame by `layout()` (137-196): the box 10 px over the head point, clamped 8 px from the sides
  and between the top row and the foot, nearest first, a farther one moved up (or below) one it would cover, the tail
  following the head (`--cx`), flipped (`.below`) when under it. At most 6 (3 at Low). Stays 3-5 s
  (`speechSeconds`, line 46). While a line's bubble is up the caption strip hides (`#caption.bubbled`, 295).
- CSS `sportsbar.html` 287-295: max `min(300px, 100vw - 16px)` (upright 28ch + 26px), padding 6 12 7, radius 14,
  1 px rgba(255,255,255,.28), rgba(18,16,24,.86), blur(8px), shadow 0 3 12; the name 10.5 px uppercase `--lime`
  (under the 12 px floor), the line 14 px (upright 13.5) at most two lines; the tail a 10 px square turned 45 degrees,
  `bottom: -6px`.
- **Size at 390 x 844** (from `speech().shown` in the captures): one line 190-239 x 46; two lines 309 x 63.

## 4. Other places words are spoken

| What | Where | DOM/CSS | Markup and CSS today | Size at 390 x 844 |
|---|---|---|---|---|
| The free caption (a line with no reply waiting: "Welcome to Diamond Boulevard. Grab any open seat." from the host, `lot57/npcs.ts` 931-932; "Guest in the lot", `main.ts` 350; the bartender and cook, `doings.ts` 250; your own "You" line, `doings.ts` 100) | `#caption` outside the panel | DOM | `index.html` 69-73: centred, `bottom: 150px`; upright (99) `top: 196px`, max width 100%-24, 16 px; sideways (109) 15 px; `.panel` (24) rgba(12,35,40,.82) + blur(8px), radius 14. V&V 108-113 (#caption.on background `#171426`) | auto, up to 366 wide (from the rules) |
| The greeting/notice toast ("Someone's sitting there.", open/closed notes) | `#toast` (`index.html` 191, `sportsbar.html` 514) | DOM | `index.html` 44: `top: 98px` (upright 140), 14 px 600, `.panel`; V&V 38-40 | auto, max 350 wide (rules) |
| The "Leave" control beside a talk (the action button; "Sit" at V&V) | `#act` / `#act2` (`index.html` 182-183) | DOM | `index.html` 37-38: 76 px circle, `--red`, 2 px cream border, bottom right `bottom: 44px`; upright #act2 103 | 76 x 76 at x 296-372, y 724-800 (`today-lot-night-p.jpg`) |
| The chat icons over heads (tap a person to talk; V&V) | `#talk` buttons with `.bub` (`sportsbar.html` 276-282) | DOM | 44 px tap target, a 32 x 26 dark pill rgba(18,16,24,.84) with a tail | 32 x 26 (44 x 44 target) |
| "Tap a person to interact" and the first-visit how-to (V&V) | `#talkHint`, `#hint` `.bubble` (266-272) | DOM | small speech bubbles, rgba(18,16,24,.84), blur(8px), radius 12, 14 px | auto |
| The chat button (V&V, opens the typing box) | `#chatBtn` (`sportsbar.html` 360-362) | DOM | 48 x 48 `.glass` circle, bottom centre | 48 x 48 |
| Name tags and speech bubbles over other players' cars (the drive, test only) | `.pc-tag` / `.pc-bubble` (`net/remoteCars.ts` 104-114, `ui/proximityChat.css` 9-20) | DOM | bubble max 220 px, 13 px, dark words on `#f4f8ff`, radius 12, a tail | auto (not seen: needs a second tab) |
| Story messages (fictional characters texting you, in Profile) | `ui/Messages.tsx`, `.msg-bubble` (`ui/styles.css` 1991) | DOM | 14 px, `var(--field)`, radius 4 14 14 14 | not measured (a menu screen, not over the game) |

## 5. The drive's chat panel and its "quick replies"

`ui/ProximityChat.tsx` (mounted by `ui/App.tsx` 938-939 only when `ownerAllowed()` and Settings `owner` and `chat` are
on in a Free Drive: a test feature ordinary players never see). Its CSS is `ui/proximityChat.css` (not
`ui/styles.css`; that file has no rules for it).

There are **no quick-reply chips** in the drive today. What sits under the lines is a row of controls (Chat, Voice
off / Hold to talk, Nearby n, Hide on a phone). The study's `.cg-quick` is that row.

Markup (open, on a phone, `ProximityChat.tsx` 146-175):

```html
<section class="pc-dock pc-coarse" aria-label="Proximity chat (test)" data-open="1">
  <p class="pc-test"><b>Proximity chat · test</b> Test: only between tabs on this device. Nothing goes online.</p>
  <ol class="pc-lines" aria-live="polite" aria-label="Chat lines"><li class="mine"><b>You</b> Night drive on the 405, anyone near?</li></ol>
  <form class="pc-box"><input placeholder="Nobody near you yet" …><small class="pc-left">111</small><button class="pc-btn send">Send</button></form>
  <div class="pc-bar"><button class="pc-btn chat on">Chat</button><button class="pc-btn mic">Voice off</button>
    <button class="pc-btn people">Nearby <i>0</i></button><button class="pc-btn hide">Hide</button></div>
</section>
```

On a phone it starts folded to one "Chat" button (`folded = coarse`, line 64). CSS `proximityChat.css` 24-46: top left
under the HUD's top-left cluster (`--pc-top`, measured twice a second, `ProximityChat.tsx` 93-113), a column of slabs 6
px apart, `var(--hud)` plates, 13 px, the label in the mono face 10.5 px (under 12 px), buttons uppercase 12 px 700,
44 px high on a phone (`.pc-coarse`), radius 8.

**Size** (measured in the drive, `assets/today-drive-*.jpg`): upright 250 x 256 at (8, 114), `--pc-top` 104 px (the
phone HUD rule `.app[data-hud="pp"]` narrows it to 250); sideways 320 x 175 at (12, 103), `--pc-top` 93 px.

## Sample text used in the study (the game's own lines)

| Who | Line | Where it comes from |
|---|---|---|
| Dani | "I park at the back so nobody dings it." Answer: "Smart. I'm right by the gate." | Diamond Boulevard, Sat 21:00 and 12:00, the first group's opener (`today-lot-*`) |
| Aisha | "Good timing. We were just arguing about the offside rule." Answer: "Same here. Good crowd tonight." | Vega & Vinnie's, Sat 21:00 (`today-vv-night-*`) |
| Eli | "Hey! Pull up a spot, there's room." Answer: "Love that. I'll have to try it." | Vega & Vinnie's, Sat 12:00 on the patio (`today-vv-bright-*`) |
| You | "Hey Aisha, mind if I join you?" / "Hi! How's your night going?" | your own bubble at V&V (`speech().shown`) |
| Megan | "That's a yellow all day. All day!" | a V&V guest's chatter bubble (`today-vv-bright-p.jpg`) |
| Angela | "Hey there. Slow afternoon, huh? Pull up a chair." | V&V, Sat 12:00 (a first try at the bright capture) |
| Joe | "Hi! First time here? The booths are the best seats." | V&V patio, Sat 12:00 |
| Will | "Hey! Pull up a spot, there's room." | V&V, Sat 21:00 (the first, unusable capture) |
| (babble) | "okay but the noodles though", "honestly I would go back tomorrow" | Diamond Boulevard group chatter, `lot57/npcs.ts` 121 |
| Host | "Welcome to Diamond Boulevard. Grab any open seat." | `lot57/npcs.ts` 931 |
| You (drive) | "Night drive on the 405, anyone near?" | typed into the drive's chat for the capture |
| (header) | "Say something", "to Dani", "0/80", "Type a line (80 max)", "Proximity chat · test", "Test: only between tabs on this device. Nothing goes online." | the markup above |

Typed words in the study's typing state ("Same, door dings are the worst", "Offside is offside, no debate", "Thanks!
Who are we cheering for?") and the drive's "on my way" and Bot1's "Nice car. What is it?" are study text, not game
lines ("Bot1" is the name the suite's chat bots use, `tests/regression.mjs` 11750).

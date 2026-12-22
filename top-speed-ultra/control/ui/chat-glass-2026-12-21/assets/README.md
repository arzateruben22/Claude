# Backdrops and "before" pictures (2026-12-21/22)

All fresh captures from the stable build copy at `/tmp/claude-0/s/578810119474/scratchpad/glass/dist/` (Low quality,
Playwright Chromium with `--use-angle=swiftshader`, deviceScaleFactor 2, JPEG quality 90, seeded `Math.random` as in
`tests/onfoot-talkwalk.mjs`). No frame was reused from elsewhere in `control/`.

- `bg-*.jpg`: the same moment as the matching `today-*.jpg`, with every element of the page except the 3D canvas hidden
  by injected CSS (`body > *:not(#view) { display: none !important }` on foot; on the drive every element hidden but
  the renderer's canvas). After injecting, the script listed the page's top-level elements still displayed: none at
  any venue frame (`tools/capture-meta.json`, `stillShown: []`). Each picture was also looked at.
- `today-*.jpg`: the game as it is today with the HUD and the talk panel (or the drive's chat dock) up.
- Sizes: `-p` 390 x 844 (upright), `-l` 844 x 390 (sideways), so each file is 780 x 1688 or 1688 x 780 pixels.
- Scripts: `../tools/capture.cjs` (Diamond Boulevard), `../tools/capture-vv.cjs` (Vega & Vinnie's), `../tools/drive.cjs`
  (the drive). They read the build from the scratchpad path above.

Head points are CSS pixels in the 390 x 844 or 844 x 390 picture. "Top" is the top of the speaker's head, where a
bubble's tail points (read off the picture; the study's `shell.html` uses these). "Face" is the game's own projection of
the speaker's body point at 1.6 m (`__onfoot.project`), which lands between the eyes and the mouth on these blocky
heads (rounded to the pixel).

| File | Venue, place, hour | Speaker's head (top / face) | Speaker and line in `today-` | Notes |
|---|---|---|---|---|
| `bg-lot-night-p.jpg`, `today-lot-night-p.jpg` | Diamond Boulevard, the yard, first group, Sat 21:00 (open, "Packed") | top (195, 352) / face (195, 394) | **Dani**: "I park at the back so nobody dings it." Answer: "Smart. I'm right by the gate." | first person, joined the first group (`press('Join')`), as the talk check does. A far guest in green at (289, 388). "Leave" button bottom right in `today-` |
| `bg-lot-night-l.jpg`, `today-lot-night-l.jpg` | the same, sideways | top (422, 150) / face (422, 178) | Dani, the same line and answer | two circle members left and right; far guests at (480, 170) and (562, 170) |
| `bg-lot-bright-p.jpg`, `today-lot-bright-p.jpg` | Diamond Boulevard, the yard, Sat 12:00 (noon, open, "Easy"), clear sky | top (195, 352) / face (195, 394) | Dani, the same | the brightest frame of the study: blue sky and pale wall behind the panel's place |
| `bg-lot-bright-l.jpg`, `today-lot-bright-l.jpg` | the same, sideways | top (422, 150) / face (422, 178) | Dani, the same | |
| `bg-vv-night-p.jpg`, `today-vv-night-p.jpg` | Vega & Vinnie's, inside by the darts and pool tables, Sat 21:00 | top (190, 288) / face (195, 441) | **Aisha**: "Good timing. We were just arguing about the offside rule." Answer: "Same here. Good crowd tonight." | the game's own bubbles also show in `today-` ("You: Hey Aisha, mind if I join you?", Aisha's line). Far guests at the bar (288, 352) and (338, 352) |
| `bg-vv-night-l.jpg`, `today-vv-night-l.jpg` | the same, sideways | top (419, 122) / face (422, 207) | Aisha, the same | today's panel covers her face sideways. A blonde guest's head fills the right edge (close). Far guests at (284, 155), (481, 155) |
| `bg-vv-bright-p.jpg`, `today-vv-bright-p.jpg` | Vega & Vinnie's, the patio under the pergola, Sat 12:00 | top (218, 320) / face, game's projection (196, 441); the face is at about (255, 390) in the picture | **Eli**: "Hey! Pull up a spot, there's room." Answer: "Love that. I'll have to try it." | Megan's chatter bubble in `today-`: "That's a yellow all day. All day!". Far guests at (365, 370), (118, 385). "Sit" button bottom right |
| `bg-vv-bright-l.jpg`, `today-vv-bright-l.jpg` | the same, sideways | top (435, 134) / face (423, 207) | Eli, the same | sky strips through the pergola top right; far guests at (550, 158), (665, 150) |
| `bg-drive-p.jpg`, `today-drive-p.jpg` | the drive: Free Drive, Settings time "night", I-405 North start, stopped (0 mph), first-person cockpit | (no speaker) | `today-`: the drive's chat dock open (owner mode + chat on): "Proximity chat · test …", **You**: "Night drive on the 405, anyone near?", the box with "on my way", Chat / Voice off / Nearby 0 / Hide | dock 250 x 256 at (8, 114); `--pc-top` 104 px. The `bg-` frame is about 5 s later than `today-` (traffic moved); a car's red taillight glow sits left |
| `bg-drive-l.jpg`, `today-drive-l.jpg` | the same, sideways | (no speaker) | the same dock | dock 320 x 175 at (12, 103); `--pc-top` 93 px |

## How each talk was set up

- **Diamond Boulevard**: as `tests/onfoot-talkwalk.mjs` does: `freeze(true)`, first person, stand 2.4 m from the first
  group, `press('Join')`, run the world 12.4 s until the opener waits on your reply. Night and noon use the same group
  and the same framing (the clock set with `setClock('Sat', h)` before joining), so the two frames differ only in light.
- **Vega & Vinnie's**: the test's own way (`pose('patio')`, `interact(id, 'talk', { place: true, … })`) put the camera
  inside a seated guest's head or behind their back in every try (the first captures were unusable and were replaced).
  `tools/capture-vv.cjs` instead talks to the standing guest with the fewest neighbours (outdoors only for the bright
  frame), then steps you back to 1.5 m from them in first person, at the first of 0, ±25, ±50, ±75 degrees from the
  game's placement with no other guest within 0.55 m of the line of sight, and turns until they are centred. The talk
  panel stays up (checked).
- **Vega & Vinnie's brightest**: Sat 12:00 on the patio. It is the only outdoor place with guests to talk to, and it is
  under a pergola, so the frame is shaded rather than bright: the bright sky shows only in strips. Inside at noon is
  darker still (no daylight indoors). For a worst-case bright backdrop use `lot-bright`.
- `pose()` resets the clock to Sat 21:00 (`venues/sportsbar/main.ts` 1596), so the noon frames set the clock after it.
- **The drive**: `tests/regression.mjs` group chat's way: `localStorage['tsu.settings']` with `owner: true, chat: true`
  (and `time: 'night'`), Start run on Free Drive, `skipIntro()`, say a line with `__tsuChat.send()`, tap Chat to unfold
  the dock and open the box, type "on my way", blur the field. No other player was present, so the dock shows only your
  own line ("Nearby 0"); other players' lines need a second tab or the suite's bots.

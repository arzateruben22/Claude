# Project OC: proximity chat

Players near each other in Free Drive read (text) and hear (voice) each other, by distance. **Step 1 (2026-12-06) is
on the device only**: a test link between tabs of the same page on one computer or phone, owner mode only, labelled as a
test. Multiplayer is still roadmap only (`CLAUDE.md`, honest claims): nothing here goes online, and nothing tells
players it exists.

- The owner: 2026-12-06 ~3:05 PM PT "also be working on the live proximity chat"; ~8:00 PM PT "can you be building a
  live proximity chat in the meantime with what you can work with ?"
- Brief: `owner-refs/briefs/proximity-chat-local-2026-12-06.md`. The online design (the Fable prompts):
  `PROJECT_OC_HANDOFF.md`, "Fable prompt: live proximity chat", "... live proximity voice chat", "... proximity text
  chat with AI NPCs" (the owner's 1-10 filter wording).
- Branch `claude/proximity-chat` (from `claude/pursuit-one`), not merged.

> 2026-12-09: the server transport now exists for Vega & Vinnie's (`src/net/onlineTransport.ts`, the room server in
> `server/rooms/`), checked locally only and not deployed. See `PROJECT_OC_MULTIPLAYER.md` section 11. The Free Drive
> chat test below is unchanged and still uses `LocalTransport`.

## How the owner tries it

1. Open the owner-test build (the preview link opens with owner mode on), or any test build with `#owner`.
2. Settings > Testing > **Proximity chat (test)** on. The row is there only in owner mode; it is off by default.
3. Start Free Drive. Open the same page in a **second window** on the same device (two windows side by side; a tab
   that is hidden pauses its own game, so its car stops), turn the same switch on there, start Free Drive.
4. Both start at the same place. Drive one; the other's car, name tag and distance show within 250 m (820 ft).
5. **Chat** (or T or Enter on a keyboard) opens the one-line box; the line shows in the other window's log and as a
   bubble over your car there. **Voice off** asks for the microphone once and turns voice on; then hold the mic button
   (or V on a keyboard) to talk. (V is the game's look-back key: it talks instead only while voice is on.) **Nearby** lists who is near: mute, block, report; voice on/off, mute all, your name,
   the filter's strictness.

Whether the link works between two tabs of the hosted preview (the claude.ai artifact viewer) was **not checked**:
this pass published nothing (the owner reviews first). The viewer runs the page in its own frame; if that frame's origin
is opaque or differs per tab, two tabs cannot share a BroadcastChannel and the dock says the link cannot run. The page
from disk (`dist/top-speed-ultra.html`, two windows of it) is the way that was checked.

## What is built (`src/net/`, a lazy chunk with `src/ui/ProximityChat.tsx`)

| File | What it does |
|---|---|
| `transport.ts` | The `ChatTransport` interface (below): join/leave a room, presence about 4 times a second (`PRESENCE_HZ`), text lines, point-to-point signalling for voice, block notices. A player silent for 3 s (`DROP_MS`) drops out. |
| `localTransport.ts` | The stand-in: a `BroadcastChannel` (`tsu.chat.v1`) between tabs of the same page on one device; where a page has none, the `storage` event of localStorage. Each tab is a player with a random session id (memory only). |
| `proximity.ts` | Pure functions: who is near (nearest 8 within 250 m, Free Drive only, blocked players left out), the voice set (within 60 m, hang-up at 75 m), the voice falloff, feet for the list. |
| `filter.ts` | The owner's 1-10 filter (default 6), threats blocked at every level, links / emails / handles / phone numbers removed, 120 characters, a send rate. |
| `voice.ts` | Push-to-talk voice: the microphone asked for only when voice is turned on; WebRTC between the tabs with no outside server (`iceServers: []`), signalled over the transport; each voice through a gain (its distance) and an HRTF `PannerNode` at the speaker's car. At most 8. |
| `remoteCars.ts` | The other cars on the road (the traffic's coupe body at phone detail, four `InstancedMesh`es: four draw calls for up to 8 cars, none when nobody is near), dead-reckoned between positions; name tags, distance and speech bubbles as HTML over the canvas. |
| `chat.ts` | The session: ties the pieces together, keeps the log, mutes, blocks and reports, and the suite's hooks (`window.__tsuChat`). |
| `src/ui/ProximityChat.tsx`, `proximityChat.css` | The dock: the test label, the last lines, the box, Chat / Voice / Nearby, the Nearby panel. Its CSS is its own block, put on the page by the chunk. |

The game's side is two small hooks: `Game.chatFrame` (run after the camera moves, before the frame is drawn; null while
chat is off) and `Game.adopt()` (the cars in the scene, in the Retro style's materials while Retro is on). `App.tsx`
mounts the lazy component only when owner mode, the setting, Free Drive and a drive (playing or paused) are all true.
`settings.chat` is a new saved field with a default of false (no `SETTINGS_V` step: a save without it reads false).

## The radii, and why

From the game's scale (lanes 3.66 m, a car about 4.6 m, Free Drive mostly 60-100 mph):

- **Text and name tags: 250 m** (820 ft). About eight seconds at 70 mph: the stretch of one freeway a group driving
  together spans. Past it another car is 2-3 px wide on a phone, so a tag would point at nothing you can see.
- **Voice: 60 m** (200 ft). The two-second following distance at 65 mph (58 m): the next lanes, a few cars apart.
  Connections hang up at 75 m (25 % past it) so a car riding the edge does not reconnect over and over.
- **Full volume within 8 m**: side by side two lanes over (7.3 m), or nose to tail.
- **Falloff**: inverse distance from 8 m (each doubling halves the level, as sound in open air: 6 dB per doubling),
  faded to nothing over the last quarter of the radius so it is silent at 60 m. 15 m: 0.53; 30 m: 0.27; 50 m: 0.12.
- **At most the nearest 8**: players drawn, lines received, voices connected.

Distance is straight-line 3D (an overpass 15 m above counts as 15 m away). Online, "near" should also mean the same
carriageway; the server decides it from validated positions.

## The filter

The owner's rule: strictness 1 to 10, default 6, where "ass" shows as "a**" but "butt" and "buttocks" pass; slurs,
hate and threats blocked at every level. Our own list in tiers; a word is masked when the reader's level is at or above
its tier: **2** the strongest swearing; **4** ordinary swearing ("ass"); **7** mild (damn, hell, crap); **9** "butt" and
the like; **10** schoolyard insults (stupid, idiot); **never** "buttocks". Masking keeps the first letter. Whole words
only, with plurals and -ing/-ed/-er forms ("class", "bass", "assassin", "cocktail", "hello" pass); stretched letters,
look-alikes (@ $ 0 1 3 4 5 7) and spaced-out letters are caught. Threats ("I'll kill you", "kys", ...) are blocked at
every level by pattern.

**The slur and hate-term list ships empty** (`setBlockWords` in `filter.ts`). An agent did not write such a list into
the repository; the owner picks a vetted list (or the online version's moderation service supplies one), and every
level then blocks a line containing one. Until then only threats are blocked at level 1.

Each reader masks what arrives at their own level. The sender strips links, emails, @handles and phone numbers (7 or
more digits), caps a line at 120 characters, and is rate-limited (a burst of 3, then one every 2 s, never two within
0.6 s). Names (2-16 letters or numbers) are refused if level 4 would mask them.

## Safety defaults (in code)

- Off by default; owner mode only (`ownerAllowed()` and `settings.owner`), so the public build never shows it.
- Labelled on screen: "Test: only between tabs on this device. Nothing goes online."
- Push-to-talk only; the microphone is asked for only when the player turns voice on, never before.
- The filter on at 6; no links or contact details in lines.
- Mute hides a player's lines, bubble and voice; block hides both players from each other (the blocked tab is told
  and hides the blocker too).
- Nothing recorded: voices go straight to the speakers; the log keeps the last few lines in memory.
- Report is kept on the device (`tsu.chat.reports`, the last 5 lines from that player) and says so.
- Chat off costs nothing: no channel, no peer connection, no microphone, and the chunk is never run.

## The transport interface the online version fills in

```ts
interface ChatTransport {
  readonly kind: 'local' | 'online';
  readonly id: string;                 // session id (online: the server's anonymous session ticket)
  readonly problem: string;            // why the link cannot work here ('' when it can)
  join(room: string, me: () => Presence): void;   // presence read at PRESENCE_HZ (4) while joined
  leave(): void;
  sendText(m: TextLine): void;         // m.at: the sender's position; delivered within 250 m
  signal(s: Signal): void;             // voice signalling, point to point
  block(b: BlockNote): void;
  peers(): Presence[];                 // heard from within DROP_MS (3 s)
  on(ev: 'presence' | 'leave' | 'text' | 'signal' | 'block', fn): () => void;
}
```

`Presence` is { id, handle, x, y, z, h (heading), v (m/s), car, mode, voice, talking, t }. Swap `new LocalTransport()`
in `chat.ts` for the online one; nothing else changes.

## What is left for the online version

- A presence server and rooms (the Fable design: one Anaheim room, a cap enforced on the server, positions validated
  for bounds, speed and rate), sign-in tickets (the store's Supabase accounts), and the online `ChatTransport`.
- Delivery decided on the server: text only within range, the filter run on the server too, rate limits, blocks
  enforced both ways on the server, reports sent to a moderation queue (with a privacy notice).
- Voice through an SFU with TURN (LiveKit or Cloudflare Realtime): this mesh of peer connections exposes addresses and
  does not scale; join tokens from our server; server-side mute, kick and ban.
- The slur and hate-term list (above), and the owner's 13+ and age rules for voice; the privacy policy and terms
  updated before anything goes live; California's all-party consent if any recording is ever added.
- The same chat in Vega & Vinnie's (on foot, 20 m), after the blocky cast and the V&V pass land.
- Other players' cars as their own car (the presence carries the car id; step 1 draws one coupe in their paint).
- On an upright phone: keep a tag inside the screen when its car is at the edge (it is cut off today), and a smaller
  dock (it takes the upper left of the road view; tags pass behind it).

## Checks and costs

See `PROJECT_OC_PROGRESS.md` (the 2026-12-06 proximity chat entry) for the counts and the measured costs; the group is
`node tests/regression.mjs --only=chat`, and the proof screenshots are in `control/chat/step1/`.

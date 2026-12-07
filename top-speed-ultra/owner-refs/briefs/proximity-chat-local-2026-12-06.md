# Proximity chat, step 1: everything that runs on the player's device (2026-12-06)

The owner, 2026-12-06 ~3:05 PM PT: "also be working on the live proximity chat"; ~8:00 PM PT: "can you be building a
live proximity chat in the meantime with what you can work with ?"

What we can work with: no game server, no player accounts, no moderation service and no keys exist yet
(`CLAUDE.md`: multiplayer is roadmap only and is never claimed). So this step builds the whole chat on the player's
device, with a stand-in link between two tabs on the same computer, and leaves a clean slot for the online link.
Going online (presence server, sign-in, moderation, TURN/SFU for voice, 13+ and age rules, privacy policy) is the
Fable design queued in `PROJECT_OC_HANDOFF.md` ("Fable prompt: live proximity chat" and "... voice chat"); it needs
the owner's hosting and decisions.

## Build (branch `claude/proximity-chat`)

1. `src/net/` (new; loaded only when chat is turned on, as its own lazy chunk):
   - `transport.ts`: the `ChatTransport` interface the online version will implement: join/leave a room, presence
     (position, heading, speed, car, mode) about 4 times a second, text messages, and point-to-point signalling for
     voice. Players silent for 3 s drop out.
   - `localTransport.ts`: the stand-in, a `BroadcastChannel` between tabs of the same page on one device (fallback:
     the `storage` event if a context lacks BroadcastChannel). Each tab is a player with a random session id and a
     handle (the player's chosen character's first name plus a number, editable).
   - `proximity.ts`: pure functions: who is near in Free Drive (text and voice radii, full volume inside a few metres,
     a falloff curve, the nearest 8 at most). Pick the radii from the game's scale and say why.
   - `filter.ts`: the owner's text filter from 2026-11-16: strictness 1–10, default 6, where "ass" shows as "a**" but
     "butt" and "buttocks" pass; our own word list. Also strip links, emails and phone numbers (a 13+ game), a length
     cap and a send-rate limit.
   - `voice.ts`: the microphone is asked for only when the player turns voice on; push-to-talk by default; WebRTC
     between the tabs with signalling over the transport (same device, no outside servers); each voice through a
     gain and an HRTF `PannerNode` at the speaker's car, so it comes from where they are and fades with distance.
2. The game, Free Drive only (not Pursuit, scored modes or Speed Survival): other players' cars drawn on the road
   (cheaply: at most 8, a bounded draw cost on a phone) with a name tag, and a speech bubble for a few seconds when
   they type.
3. The controls: OFF by default. Settings gets "Proximity chat (test)", shown only in owner mode (the owner-test
   build), so ordinary players never see it. When on, in Free Drive: a chat button and a one-line box (T or Enter on a
   keyboard), the last few lines, a nearby list (name, distance, mute, block, report), a mic button (hold to talk on a
   phone, V on a keyboard), mute all. Report is kept on the device and says so. A plain label: "Test: only between
   tabs on this device. Nothing goes online."
4. Safety defaults in code and in the doc: off by default, push-to-talk, the filter on at 6, mute and block both
   ways, nothing recorded, no links or contact details.
5. Docs: `PROJECT_OC_CHAT.md` (what is built, the transport interface the online version fills in, what is left for
   it). The progress log and the handoff.

Later step: the same chat in Vega & Vinnie's (on foot, 20 m), after the blocky cast and the V&V pass land.

## Proof

- `npx tsc --noEmit`; `npm run build` (exactly one `data-build="owner-test"`).
- A new check group (two pages of the same build, served over a local http server if `file://` cannot share a
  channel): the other player appears within the radius and not outside it; text arrives near and not far; the
  filter's levels (the owner's examples); mute and block; with Chromium's fake microphone
  (`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`): voice only while talking, its gain falling
  with distance, at most 8 voices.
- Chat off costs nothing (no channel opened, the chunk not loaded); chat on with 8 others: frame time and draw calls
  measured on the phone preset.
- `--only=boot,phone,perf` on the frozen build: no new failures.
- Whether the test link works between two tabs of the hosted preview page (the artifact viewer); if it cannot be
  checked from here, say so.

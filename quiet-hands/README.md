# Quiet Hands

Faceless (AI-face) channel teaching web design and building with Claude. "AI face, real builds."

| Folder | What's in it |
|---|---|
| `brand/` | Logo (`mark.svg`), profile picture, colours, bio |
| `scripts/` | Video scripts. Start with `video-01.md` |
| `prompt-pack/` | The free lead magnet (also a claude.ai page) |
| `remotion/` | Video templates: `QHLong` (YouTube) and `QHShort` (TikTok, Reels, Shorts) |

## Weekly loop

1. Record one long build: screen recording + your voice + a hands/desk clip.
2. Run your voice through ElevenLabs Voice Changer (same settings every time).
3. Make the avatar hook and close in HeyGen.
4. Put the files in `remotion/public/rec/`, fill in the chapters, render `QHLong`.
5. Pick 5 to 7 moments and render one `QHShort` for each. Post one a day.

## Making a video with the templates

```bash
cd quiet-hands/remotion && npm i && npm run dev
```

- **Short:** set `clip.src` to your recording, write the `hook`, set `seconds`. Captions are `words`: `[start, end, "word"]`, which a transcription tool like Whisper outputs.
- **Zooms:** `{at: 3, until: 6.5, x: 0.25, y: 0.45, scale: 1.6}` pushes in on the left side of the screen from 3s to 6.5s.
- **Full screen:** `fill: true` makes the footage fill the whole vertical frame. Use it for hands/desk shots filmed upright on the phone. Leave it off for screen recordings.
- **Avatar:** set `avatar` to the HeyGen clip to show it in a round corner bubble.
- **Long:** one entry in `chapters` per chapter. Each gets a numbered title card, then its footage.

Render: `npm run render:short` or `npm run render:long` (outputs go to `remotion/out/`, which isn't committed).

The demo uses screenshots of the prompt pack in place of a real recording.

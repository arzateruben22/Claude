// The police radio's recordings: src/game/audio/radio/<id>.mp3, one for each line of src/game/pursuit/radio.ts (the script
// for the owner's own is owner-refs/briefs/police-radio-lines-2026-12-21.md). A line with a file plays it; a line without
// one keeps the voice made in code. heat5.mp3 is the shout of 2026-12-27, one of the three versions tools/heat5-shout.py
// makes (owner-refs/audio/heat5-shout-2026-12-27/). In a chunk of its own, asked for as a Pursuit begins.
export const CLIPS = import.meta.glob('./radio/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const clipId = (path: string) => /([^/]+)\.mp3$/.exec(path)?.[1] ?? '';
// Unstoppable Heat's own effects (owner-refs/audio/heat6-2026-12-29/effects/), one channel each
export const SIX = import.meta.glob('./heat/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

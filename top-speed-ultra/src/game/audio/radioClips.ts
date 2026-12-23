// The owner's own recordings of the police radio, if there are any: src/game/audio/radio/<id>.mp3, one for each line of
// src/game/pursuit/radio.ts (the script to read is owner-refs/briefs/police-radio-lines-2026-12-21.md). A line with a
// file plays it; a line without one keeps the voice made in code. In a chunk of its own, asked for as a Pursuit begins.
export const CLIPS = import.meta.glob('./radio/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const clipId = (path: string) => /([^/]+)\.mp3$/.exec(path)?.[1] ?? '';

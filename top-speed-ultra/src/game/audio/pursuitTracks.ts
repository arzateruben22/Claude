// Pursuit's two tracks (Score.ts), in a chunk of their own: imported the first time a Pursuit run wants music, so the
// menu's load carries none of it. The single-file page holds each as a data URI inside this chunk (scripts/single-file.mjs).
import briefing from './music/shadow-briefing.m4a';
import circuit from './music/shadow-circuit.m4a';
export const TRACKS = [briefing, circuit];

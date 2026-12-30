// Run the bar's two songs (bar/music.ts), in a chunk of their own: asked for when the bar opens. Made by tools/bar-music.py: whole bars, so each
// runs on into its own start. The groove is 112 beats a minute, the dance floor's 124.
import lounge from './music/bar-lounge.m4a';
import club from './music/bar-club.m4a';
export const BAR_TRACKS = { lounge, club };

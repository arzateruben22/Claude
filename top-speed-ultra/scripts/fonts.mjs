// The game's own font files, ios-app/fonts/ (Latin subsets from Fontsource, the SIL Open Font License of each family beside
// it), as @font-face rules: one rule a file, the file's address given by the caller. The single-file game (single-file.mjs)
// folds the files in; the public site (build-site.mjs) serves them from its fonts/ folder. The two walking pages name the
// two files their chat boxes need in their own <style data-fonts> (src/onfoot/index.html, sportsbar.html).
//
// A page's font rules sit in a <style data-fonts> of their own: a walking page opened inside the game switches the game's
// other stylesheets off (src/onfoot/embed.ts) and keeps that one, so the two faces are in the page once.
//
// Inter is one variable file, every weight from 100 to 900 (2026-12-22, for the chat boxes: src/ui/chatGlass.css). It is
// called "Inter Variable", Fontsource's own name for it, and not "Inter" on purpose: the drive's HUD lists "Inter" first
// (--hud-sans, src/ui/hud-layout.css) and has always fallen through to the phone's own face, so the plain name would have
// changed the HUD's look on every phone.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export const FONT_DIR = new URL('../ios-app/fonts/', import.meta.url).pathname;
const FAMILIES = { 'big-shoulders-display': 'Big Shoulders Display', 'chakra-petch': 'Chakra Petch', inter: 'Inter Variable', 'jetbrains-mono': 'JetBrains Mono', 'saira-semi-condensed': 'Saira Semi Condensed' };
const COUNT = 13;

/** every font file as an @font-face rule; `src(file name, its path)` gives the url() */
export function fontFaces(src) {
  const faces = readdirSync(FONT_DIR).filter((f) => f.endsWith('.woff2')).sort().map((f) => {
    const m = /^(.+)-latin-(\d+|wght)-normal\.woff2$/.exec(f);
    if (!m || !FAMILIES[m[1]]) throw new Error(`fonts: ios-app/fonts/${f} is not a font this script knows`);
    return `@font-face{font-family:'${FAMILIES[m[1]]}';font-style:normal;font-display:swap;font-weight:${m[2] === 'wght' ? '100 900' : m[2]};src:url(${src(f, join(FONT_DIR, f))}) format('woff2')}`;
  });
  if (faces.length !== COUNT) throw new Error(`fonts: ios-app/fonts has ${faces.length} fonts, not the ${COUNT} the game uses`);
  return faces;
}

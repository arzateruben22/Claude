// Checks the cards-b SVGs against the card-art spec. Run from the game folder:
//   node control/gfx/house-2026-12-16/cards-b/check.mjs
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const cols = ['freeway-signs', 'orange-groves', 'golden-hour', 'night-drive'];
const data = JSON.parse(readFileSync('src/game/house/data.json', 'utf8'));
const cards = data.cards.filter((c) => cols.includes(c.col));
const ids = new Map();
let total = 0, fail = 0;
const bad = (c, m) => { fail++; console.log(`FAIL ${c.id}: ${m}`); };
for (const c of cards) {
  const f = resolve('src/game/house/art', c.col, c.id.split('.')[1] + '.svg');
  if (!existsSync(f)) { bad(c, 'missing ' + f); continue; }
  const s = readFileSync(f, 'utf8'); total += s.length;
  const root = s.match(/<svg[^>]*>/)[0];
  if (!/viewBox="0 0 240 240"/.test(root)) bad(c, 'viewBox');
  if (/\s(width|height)=/.test(root)) bad(c, 'width/height on <svg>');
  if (s.length > 5120) bad(c, `${s.length} B > 5 KB`);
  if (/<image|<style|style=|<script|<foreignObject|xlink:|url\((?!#)|href="(?!#)/.test(s)) bad(c, 'raster, style, script or external ref');
  if (/#000(000)?\b/i.test(s)) bad(c, 'pure black');
  if (/\d\.\d{2,}/.test(s)) bad(c, 'more than 1 decimal');
  const glows = (s.match(/<radialGradient|<filter/g) || []).length;
  if (c.r === 'L' ? glows !== 1 : glows !== 0) bad(c, `${glows} glow(s) for rarity ${c.r}`);
  if ((s.match(/<fe[A-Za-z]+/g) || []).some((t) => t !== '<feGaussianBlur')) bad(c, 'filter other than feGaussianBlur');
  const glyphs = [...s.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).join('');
  if (glyphs.length > 3) bad(c, `text "${glyphs}" over 3 glyphs`);
  for (const m of s.matchAll(/\sid="([^"]+)"/g)) { if (ids.has(m[1])) bad(c, `id ${m[1]} also in ${ids.get(m[1])}`); ids.set(m[1], c.id); }
  console.log(`${String(s.length).padStart(5)} B  ${c.r} ${c.fam.padEnd(6)} ${c.id}${glyphs ? `  text "${glyphs}"` : ''}`);
}
console.log(`${cards.length} cards, ${total} B (${(total / 1024).toFixed(1)} KB of 160 KB)`);
if (total > 160 * 1024) { fail++; console.log('FAIL total over 160 KB'); }
console.log(fail ? `${fail} failure(s)` : 'all checks pass');
process.exit(fail ? 1 : 0);

// The house's slice 3 screens, photographed from the preview page (src/ui/house/preview/): every screen at a phone
// (390 x 844, DPR 2) and a desktop (1440 x 900), in Retro and in Ultra. From the game folder:
//   npx vite build --config src/ui/house/vite.house.config.ts
//   node control/gfx/house-2026-12-16/ui/scripts/shots.mjs [outDir] [--only=<substring>] [--prefix=<p>]
// then python3 control/gfx/house-2026-12-16/ui/scripts/contact.py <outDir> for the labelled sheet.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const game = resolve(fileURLToPath(new URL('../../../../../', import.meta.url)));
const page = 'file://' + resolve(game, 'dist/house-ui/index.html');
const out = resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : fileURLToPath(new URL('../', import.meta.url)));
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const prefix = process.argv.find((a) => a.startsWith('--prefix='))?.slice(9) ?? '';
mkdirSync(out, { recursive: true });

// [file name, query, what it shows]; rm=0 keeps the turning cards whatever the machine's setting
export const SCREENS = [
  ['01-crates-new', 'fx=new', 'Crates, a new player: two slots, a Road Crate on the bench, a Mara\'s Box waiting'],
  ['02-crates-mid', 'fx=mid', 'Crates, a mid player: slots full, the bench full note, a crate ready'],
  ['03-crates-mid-porch-mail', 'fx=mid&scroll=porch', 'Crates, a mid player: the porch (3 of 3) and the mailbox'],
  ['04-crates-empty-mailbox', 'fx=empty&scroll=mailbox', 'Crates: one crate on the porch, an empty mailbox'],
  ['05-opening-card3', 'fx=legendary&open=1&step=3&rm=0', 'Opening the Legend Crate: card 3 of 8, a duplicate'],
  ['06-opening-legendary', 'fx=legendary&open=1&step=8&rm=0', 'Opening the Legend Crate: the Legendary, card 8 of 8'],
  ['07-opening-list', 'fx=legendary&open=1&rm=1', 'Opening with reduced motion: every card at once, as a list'],
  ['08-opening-mara', 'fx=new&open=mara&rm=0', 'Opening a Mara\'s Box: one card'],
  ['09-odds-road', 'fx=new&odds=road&uid=1', 'The odds sheet: the Road Crate (slice 3 pool), the table'],
  ['10-odds-legend-yours', 'fx=mid&odds=legend&uid=4&otab=yours', 'The odds sheet: the Legend Crate, your odds now'],
  ['11-odds-weekly-version', 'fx=mid&odds=weekly&uid=8', 'The odds sheet: a Weekly Crate sealed under an older odds version'],
  ['12-odds-heat-holds', 'fx=mid&odds=heat&uid=9&otab=holds', 'The odds sheet: the Heat Crate, what it holds'],
  ['13-book-new', 'fx=new&tab=book', 'The card book, a new player'],
  ['14-book-mid', 'fx=mid&tab=book', 'The card book: Tyre Shop, complete (its 40 gems received)'],
  ['15-book-diamond', 'fx=mid&tab=book&col=diamond-nights', 'The card book: Diamond Nights, 9 of 10 (the reward still to come)'],
  ['16-card-levelup', 'fx=mid&tab=book&card=tyre-shop.shop-rag-curtains', 'A card: copies allow level 3, the cash button'],
  ['17-card-unfound', 'fx=mid&tab=book&col=diamond-nights&card=diamond-nights.yard-string-light-canopy', 'A card not found yet'],
  ['18-counter-mid', 'fx=mid&tab=counter', 'Mara\'s Counter: cash only, one bought, one short of cash'],
  ['19-counter-new', 'fx=new&tab=counter', 'Mara\'s Counter, a new player'],
];
const SIZES = [['phone', 390, 844, 2], ['desktop', 1440, 900, 1]];
const LOOKS = ['retro', 'ultra'];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const b = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
  let n = 0, bad = 0;
  for (const [name, qs] of SCREENS) {
    if (only && !name.includes(only)) continue;
    for (const look of LOOKS) for (const [size, w, h, dpr] of SIZES) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: 'America/Los_Angeles', hasTouch: size === 'phone', isMobile: size === 'phone' });
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', (e) => errs.push(String(e)));
      p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      await p.goto(`${page}?${qs}&look=${look}`);
      await p.evaluate(() => document.fonts.ready);
      // let the opening's turn and any smooth scroll finish
      await p.waitForTimeout(900);
      const file = `${out}/${prefix}${name}-${look}-${size}.jpg`;
      await p.screenshot({ path: file, type: 'jpeg', quality: 82 });
      n++;
      if (errs.length) { bad++; console.log('ERR', name, look, size, errs.join(' | ')); }
      await ctx.close();
    }
  }
  await b.close();
  console.log(`${n} shots, ${bad} with errors -> ${out}`);
}

// "Everybody is somebody" (the owner's brief, 2026-12-21: owner-refs/briefs/people-variety-2026-12-21.md, part 1): the
// people at the two walking venues are their own people, none of them one of the eight characters.
//
//   core:   the wardrobe itself (src/onfoot/guests), no browser: 60 guests cast for each venue in rows 1.6 m apart, no
//           two within 12 m with the same hair, top and face; the same name and take give the same person; every one an
//           adult; a woman's name on a woman; nobody in a cast member's whole look, nor in Chad's suit and sunglasses;
//           the regulars the same every visit; every face with its blink, its open mouth and its hearts, the sheet
//           inside 2048 x 2048.
//   lot57 / vv: the built pages (Low, Saturday 21:00): nobody there is a cast character; no two within 12 m share hair,
//           top and face; one name each; the name fits the person; every body is the person its place says; the far card
//           (Vega & Vinnie's) is the person's own; the same people on the next visit (Diamond Boulevard: everyone;
//           Vega & Vinnie's: the regulars' pool, and the same names in the same looks); a fast hour and a walk through
//           the room change nobody's look; hearts, a blink and an open mouth show on a guest's face and go again.
// Build first: npm run build && npx vite build --config src/onfoot/vite.config.ts && npx vite build --config src/onfoot/vite.sportsbar.config.ts
//   node tests/crowd-variety.mjs [dist] [--only=core,lot57,vv]
import { build } from 'esbuild';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const dist = resolve(args.find((a) => !a.startsWith('--')) ?? resolve(root, 'dist'));
const only = (args.find((a) => a.startsWith('--only=')) ?? '--only=core,lot57,vv').slice(7).split(',');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { (ok ? pass++ : fail++); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`); };
const NEAR = 12;

const OUT = resolve(root, 'tests/out/onfoot'); mkdirSync(OUT, { recursive: true });
const entry = resolve(OUT, 'crowd-variety-entry.ts'), lib = resolve(OUT, 'crowd-variety.mjs');
const src = (f) => JSON.stringify(resolve(root, 'src/onfoot', f));
writeFileSync(entry, `export * from ${src('guests/wardrobe.ts')};\nexport * from ${src('guests/guest.ts')};\nexport * from ${src('guests/names.ts')};\nexport { SHEET_W, SHEET_H, SHEET_COUNTS, HEARTS, EYES_OPEN, MOUTHS_SHUT, MOUTHS_OPEN, faceUniforms, setMood } from ${src('blocky/guest-faces.ts')};\nexport { LOOKS } from ${src('blocky/spec.ts')};\nexport { FIRST_NAMES } from ${src('engine/sim/names.ts')};\nexport { regularsPool } from ${src('engine/sim/crowd.ts')};\n`);
await build({ entryPoints: [entry], format: 'esm', platform: 'node', bundle: true, outfile: lib, logLevel: 'silent' });
const G = await import(pathToFileURL(lib).href);
/** a clone: the same head (hair or hat, and its colour), the same top and the same face */
const clone = (a, b) => G.sameHead(a, b) && G.sameTop(a, b) && G.sameFace(a, b);
const lookFromKey = (key) => G.guestOf({ name: key });

// ------------------------------------------------------------------------------------------------ core
if (only.includes('core')) {
  for (const venue of ['bar', 'lot']) {
    const cast = [], used = new Set();
    for (let i = 0; i < 60; i++) {
      const x = (i % 10) * 1.6, z = Math.floor(i / 10) * 1.6;
      let name = venue === 'lot' && i < G.LOT_NAMES.length ? G.LOT_NAMES[i] : G.FIRST_NAMES[(i * 61 + 17) % 200];
      for (let k = 1; used.has(name); k++) name = G.FIRST_NAMES[(i * 61 + 17 + k) % 200];
      used.add(name);
      const c = G.castGuest(name, 9000 + i, cast.map((p) => ({ look: p.look, d: Math.hypot(p.x - x, p.z - z) })), venue);
      cast.push({ name, x, z, take: c.take, look: G.guestOf(G.guestPerson({ name, take: c.take, venue })) });
    }
    let clones = 0, pairs = 0, headTop = 0, faces = 0, least = 1; const who = [];
    for (let i = 0; i < 60; i++) for (let j = 0; j < i; j++) {
      const a = cast[i], b = cast[j], d = Math.hypot(a.x - b.x, a.z - b.z); if (d > NEAR) continue;
      pairs++; if (clone(a.look, b.look)) clones++;
      if (d < 1.7) { if (G.sameHead(a.look, b.look) && G.sameTop(a.look, b.look)) { headTop++; who.push(`${a.name} and ${b.name}`); } if (G.sameFace(a.look, b.look)) faces++; least = Math.min(least, G.unlike(a.look, b.look)); }
    }
    check(`core ${venue}: 60 guests, no two within ${NEAR} m share hair, top and face`, clones === 0, `${pairs} pairs within ${NEAR} m, ${clones} clones; side by side: ${headTop} pairs with the same hair and top${who.length ? ' (' + who.join(', ') + ')' : ''}, ${faces} with the same face, the most alike ${least.toFixed(2)} apart (0 a double, 1 nothing in common)`);
    check(`core ${venue}: neighbours side by side share neither a face nor the same hair with the same top`, headTop === 0 && faces === 0);
    const count = (f) => { const m = {}; for (const c of cast) { const k = f(c.look); m[k] = (m[k] ?? 0) + 1; } return m; };
    const skins = count((l) => l.skin), heads = count(G.headShape), tops = count((l) => l.over?.id ?? l.top.id), roots = count((l) => l.roots);
    check(`core ${venue}: a real mix of people (8 or more skin tones, 14 or more heads, 10 or more tops, 6 or more families, women and men)`, Object.keys(skins).length >= 8 && Object.keys(heads).length >= 14 && Object.keys(tops).length >= 10 && Object.keys(roots).length >= 6 && Math.abs(cast.filter((c) => c.look.man).length - 30) <= 14,
      `${Object.keys(skins).length} skin tones, ${Object.keys(heads).length} heads, ${Object.keys(tops).length} tops, families ${JSON.stringify(roots)}, ${cast.filter((c) => c.look.man).length} men`);
  }
  // many: ages, names, the cast's looks, the face sheet, the same person twice
  let young = 0, wrong = 0, twice = 0, asCast = 0, suit = 0, off = 0; const n = 6000, casts = Object.values(G.LOOKS), ages = [];
  for (let i = 0; i < n; i++) {
    const name = G.FIRST_NAMES[i % 200], venue = i % 2 ? 'lot' : 'bar', o = G.guestPerson({ name, take: i * 7919, venue }), l = G.guestOf(o);
    ages.push(l.age); if (l.age < 21) young++;
    const info = G.NAME_INFO.get(name); if (!info || (info.sex !== 'x' && (info.sex === 'm') !== l.man)) wrong++;
    if (JSON.stringify(G.guestLook(name, (i * 7919) >>> 0, venue)) !== JSON.stringify(G.guestLook(name, (i * 7919) >>> 0, venue))) twice++;
    for (const c of casts) { const top = c.outer ? c.outer.color : c.top.color, leg = c.bottom ? c.bottom.color : top; if (l.man === !['kate-morgan', 'leila-farahani', 'jas-cruz', 'chadaline'].includes(c.id) && G.colorGap(l.hair.color, c.hair.color) < 0.12 && G.colorGap(G.outerColor(l), top) < 0.12 && G.colorGap(l.legs.color, leg) < 0.12 && G.colorGap(l.shoes.color, c.shoes.color) < 0.12 && G.colorGap(l.skin, c.skin) < 0.08) asCast++; }
    if (l.man && l.over?.id === 'blazer' && l.face.over < 0 && l.extras.sunglasses !== undefined) suit++;
    const S = G.SHEET_COUNTS, f = l.face; if (f.brow >= S.brow || f.eyes >= G.EYES_OPEN || f.mouth >= G.MOUTHS_SHUT || f.under >= S.under || f.over >= S.over || f.brow < 0 || f.eyes < 0 || f.mouth < 0) off++;
  }
  ages.sort((a, b) => a - b);
  check(`core: everyone an adult (${n} guests)`, young === 0, `ages ${ages[0]} to ${ages[n - 1]}, the middle one ${ages[n >> 1]}`);
  check('core: every first name fits the person (all 200 names known, a woman\'s on a woman, a man\'s on a man)', wrong === 0, `${wrong} of ${n}`);
  check('core: the same name and take are the same person every time', twice === 0, `${twice} of ${n} differ`);
  check('core: nobody in a cast member\'s whole look (hair, top, legs, shoes and skin together)', asCast === 0, `${asCast} of ${n}`);
  check('core: nobody in a suit jacket and sunglasses (Chad\'s)', suit === 0, `${suit} of ${n}`);
  let moods = 0;
  for (let e = 0; e < G.EYES_OPEN; e++) for (let m = 0; m < G.MOUTHS_SHUT; m++) {
    const l = { ...lookFromKey('guest:Ana:1:bar:::'), face: { brow: 0, eyes: e, mouth: m, under: -1, over: -1 } }, U = G.faceUniforms(l), v = U.a.value;
    G.setMood(U, l, true, false, false); const blink = v.y >= G.EYES_OPEN && v.y < G.HEARTS;
    G.setMood(U, l, false, true, false); const talk = v.z >= G.MOUTHS_SHUT && v.z < G.MOUTHS_SHUT + G.MOUTHS_OPEN && v.y === e;
    G.setMood(U, l, false, false, true); const hearts = v.y === G.HEARTS && v.z === m;
    G.setMood(U, l, false, false, false); if (blink && talk && hearts && v.y === e && v.z === m) moods++;
  }
  check('core: every pair of eyes has its blink and its hearts, every mouth its open one', off === 0 && moods === G.EYES_OPEN * G.MOUTHS_SHUT, `${moods} of ${G.EYES_OPEN * G.MOUTHS_SHUT} faces; ${off} parts off the sheet in ${n} guests`);
  check('core: the face sheet is inside 2048 x 2048', G.SHEET_W <= 2048 && G.SHEET_H <= 2048, `${G.SHEET_W} x ${G.SHEET_H}`);
  const a = G.regularsPool(11), b = G.regularsPool(11); check('core: the regulars\' pool is the same people every visit', JSON.stringify(a) === JSON.stringify(b), `${a.regulars.length} regulars`);
}

// ------------------------------------------------------------------------------------------------ the pages
const pages = ['lot57', 'vv'].filter((v) => only.includes(v));
if (pages.length) {
  const { venueBrowser } = await import('./venue-browser.mjs');
  const FILE = { lot57: 'onfoot/index.html', vv: 'sportsbar/sportsbar.html' }, NAME = { lot57: 'Diamond Boulevard', vv: "Vega & Vinnie's" };
  for (const v of pages) if (!existsSync(resolve(dist, FILE[v]))) { console.error('missing ' + FILE[v] + ': build the walking pages first'); process.exit(2); }
  const browser = await venueBrowser(), errors = [];
  const open = async (v) => {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(900000); page.on('pageerror', (e) => errors.push(`${v}: ${e.message}`));
    await page.goto(pathToFileURL(resolve(dist, FILE[v])).href + '?quality=low&day=Sat&hour=21&hint=0');
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500, timeout: 900000 });
    const err = await page.evaluate(() => window.__onfootError || null); if (err) throw new Error(err);
    await page.evaluate((v) => { const o = window.__onfoot; o.setClock('Sat', 21); o.freeze?.(true); if (v === 'vv') o.pose('patio'); o.stepFrames(3, 1 / 30); }, v);
    return page;
  };
  const guests = (page) => page.evaluate(() => window.__onfoot.guests());
  for (const v of pages) {
    const at = NAME[v];
    let page = await open(v);
    const all = await guests(page), crowd = all.filter((p) => !p.staff);
    const looks = all.map((p) => (p.guest ? lookFromKey(p.guest) : null));
    check(`${at}: nobody there is a cast member`, all.length > 0 && all.every((p) => p.guest && p.cast === null), `${all.length} people (${crowd.length} guests, ${all.length - crowd.length} staff)`);
    let clones = 0, pairs = 0; const bad = [];
    for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) {
      if (!looks[i] || !looks[j] || all[i].staff || all[j].staff) continue;
      if (Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z) > NEAR) continue;
      pairs++; if (clone(looks[i], looks[j])) { clones++; bad.push(`${all[i].name} and ${all[j].name}`); }
    }
    check(`${at}: no two guests within ${NEAR} m share hair, top and face`, pairs > 0 && clones === 0, `${pairs} pairs, ${clones} clones ${bad.join(', ')}`);
    const named = crowd.filter((p) => p.role !== 'walker'), names = named.map((p) => p.name);
    check(`${at}: every guest has a first name of their own, and it fits them`, new Set(names).size === names.length && named.every((p) => p.named === p.name && (G.NAME_INFO.get(p.name)?.sex === 'x' || (G.NAME_INFO.get(p.name)?.sex === 'm') === p.man)), `${names.length} names: ${names.slice(0, 12).join(', ')}...`);
    check(`${at}: everyone is 21 or over`, all.every((p) => p.age >= 21), `${Math.min(...all.map((p) => p.age))} to ${Math.max(...all.map((p) => p.age))}`);
    if (v === 'vv') {
      const bodies = all.filter((p) => p.body), far = all.filter((p) => p.draw === 'card');
      check(`${at}: every body is the person it stands for`, bodies.length > 0 && bodies.every((p) => p.body === p.guest), `${bodies.length} bodies`);
      check(`${at}: everyone far off is drawn from their own painting`, far.length > 0 && far.every((p) => p.card), `${far.length} far figures, ${far.filter((p) => !p.card).length} without their own`);
    }
    // the same people through an hour, near and far
    const key = (l) => new Map(l.map((p) => [p.id, p.guest]));
    const k0 = key(crowd);
    await page.evaluate((v) => { const o = window.__onfoot; if (v === 'vv') { o.pose('tv-east'); o.stepFrames(3, 1 / 30); o.fastForward(20); o.pose('door'); o.stepFrames(3, 1 / 30); } else { const g = o.groups()[0]; o.go(g.x + 2, g.z + 2); o.stepFrames(3, 1 / 30); o.sim(20, false, true); o.go(g.x + 60, g.z); o.stepFrames(3, 1 / 30); } }, v);
    const later = (await guests(page)).filter((p) => !p.staff), still = later.filter((p) => k0.has(p.id) && p.kind !== 'filler');
    // (a filler's id is their seat: by name; a filler made live at the same table is the same person under a new number: by name)
    const byName = new Map(crowd.map((p) => [p.name, p.guest])), kept = later.filter((p) => byName.has(p.name));
    check(`${at}: the same looks near, far and later (${v === 'vv' ? '20 minutes on' : '20 s on'})`, still.length > 0 && still.every((p) => k0.get(p.id) === p.guest) && kept.every((p) => byName.get(p.name) === p.guest), `${still.length} still in their places, ${kept.length} still here by name, all in the same look`);
    // the face's moods on a drawn guest
    const m = await page.evaluate(() => { const o = window.__onfoot; return o.guestMoods ? o.guestMoods() : null; });
    check(`${at}: a guest's face blinks, talks and has heart eyes, and is itself again`, !!m && m.hearts[1] === G.HEARTS && m.talk[2] >= G.MOUTHS_SHUT && m.blink && m.after[1] === m.before[1] && m.after[2] === m.before[2], JSON.stringify(m));
    const regs = v === 'vv' ? await page.evaluate(() => window.__onfoot.regulars()) : null;
    await page.close();
    page = await open(v);
    const again = (await guests(page)).filter((p) => !p.staff);
    if (v === 'vv') { const r2 = await page.evaluate(() => window.__onfoot.regulars()); check(`${at}: the regulars are the same people next visit`, regs.length > 10 && JSON.stringify(regs) === JSON.stringify(r2), `${regs.length} regulars: ${regs.slice(0, 5).map((r) => `${r.name} (${r.hair}, ${r.top})`).join(', ')}...`); }
    else check(`${at}: the same people next visit`, again.length === crowd.length && again.every((p, i) => p.guest === crowd[i].guest), `${again.length} people`);
    await page.close();
  }
  check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
}
console.log(`\ncrowd-variety: ${pass} of ${pass + fail} checks pass`);
process.exit(fail ? 1 : 0);

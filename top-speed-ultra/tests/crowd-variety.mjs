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
writeFileSync(entry, `export * from ${src('guests/wardrobe.ts')};\nexport * from ${src('guests/guest.ts')};\nexport * from ${src('guests/names.ts')};\nexport { SHEET_W, SHEET_H, SHEET_COUNTS, HEARTS, EYES_OPEN, MOUTHS_SHUT, MOUTHS_OPEN, faceUniforms, setMood } from ${src('blocky/guest-faces.ts')};\nexport { LOOKS } from ${src('blocky/spec.ts')};\nexport { headAndHat } from ${src('blocky/guest-figure.ts')};\nexport { FIRST_NAMES } from ${src('engine/sim/names.ts')};\nexport { regularsPool } from ${src('engine/sim/crowd.ts')};\n`);
await build({ entryPoints: [entry], format: 'esm', platform: 'node', bundle: true, outfile: lib, logLevel: 'silent', loader: { '.webp': 'empty', '.jpg': 'empty', '.png': 'empty' } });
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
  // (repair, 2026-12-22: scalp came through every beanie) the head stays inside its hat: every point of the head's block above
  // the hat's band, corners first, has the hat outside it, at all three levels, on the widest, deepest, tallest and
  // smallest heads that wear one
  {
    const HATS = ['beanie', 'cap', 'trucker', 'capBack', 'bucket'], by = new Map(HATS.map((h) => [h, []]));
    for (let i = 0; i < 24000; i++) { const l = G.guestOf(G.guestPerson({ name: G.FIRST_NAMES[i % 200], take: i * 7919, venue: i % 2 ? 'lot' : 'bar' })); if (l.hat && by.has(l.hat.id)) by.get(l.hat.id).push(l); }
    /** the least clearance outward (m) from a head point to the hat; -1 when the hat isn't outside it */
    const outside = (P, I, o, d) => {
      let far = -1;
      for (let k = 0; k < I.length; k += 3) {
        const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
        const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) continue;
        const s = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < -1e-6 || u > 1 + 1e-6) continue;
        const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < -1e-6 || u + v > 1 + 1e-6) continue;
        const t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; if (t > far) far = t;
      }
      return far;
    };
    const said = []; let bare = 0, looked = 0;
    for (const [id, all] of by) {
      const dims = all.map((l) => { const m = G.headAndHat(l, 2); return { l, w: m.wide, d: m.deep, h: m.high, r: (l.seed >>> 9) % 100 }; }), pick = new Set();
      for (const f of [(x) => x.w, (x) => x.d, (x) => x.h, (x) => x.w / x.d, (x) => x.w / x.h, (x) => x.r]) { const s = dims.slice().sort((a, b) => f(a) - f(b)); for (const x of [...s.slice(0, 3), ...s.slice(-3)]) pick.add(x.l); }
      let worst = Infinity, out = 0;
      for (const l of pick) for (const lod of [0, 1, 2]) {
        const m = G.headAndHat(l, lod), P = m.head.pos, I = m.head.idx, y0 = m.base + m.high * 0.84, cy = m.base + m.high * 0.6;
        const test = (x, y, z) => { if (y < y0) return; const L = Math.hypot(x, y - cy, z), d = [x / L, (y - cy) / L, z / L], g = outside(m.hat.pos, m.hat.idx, [x, y, z], d); looked++; if (g < 0.001) out++; worst = Math.min(worst, g); };
        for (let k = 0; k < P.length; k += 3) test(P[k], P[k + 1], P[k + 2]);
        for (let k = 0; k < I.length; k += 3) for (const [a, b, c] of [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]) { const p = (j) => P[I[k] * 3 + j] * a + P[I[k + 1] * 3 + j] * b + P[I[k + 2] * 3 + j] * c; test(p(0), p(1), p(2)); }
      }
      bare += out; said.push(`${id} ${pick.size} heads of ${all.length}, ${out} points bare, the closest ${(worst * 1000).toFixed(1)} mm under`);
    }
    check('core: no part of a head comes through its hat (beanie, cap, trucker, cap backwards, bucket; all three levels)', bare === 0 && [...by.values()].every((a) => a.length > 20), `${looked} points: ${said.join('; ')}`);
  }
  const a = G.regularsPool(11), b = G.regularsPool(11); check('core: the regulars\' pool is the same people every visit', JSON.stringify(a) === JSON.stringify(b), `${a.regulars.length} regulars`);
}

// ------------------------------------------------------------------------------------------------ the pages
const pages = ['lot57', 'vv'].filter((v) => only.includes(v));
if (pages.length) {
  const { venueBrowser } = await import('./venue-browser.mjs');
  const FILE = { lot57: 'onfoot/index.html', vv: 'sportsbar/sportsbar.html' }, NAME = { lot57: 'Diamond Boulevard', vv: "Vega & Vinnie's" };
  for (const v of pages) if (!existsSync(resolve(dist, FILE[v]))) { console.error('missing ' + FILE[v] + ': build the walking pages first'); process.exit(2); }
  const browser = await venueBrowser(), errors = [];
  const open = async (v, o = {}) => {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, ...(o.reduce ? { reducedMotion: 'reduce' } : {}) });
    page.setDefaultTimeout(900000); page.on('pageerror', (e) => errors.push(`${v}: ${e.message}`));
    await page.goto(pathToFileURL(resolve(dist, FILE[v])).href + '?quality=low&day=Sat&hour=21&hint=0');
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500, timeout: 900000 });
    const err = await page.evaluate(() => window.__onfootError || null); if (err) throw new Error(err);
    if (o.asLoaded) return page;
    await page.evaluate((v) => { const o = window.__onfoot; o.setClock('Sat', 21); o.freeze?.(true); if (v === 'vv') o.pose('patio'); o.stepFrames(3, 1 / 30); }, v);
    return page;
  };
  /** (repair, 2026-12-22: the far figures at Vega & Vinnie's sat still at a goal) a goal on both channels at the dance
   *  floor's end of the room, and every far figure who cheers followed for 3 s */
  const goal = (page) => page.evaluate(() => {
    const o = window.__onfoot; o.pose('tv-east'); o.stepFrames(2, 1 / 30);
    const fl = o.fillers(), far = fl.length, screen = fl.filter((f) => f.screen).length, before = fl.filter((f) => f.as === 'cheer' || f.as === 'hop').length;
    for (const c of [1, 2]) { const fx = o.fireMoment('goal', 'X', c); if (fx) o.fireMoment('goal', fx.home, c); }
    const by = new Map(); let still = 0, frames = 0;
    for (let i = 0; i < 90; i++) { o.stepFrames(1, 1 / 30); for (const f of o.fillers()) { if (!f.cheers) continue; frames++; let r = by.get(f.slot); if (!r) by.set(f.slot, r = { pic: 0, hop: 0, top: 0, n: 0 }); r.n++; if (f.as === 'cheer') r.pic++; else if (f.as === 'hop') { r.hop++; r.top = Math.max(r.top, f.dy); } else still++; } }
    const l = [...by.values()], after = o.fillers().filter((f) => f.as === 'cheer' || f.as === 'hop').length;
    return { far, screen, before, after, cheered: l.length, picture: l.filter((r) => r.pic).length, hopped: l.filter((r) => !r.pic && r.top > 0.05).length, moved: l.filter((r) => r.top > 0).length, still, frames };
  });
  /** straight after the load: a walk from the door to the patio's far end, every frame's work on the far figures and who
   *  came into sight how */
  const stroll = (page) => page.evaluate(() => {
    const o = window.__onfoot; o.freeze(true);
    const f = o.frame(), P = o.areas().patioBox, G = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]], made = () => o.builds(1e9).builds.length, painted = () => o.peopleBrief().atlasWork.painted;
    const out = { frames: 0, inFrame: 0, most: 0, painted: 0, popped: [], gone: [], walked: 0 }; let was = null;
    const go = (n, watch) => { for (let i = 0; i < n; i++) { const b = made(), p = painted(); o.stepFrames(1, 1 / 30); out.frames++; out.inFrame += made() - b; const d = painted() - p; out.most = Math.max(out.most, d); out.painted += d; const now = new Map(); for (const x of o.guests()) if (x.kind === 'guest' && x.draw !== 'off') now.set(x.name, 'live'); for (const x of o.fillers()) { now.set(x.name, x.as !== 'none' ? 'far' : x.seen ? 'missing' : 'away'); if (watch && was && x.seen) { const w = was.get(x.name); if (x.as !== 'none' && (w === undefined || w === 'missing')) out.popped.push(x.name); if (x.as === 'none' && (w === 'live' || w === 'far')) out.gone.push(x.name); } } was = now; } };
    o.go(...G(10.9, 1.2)); go(60, false);
    for (const q of [G(P.u0 + 1, -2.75), G(P.u1 - 1, -2.75)]) { const t = o.tap(...q); out.walked += t ? t.length : 0; for (let g = 0; g < 700 && (g < 3 || o.pos().moving); g++) go(1, true); }
    out.left = o.fillers().filter((x) => x.as === 'none').length; out.fillers = o.fillers().length; return out;
  });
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
      // (repair, 2026-12-22) and nobody's left out: at once nobody the view can show, and a second later nobody at all
      const out = await page.evaluate(() => { const o = window.__onfoot, gap = () => o.fillers().filter((f) => f.shown && f.as === 'none'), a = gap(); o.stepFrames(30, 1 / 30); return { now: a.length, seen: a.filter((f) => f.canShow).map((f) => f.name), later: gap().map((f) => f.name) }; });
      check(`${at}: nobody far off is missing (behind a wall for the first second at most)`, out.seen.length === 0 && out.later.length === 0, `3 frames after the view opens ${out.now} still to be painted, ${out.seen.length} of them in sight ${out.seen.join(', ')}; a second on ${out.later.length} ${out.later.join(', ')}`);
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
    if (v === 'vv') {
      const g = await goal(page);
      check(`${at}: at a goal the far figures who cheer all move (their own cheering picture, or a hop), and sit down again`, g.cheered >= 3 && g.before === 0 && g.after === 0 && g.still === 0 && g.picture + g.hopped === g.cheered, `${g.far} far figures, ${g.screen} who can see a screen; ${g.cheered} cheered: ${g.picture} in their own cheering picture, ${g.hopped} hopping; ${g.still} of ${g.frames} figure-frames still`);
    }
    const regs = v === 'vv' ? await page.evaluate(() => window.__onfoot.regulars()) : null;
    await page.close();
    page = await open(v, { reduce: v === 'vv', asLoaded: v === 'vv' });
    if (v === 'vv') {
      const w = await stroll(page);
      check(`${at}: straight after the load, no body is built outside the time budget, one far painting a frame at most, and nobody pops up or vanishes in front of you`, w.walked > 15 && w.inFrame === 0 && w.most <= 1 && w.painted > 0 && w.popped.length === 0 && w.gone.length === 0, `${w.frames} frames, ${w.walked.toFixed(1)} m from the door to the patio's far end; ${w.painted} painted, ${w.most} at most in a frame, ${w.inFrame} bodies built in a drawn frame, ${w.popped.length} popped up ${w.popped.slice(0, 5).join(', ')}, ${w.gone.length} vanished ${w.gone.slice(0, 5).join(', ')}; ${w.left} of ${w.fillers} still to come into sight`);
      const g = await goal(page);
      check(`${at}: with reduced motion nobody hops`, g.cheered >= 3 && g.moved === 0, `${g.cheered} cheered, ${g.picture} in their own cheering picture, ${g.moved} moved`);
    }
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

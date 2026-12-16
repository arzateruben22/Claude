// The house's economy core without a browser (node --experimental-strip-types tests/house.mjs; npm run test:house):
// the odds against the published table and a million draws, sealing and seeding, the pool rules, pity, the bench, porch
// and mailbox, Mara's Box, card levels, Mara's Counter, the Workbench, gems, the gates, lived-in weeks, the Season Road,
// the storefront and age policy, the spending guardrails, that Progress pays exactly the same with the house attached,
// the Orangewood migration across crashes, the key, the saves, and the free-path simulator's own checks
// (tests/house-sim.mjs --check, which reads the same data.json).
//
//   node --experimental-strip-types --no-warnings tests/house.mjs            everything (about a minute: the sim's check)
//   node --experimental-strip-types --no-warnings tests/house.mjs --quick    skip the sim's check and the engine run
//   ... --only=odds,pool                                                      only the checks whose names start so
//
// src/game/house imports its neighbours without extensions and imports data.json, which a browser bundler resolves and
// node does not: a small resolve and load hook (the same idea as tests/progress.mjs's).
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
register('data:text/javascript,' + encodeURIComponent(`
  import { existsSync, readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
  export async function resolve(spec, ctx, next) {
    if (spec.startsWith('.') && ctx.parentURL && ctx.parentURL.startsWith('file:') && !/\\.[a-z]+$/.test(spec)) {
      for (const suf of ['.ts', '/index.ts']) { const u = new URL(spec + suf, ctx.parentURL); if (existsSync(fileURLToPath(u))) return next(u.href, ctx); }
    }
    return next(spec, ctx);
  }
  export async function load(url, ctx, next) {
    if (url.startsWith('file:') && url.endsWith('.json') && !ctx.importAttributes?.type) return { format: 'module', source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8'), shortCircuit: true };
    return next(url, ctx);
  }`));

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const H = await import('../src/game/house/index.ts');
const P = await import('../src/game/progress.ts');
const C = await import('../src/game/house/crates.ts');
const K = await import('../src/game/house/cards.ts');
const HS = await import('../src/game/house/house.ts');
const G = await import('../src/game/house/gems.ts');
const PO = await import('../src/game/house/policy.ts');
const CO = await import('../src/game/house/counter.ts');
const D = H.HOUSE_DATA;
const argv = process.argv.slice(2);
const QUICK = argv.includes('--quick');
const ONLY = (argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);

let fails = 0, n = 0;
const ok = (c, msg) => { n++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
const group = async (name, fn) => {
  if (ONLY.length && !ONLY.some((o) => name.startsWith(o))) return;
  console.log(`\n${name}`);
  const t0 = Date.now();
  try { await fn(); } catch (e) { ok(false, `${name} threw: ${e.stack ?? e}`); }
  console.log(`  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
};

// ---- helpers: an in-memory store, a wallet that records every write, a mocked clock, a house at the key
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
const wallet = (c = 0) => ({ c, adds: [], cash() { return this.c; }, add(x) { this.adds.push(x); this.c += x; } });
const T0 = new Date(2027, 0, 4, 9, 0).getTime();          // Monday 4 Jan 2027, 9:00 local: the Season Road's epoch day
const HOUR = 3600000, DAY = 24 * HOUR;
function mk(o = {}) {
  const clock = { t: o.t0 ?? T0 }, w = o.wallet ?? wallet(o.cash ?? 0), store = o.store ?? mem();
  const hb = new H.HouseBook(store, w, () => clock.t, () => o.age ?? 'adult', () => (o.sf === undefined ? 'USA' : o.sf), { live: o.live ?? H.ALL_LIVE, seed: o.seed ?? 7, hideCrates: o.hide, parentYes: o.parentYes });
  const ev = []; hb.on((e) => ev.push(e));
  if (o.baseline !== false) hb.baseline({ miles: o.miles ?? 5, points: o.points ?? 0, rungs: o.rungs ?? {}, heat4: !!o.heat4 });
  return { hb, clock, w, store, ev };
}
const cardsOf = (r) => H.CARDS.filter((c) => c.r === r);
const rOf = (d) => ('parts' in d ? null : H.cardDef(d.card).r);
const RAR = ['C', 'R', 'E', 'L'];
// chi-square critical values at 0.999 by degrees of freedom
const CRIT = { 1: 10.828, 2: 13.816, 3: 16.266, 7: 24.322, 15: 37.697, 23: 49.728, 31: 61.098 };

// ================================================================================================ odds
await group('odds.sums', () => {
  for (const [id, ch] of Object.entries(D.crates)) ch.draws.forEach(([, o], i) => { const t = RAR.reduce((a, r) => a + o[r], 0); ok(Math.abs(t - 100) < 1e-9, `${id} draw group ${i + 1}: ${RAR.map((r) => o[r]).join(' + ')} = ${t}`); });
  // the Your-odds sheet sums too: on a fresh book and on one with every Legendary maxed
  const a = mk();
  for (const id of Object.keys(D.crates)) {
    const y = H.yourOdds(id, a.hb.s, H.ALL_LIVE);
    const sums = D.crates[id].draws.map((_, gi) => y.cards.reduce((s, c) => s + c.perDraw[gi], 0) + RAR.reduce((s, r) => s + y.parts[gi][r], 0));
    ok(sums.every((x) => Math.abs(x - 1) < 1e-9), `${id}: Your odds sum to 1 per draw (${sums.map((x) => x.toFixed(12)).join(', ')})`);
  }
  for (const c of cardsOf('L')) K.addCopies(a.hb.s, c.id, 99, T0);
  const y = H.yourOdds('legend', a.hb.s, H.ALL_LIVE);
  ok(y.cards.every((c) => c.rarity !== 'L') && y.notes.some((t) => /All your Legendarys are maxed: this crate's Legendary draws are Epics/.test(t)), `every Legendary maxed: none offered, and the sheet says so ("${y.notes[0]}")`);
});

await group('odds.mc', () => {
  // a million draws per crate through seal() on a fresh book (pending and pity cleared after each crate, so every crate
  // is drawn at the published odds); chi-square of the rarity counts per draw group against the table
  const s = mk().hb.s;
  const N = 1_000_000;
  for (const [id, ch] of Object.entries(D.crates)) {
    const per = H.oddsSheet(id, H.ALL_LIVE), nd = ch.draws.reduce((a, d) => a + d[0], 0), crates = Math.ceil(N / nd);
    const cnt = ch.draws.map(() => ({ C: 0, R: 0, E: 0, L: 0 })), byCard = new Map();
    const t0 = Date.now();
    for (let k = 0; k < crates; k++) {
      const h = C.seal(s, id, 'drive', T0, H.ALL_LIVE);
      let i = 0;
      ch.draws.forEach(([m], gi) => { for (let j = 0; j < m; j++, i++) { const d = h.contents[i]; cnt[gi][rOf(d)]++; if (gi === 0) byCard.set(d.card, (byCard.get(d.card) ?? 0) + 1); } });
      s.pending = {}; s.pity = { E: 0, L: 0 };
    }
    const notes = [];
    ch.draws.forEach(([m, odds], gi) => {
      const tot = crates * m; let chi = 0, df = -1;
      for (const r of RAR) { const e = tot * odds[r] / 100; if (e > 0) { chi += (cnt[gi][r] - e) ** 2 / e; df++; } else if (cnt[gi][r]) chi = Infinity; }
      const crit = df > 0 ? CRIT[df] : 0;
      ok(df === 0 ? chi === 0 : chi < crit, `${id} group ${gi + 1} (${m} x ${crates.toLocaleString()}): ${RAR.map((r) => `${r} ${(100 * cnt[gi][r] / tot).toFixed(3)}% (table ${odds[r]}%)`).join(', ')}; chi-square ${chi.toFixed(2)} on ${df} df (0.999 critical ${crit || '-'})`);
      notes.push(chi);
    });
    // each card equally likely within its rarity (the first draw group): chi-square per rarity
    for (const r of RAR) {
      const list = (D.crates[id].pool === 'all' ? H.CARDS : H.CARDS.filter((c) => D.boulevardFamilies.includes(c.fam))).filter((c) => c.r === r);
      const total = list.reduce((a, c) => a + (byCard.get(c.id) ?? 0), 0);
      if (total < 1000 || list.length < 2) continue;
      const e = total / list.length; const chi = list.reduce((a, c) => a + ((byCard.get(c.id) ?? 0) - e) ** 2 / e, 0), df = list.length - 1;
      ok(chi < CRIT[df], `${id}: each ${r} card equally likely (${list.length} cards, ${total.toLocaleString()} copies; chi-square ${chi.toFixed(1)} on ${df} df, critical ${CRIT[df]})`);
    }
    console.log(`    (${id}: ${(crates * nd).toLocaleString()} draws in ${((Date.now() - t0) / 1000).toFixed(1)} s; sheet per-card C ${per[0].perCard.C?.toFixed(3) ?? '-'}%)`);
  }
});

await group('odds.fairValue', () => {
  for (const id of ['goldkey', 'showroom']) {
    const v = H.expectedValue(id), pack = D.packs.find((p) => p.gems === v.price);
    ok(v.ratio >= 0.95 && v.ratio <= 1.05, `${id}: worth ${Math.round(v.value)} gems at chosen-copy prices for ${v.price}: ${v.ratio.toFixed(3)}x (0.95 to 1.05)`);
    ok(!!pack && pack.cents === v.price - 1, `${id}: its price equals one pack exactly (${pack?.id}, ${pack ? '$' + (pack.cents / 100).toFixed(2) : 'none'})`);
    ok(D.crates[id].pool === 'all', `${id}: draws from the same pool as the free crates`);
  }
  ok(D.packs.every((p) => p.cents === p.gems - 1), `the six packs are flat: ${D.packs.map((p) => `${p.gems} for $${(p.cents / 100).toFixed(2)}`).join(', ')}`);
});

await group('odds.sheet', () => {
  // the table in PROJECT_OC_HOUSE.md section 6.3, parsed, against oddsSheet() and expectedValue() cell by cell
  const md = readFileSync(path.join(ROOT, 'PROJECT_OC_HOUSE.md'), 'utf8').split('\n');
  const i0 = md.findIndex((l) => l.startsWith('| Crate | Draws | Common |'));
  const rows = []; for (let i = i0 + 2; md[i]?.startsWith('|'); i++) rows.push(md[i].split('|').slice(1, -1).map((x) => x.trim().replace(/\*\*/g, '')));
  const byName = Object.fromEntries(Object.entries(D.crates).map(([id, c]) => [c.name, id]));
  let crate = null, gi = 0, cells = 0, bad = [];
  for (const r of rows) {
    if (r[0]) { crate = byName[r[0].replace(/\s*\(.*\)$/, '')]; gi = 0; } else gi++;
    if (!crate) { bad.push(`unknown crate "${r[0]}"`); continue; }
    const sheet = H.oddsSheet(crate, H.ALL_LIVE)[gi], v = H.expectedValue(crate);
    const want = { draws: String(sheet.draws), C: sheet.pct.C + '%', R: sheet.pct.R + '%', E: sheet.pct.E + '%', L: sheet.pct.L + '%' + (sheet.newLegend ? ' (one you lack first)' : ''), per: RAR.map((x) => H.pctText(x, sheet.perCard[x])).join(' / ') };
    const got = { draws: r[1], C: r[2], R: r[3], E: r[4], L: r[5], per: r[6] };
    for (const k of Object.keys(want)) { cells++; if (want[k] !== got[k]) bad.push(`${crate} row ${gi + 1} ${k}: table "${got[k]}", code "${want[k]}"`); }
    if (gi === 0) {
      cells += 3;
      if ((100 * v.pEpicPlus).toFixed(1) + '%' !== r[7]) bad.push(`${crate} P(Epic+): table ${r[7]}, code ${(100 * v.pEpicPlus).toFixed(1)}%`);
      if ((100 * v.pLegend).toFixed(1) + '%' !== r[8]) bad.push(`${crate} P(Legendary): table ${r[8]}, code ${(100 * v.pLegend).toFixed(1)}%`);
      const m = /^([\d,]+) gems(?: \(([\d.]+)x\))?$/.exec(r[9]);
      if (!m || Number(m[1].replace(/,/g, '')) !== Math.round(v.value) || (m[2] ?? null) !== (v.ratio == null ? null : v.ratio.toFixed(3))) bad.push(`${crate} value: table "${r[9]}", code ${Math.round(v.value)} gems${v.ratio ? ` (${v.ratio.toFixed(3)}x)` : ''}`);
    }
  }
  const groups = Object.values(D.crates).reduce((a, c) => a + c.draws.length, 0);
  ok(rows.length === groups && bad.length === 0, `section 6.3: ${rows.length} rows, ${cells} cells match the code${bad.length ? ': ' + bad.slice(0, 5).join('; ') : ''}`);
  // the odds version: stable, and new when the live pool changes
  const v1 = H.oddsVersion('road', H.ALL_LIVE), v2 = H.oddsVersion('road', H.ALL_LIVE), v3 = H.oddsVersion('road', (c) => c.fam === 'decor');
  ok(v1 === v2 && v1 !== v3 && v1.startsWith(D.odds.version + '.'), `odds version ${v1} (all live) is stable and changes with the pool (${v3} with decor only)`);
  const e = mk().hb; e.syncMiles(5 + 15);
  ok(e.s.slots[0]?.oddsVersion === v1, `a sealed crate records its odds version (${e.s.slots[0]?.oddsVersion})`);
});

// ================================================================================================ crates
await group('crate.sealed', () => {
  const a = mk(); a.hb.syncMiles(5 + 15 * 2);
  const snap = JSON.stringify(a.hb.s.slots.map((c) => c.contents));
  ok(a.hb.s.slots.length === 2 && a.hb.s.slots.every((c) => c.contents.length === 4), `two Road Crates sealed when earned, 4 draws each`);
  a.clock.t += 7 * HOUR; a.hb.checkin();                      // the test-only clock jump: "open now" changes when, never what
  const r1 = a.hb.open(a.hb.s.slots[0].uid), r2 = a.hb.open(a.hb.s.slots[0].uid);
  ok(JSON.stringify([r1, r2]) === snap, 'opened after a clock jump: exactly the contents sealed at earn time');
  ok(Object.keys(a.hb.s.pending).length === 0, 'nothing left pending once both are open');
  // sealing order sets pity; opening order does not change what is inside
  const b = mk(), c = mk();
  b.hb.syncMiles(5 + 30); c.hb.syncMiles(5 + 30);
  b.clock.t += 7 * HOUR; c.clock.t += 7 * HOUR; b.hb.checkin(); c.hb.checkin();
  const ub = b.hb.s.slots.map((x) => x.uid), uc = c.hb.s.slots.map((x) => x.uid);
  const ob = [b.hb.open(ub[0]), b.hb.open(ub[1])], oc = [c.hb.open(uc[1]), c.hb.open(uc[0])].reverse();
  ok(JSON.stringify(ob) === JSON.stringify(oc), 'opening in another order gives the same crates');
});

await group('crate.seeded', () => {
  const run = (seed) => { const a = mk({ seed }); a.hb.syncMiles(5 + 15 * 5); return JSON.stringify([...a.hb.s.slots, ...a.hb.s.porch].map((c) => [c.uid, c.crate, c.contents])); };
  ok(run(7) === run(7), 'the same seed and serials give the same crates');
  ok(run(7) !== run(8), 'another seed gives other crates');
  const s = mk().hb.s, s2 = mk().hb.s;
  s.serial = 41; s2.serial = 41;
  ok(JSON.stringify(C.seal(s, 'weekly', 'weekly', T0, H.ALL_LIVE).contents) === JSON.stringify(C.seal(s2, 'weekly', 'weekly', T0 + DAY, H.ALL_LIVE).contents), 'contents depend on the seed and the serial only, not on the time');
});

await group('crate.noCash', () => {
  const types = readFileSync(path.join(ROOT, 'src/game/house/types.ts'), 'utf8');
  ok(/export type Draw = \{ card: CardId \} \| \{ parts: Rarity \};/.test(types), 'type level: a Draw is a card copy or Spare Parts, nothing else (types.ts)');
  const a = mk({ cash: 1234 });
  a.hb.syncMiles(5 + 15 * 40);
  for (let i = 0; i < 30; i++) { a.clock.t += 6 * HOUR; a.hb.checkin(); for (const c of a.hb.s.slots.filter((x) => x.state === 'ready')) a.hb.open(c.uid); a.hb.goal('venue'); a.hb.weekly(); a.hb.allThree(); a.hb.chase(5); }
  const opened = a.ev.filter((e) => e.type === 'opened').length + a.ev.filter((e) => e.type === 'maraBox').length;
  ok(a.w.c === 1234 && a.w.adds.length === 0, `earning, opening ${opened} crates and boxes, gems from goals: the wallet never touched (${a.w.adds.length} writes, ${a.w.c} cash)`);
  // static: the house's code writes cash only to spend it, and only hooks.ts credits it (the Orangewood refund)
  const dir = path.join(ROOT, 'src/game/house'), files = ['cards.ts', 'crates.ts', 'house.ts', 'counter.ts', 'gems.ts', 'odds.ts', 'policy.ts', 'save.ts', 'HouseBook.ts', 'rng.ts', 'config.ts'];
  const adds = files.flatMap((f) => [...readFileSync(path.join(dir, f), 'utf8').matchAll(/\b(?:wallet|cashW)\.add\(([^)]*)\)/g)].map((m) => `${f}: add(${m[1]})`));
  ok(adds.every((x) => /add\(-/.test(x)), `every wallet write outside hooks.ts is a spend: ${adds.join('; ')}`);
  const code = (f) => readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const credits = files.filter((f) => /credits|\.xp\b|addPoints|\.points\s*\+=|\.miles\s*\+=/.test(code(f)));
  ok(credits.length === 0, `outside hooks.ts no house code (comments aside) touches credits, XP, Road Points or miles (${credits.join(', ') || 'none'})`);
  const hooks = code('hooks.ts'), credit = [...hooks.matchAll(/credits\s*\+=\s*([\w.]+)/g)].map((m) => m[1]);
  ok(credit.length === 1 && credit[0] === 'REFUND' && !/\.add\(/.test(hooks), `hooks.ts credits cash in one place only, the Orangewood refund (credits += ${credit.join(', ')})`);
  const imports = files.flatMap((f) => [...readFileSync(path.join(dir, f), 'utf8').matchAll(/from '(\.\.\/[^']+)'/g)].map((m) => m[1]));
  ok(imports.every((x) => x === '../progress'), `the house imports nothing from the game but progress.ts's day helpers (no car, physics, store or profile code): ${[...new Set(imports)].join(', ')}`);
});

// ================================================================================================ the pool and pity
await group('pool.maxedLeaves', () => {
  const a = mk(), s = a.hb.s;
  const full = cardsOf('C')[0], sealedFull = cardsOf('C')[1];
  K.addCopies(s, full.id, 99, T0);                                   // held at its maximum
  K.addCopies(s, sealedFull.id, H.maxCopies('C') - 2, T0); s.pending[sealedFull.id] = 2;   // held + sealed at the maximum
  let seen = 0;
  for (let k = 0; k < 4000; k++) { const h = C.seal(s, 'road', 'drive', T0, H.ALL_LIVE); for (const d of h.contents) if (d.card === full.id || d.card === sealedFull.id) seen++; for (const d of h.contents) if (d.card) s.pending[d.card]--; s.pity = { E: 0, L: 0 }; }
  ok(seen === 0, `16,000 draws: a card at its maximum (${full.name}) and one full with sealed copies (${sealedFull.name}) never drawn (${seen})`);
  ok(s.cards[full.id].copies === H.maxCopies('C'), `copies cap at the maximum (${s.cards[full.id].copies} of ${H.maxCopies('C')})`);
});

await group('pool.rollDownOnly', () => {
  const draw = (s, crate, n) => { const out = []; for (let k = 0; k < n; k++) { const h = C.seal(s, crate, 'drive', T0, H.ALL_LIVE); out.push(...h.contents); for (const d of h.contents) if (d.card) s.pending[d.card]--; s.pity = { E: 0, L: 0 }; } return out; };
  { const s = mk().hb.s; for (const c of cardsOf('C')) K.addCopies(s, c.id, 99, T0);
    const out = draw(s, 'mara', 20000), parts = out.filter((d) => d.parts === 'C').length, rare = out.filter((d) => rOf(d) === 'R').length;
    ok(out.every((d) => d.parts ? d.parts === 'C' : rOf(d) !== 'C') && Math.abs(parts / 20000 - 0.80) < 0.01 && Math.abs(rare / 20000 - 0.19) < 0.01,
      `every Common maxed: a Common draw gives Spare Parts, never a Rare (Parts ${(100 * parts / 20000).toFixed(1)}%, Rares ${(100 * rare / 20000).toFixed(1)}%: the table's 80 and 19)`); }
  { const s = mk().hb.s; for (const c of cardsOf('R')) K.addCopies(s, c.id, 99, T0);
    const out = draw(s, 'road', 5000), common = out.filter((d) => rOf(d) === 'C').length / out.length, epic = out.filter((d) => rOf(d) === 'E').length / out.length;
    ok(out.every((d) => rOf(d) !== 'R') && Math.abs(common - 0.97) < 0.01 && Math.abs(epic - 0.026) < 0.005, `every Rare maxed: Rare draws roll down to Commons (Common ${(100 * common).toFixed(1)}% = 75 + 22), never up (Epic stays ${(100 * epic).toFixed(2)}%)`); }
  { const s = mk().hb.s; for (const c of H.CARDS) K.addCopies(s, c.id, 99, T0);
    const out = draw(s, 'weekly', 500), ok1 = out.every((d) => 'parts' in d);
    const before = s.parts; const h = C.seal(s, 'legend', 'drive', T0, H.ALL_LIVE); C.openCrate(s, h, T0);
    const want = h.contents.reduce((a, d) => a + D.partsPerDraw[d.parts], 0);
    ok(ok1 && s.parts - before === want, `every card maxed: every draw is Spare Parts (Common 1, Rare 3, Epic 12, Legendary 50: a Legend Crate gave ${want})`); }
  { let hits = 0; const lack = cardsOf('L')[7].id;
    for (let k = 0; k < 200; k++) { const s = mk({ seed: 100 + k }).hb.s; for (const c of cardsOf('L').slice(0, 7)) K.addCopies(s, c.id, 1, T0);
      const h = C.seal(s, 'legend', 'drive', T0, H.ALL_LIVE); if (h.contents.some((d) => d.card === lack)) hits++; }
    ok(hits === 200, `holding 7 of the 8 Legendaries, the Legend Crate always brings the 8th (${hits} of 200 saves): its last draw is one you lack`); }
});

await group('pity', () => {
  { const s = mk().hb.s; s.pity.E = D.pity.E; const h = C.seal(s, 'road', 'drive', T0, H.ALL_LIVE);
    ok(['E', 'L'].includes(rOf(h.contents[0])) && s.pity.E === 0, `after ${D.pity.E} dry crates the next one's first draw is an Epic (${H.cardDef(h.contents[0].card).name})`); }
  { const s = mk().hb.s; s.pity.L = D.pity.L; s.pity.E = 3; const h = C.seal(s, 'road', 'drive', T0, H.ALL_LIVE);
    ok(rOf(h.contents[0]) === 'L' && s.pity.L === 0 && s.pity.E === 0, `after ${D.pity.L} crates without a Legendary the first draw is a Legendary (${H.cardDef(h.contents[0].card).name})`); }
  { const s = mk().hb.s; s.pity = { E: 9, L: 29 }; C.seal(s, 'mara', 'mara', T0, H.ALL_LIVE);
    ok(s.pity.E === 9 && s.pity.L === 29, "Mara's Box (1 draw) neither counts nor triggers pity"); }
  { // in a long run of Road Crates no dry spell passes the counters
    const s = mk().hb.s; let dryE = 0, dryL = 0, maxE = 0, maxL = 0;
    for (let k = 0; k < 20000; k++) { const h = C.seal(s, 'road', 'drive', T0, H.ALL_LIVE); const rs = h.contents.map(rOf); dryE = rs.some((r) => r === 'E' || r === 'L') ? 0 : dryE + 1; dryL = rs.includes('L') ? 0 : dryL + 1; maxE = Math.max(maxE, dryE); maxL = Math.max(maxL, dryL); s.pending = {}; }
    ok(maxE <= D.pity.E && maxL <= D.pity.L, `20,000 Road Crates: the longest run without an Epic or better ${maxE} (at most ${D.pity.E}), without a Legendary ${maxL} (at most ${D.pity.L})`); }
  const y = H.yourOdds('road', Object.assign(mk().hb.s, { pity: { E: 4, L: 18 } }), H.ALL_LIVE);
  ok(y.pity.epicIn === 6 && y.pity.legendIn === 12, `the sheet shows the counters (Epic in ${y.pity.epicIn}, Legendary guaranteed in ${y.pity.legendIn} crates)`);
});

// ================================================================================================ the bench, porch, mailbox
await group('bench.chain', () => {
  const a = mk();
  a.hb.syncMiles(5 + 15); a.hb.goal('venue');           // a Road Crate (3 h) then a Boulevard Crate (4 h), both at T0
  ok(a.hb.s.slots.map((c) => `${c.crate}:${c.state}`).join() === 'road:unlocking,boulevard:sealed', `oldest first: ${a.hb.s.slots.map((c) => `${c.crate}:${c.state}`).join()}`);
  a.clock.t += 7.5 * HOUR;                               // away: nobody calls anything for 7.5 hours
  const ev = a.hb.checkin().filter((e) => e.type === 'ready');
  ok(ev.length === 2 && a.hb.s.slots.every((c) => c.state === 'ready'), `back after 7.5 h: the bench worked through both by itself (ready at ${a.hb.s.slots.map((c) => ((c.until - T0) / HOUR).toFixed(1) + ' h').join(' and ')})`);
  ok(a.hb.s.slots[1].until === T0 + 7 * HOUR, 'the second started when the first finished (3 h + 4 h)');
  const b = mk(); b.hb.syncMiles(5 + 15); b.hb.goal('venue');
  b.clock.t += 5 * HOUR; b.hb.checkin();
  ok(b.hb.s.slots[0].state === 'ready' && b.hb.s.slots[1].state === 'unlocking' && b.hb.s.slots[1].until === T0 + 7 * HOUR, `at 5 h: the Road Crate is ready and the Boulevard Crate unlocks from 3 h to 7 h (until ${((b.hb.s.slots[1].until - T0) / HOUR).toFixed(1)} h)`);
  b.clock.t += 30 * DAY; b.hb.checkin();
  ok(b.hb.s.slots.every((c) => c.state === 'ready'), 'a finished crate waits, ready, for a month (nothing expires)');
});

await group('porch.full', () => {
  const a = mk({ cash: 500 });
  a.hb.syncMiles(5 + 15 * 5);                             // 5 crates: 2 slots and 3 on the porch
  ok(a.hb.s.slots.length === 2 && a.hb.s.porch.length === 3 && !a.ev.some((e) => e.type === 'benchFull'), 'five drive crates: 2 slots, 3 on the porch');
  const serial = a.hb.s.serial;
  a.hb.syncMiles(5 + 15 * 5 + 40);                        // 40 more miles with no room
  ok(a.hb.s.serial === serial && a.hb.s.drive.pending === 15 && a.hb.s.drive.milesSeen === 5 + 115 && a.hb.s.mailbox.length === 0, `full: the cycle waits (nothing sealed, one crate's worth banked: ${a.hb.s.drive.pending} mi), every mile still seen (${a.hb.s.drive.milesSeen})`);
  const bf = a.ev.filter((e) => e.type === 'benchFull');
  ok(bf.length === 1 && bf[0].text === 'Bench full: your next crate waits for room', `the HUD line, once: "${bf[0]?.text}" (no countdown, no "losing")`);
  ok(a.w.c === 500 && a.w.adds.length === 0, 'cash unchanged by the house');
  a.clock.t += 4 * HOUR; a.hb.checkin(); const r = a.hb.s.slots.find((c) => c.state === 'ready'), serial2 = a.hb.s.serial;
  ok(a.hb.s.drive.pending === 15 && serial2 === serial + 2, 'coming home (2 Mara\'s Boxes opened) frees no slot: still waiting');
  a.hb.open(r.uid);
  ok(a.hb.s.serial === serial2 + 1 && a.hb.s.drive.pending === 0 && a.hb.s.drive.idx === 6, `room again: the waiting drive crate comes at once (cycle position ${a.hb.s.drive.idx})`);
});

await group('mailbox.neverLost', () => {
  const a = mk();
  a.hb.syncMiles(5 + 15 * 5);
  for (let i = 0; i < 12; i++) a.hb.goal('venue');
  a.hb.weekly(); a.hb.chase(4); a.hb.rung('lot57', 3);
  const m = a.hb.s.mailbox.map((c) => c.crate);
  ok(m.length === 12 + 1 + 1 + 3 && a.ev.filter((e) => e.type === 'crate' && e.where === 'mailbox').length === 17, `with slots and porch full every other crate lands in the mailbox (${m.length}: ${[...new Set(m)].join(', ')})`);
  a.clock.t += 90 * DAY; a.hb.checkin();
  ok(a.hb.s.mailbox.length + a.hb.s.porch.length + a.hb.s.slots.length === 17 + 5, `90 days later every one is still there (${a.hb.s.mailbox.length} in the mailbox, ${a.hb.s.porch.length} on the porch)`);
  const before = a.hb.s.mailbox.length; const r = a.hb.s.slots.find((c) => c.state === 'ready'); a.hb.open(r.uid);
  ok(a.hb.s.mailbox.length === before - 1 && a.hb.s.porch.length === 3, 'opening one moves the line up: porch to slot, mailbox to porch');
});

await group('maraBox.hold3', () => {
  const a = mk();
  ok(a.hb.maraHeld() === 1, `with the key: one waiting (${a.hb.maraHeld()})`);
  a.clock.t += 4 * HOUR; ok(a.hb.maraHeld() === 2, `4 h: 2`);
  a.clock.t += 4 * HOUR; ok(a.hb.maraHeld() === 3, `8 h: 3`);
  a.clock.t += 16 * HOUR; ok(a.hb.maraHeld() === 3, `24 h: still 3 (at most 3 wait)`);
  const ev = a.hb.checkin(), box = ev.find((e) => e.type === 'maraBox');
  ok(box?.draws.length === 3 && a.hb.maraHeld() === 0, `coming home opens all 3 at once (${box?.draws.length} draws), none left`);
  a.clock.t += 3.9 * HOUR; ok(a.hb.maraHeld() === 0, '3.9 h later: none yet');
  a.clock.t += 0.1 * HOUR; ok(a.hb.maraHeld() === 1, '4 h later: the next one');
  const b = mk(); b.clock.t += 12 * HOUR; b.hb.checkin(); b.clock.t += 4 * HOUR; b.hb.checkin(); b.clock.t += 4 * HOUR;
  ok(b.hb.maraHeld() === 1, `every 240 minutes, counted from when they last stopped piling up (${b.hb.maraHeld()})`);
});

// ================================================================================================ cards, the Counter, the Workbench, gems
await group('cards.levels', () => {
  const thr = { C: [1, 3, 7, 17, 37], R: [1, 3, 7, 15, 29], E: [1, 2, 5, 11, 25], L: [1, 2, 4, 8, 18] };
  for (const r of RAR) {
    const lv = thr[r].map((c) => H.levelOf(r, c)), below = thr[r].map((c) => H.levelOf(r, c - 1));
    ok(lv.join() === '1,2,3,4,5' && below.join() === '0,1,2,3,4' && H.maxCopies(r) === thr[r][4], `${r}: levels at ${thr[r].join(' / ')} copies (max ${H.maxCopies(r)}), cash ${D.levelCash[r].join(' / ')}`);
  }
  const s = mk().hb.s; for (const c of H.CARDS) { K.addCopies(s, c.id, 99, T0); s.cards[c.id].lvl = 5; }
  ok(H.style(s) === 1040 && H.maxStyle() === 1040, `every card at level 5: Style ${H.style(s)} (section 5.4: 1,040; Landmark needs ${D.levels[9].style})`);
  const copies = H.CARDS.reduce((a, c) => a + H.maxCopies(c.r), 0), cash = H.CARDS.reduce((a, c) => a + D.levelCash[c.r].reduce((x, y) => x + y, 0), 0);
  ok(copies === 2424 && cash === 96560, `Masterwork: ${copies.toLocaleString()} copies and ${cash.toLocaleString()} cash (section 5.4: 2,424 and 96,560)`);
  const a = mk({ cash: 100 }), id = cardsOf('E')[0].id;
  K.addCopies(a.hb.s, id, 1, T0);
  ok(!a.hb.levelUp(id), 'one copy: no level 2 (needs 1 more copy)');
  K.addCopies(a.hb.s, id, 1, T0);
  ok(!a.hb.levelUp(id) && a.w.c === 100, 'the copies, but 100 cash of 120: refused, nothing taken');
  a.w.c = 500;
  ok(a.hb.levelUp(id) && a.w.c === 380 && a.hb.s.cards[id].lvl === 2 && a.hb.style() === 8, `level 2 for 120 cash (${a.w.c} left), Style ${a.hb.style()}`);
});

await group('counter.onceEach', () => {
  const a = mk({ cash: 20000 }), gems0 = a.hb.gems.earned;
  const offs = a.hb.counterOffers();
  ok(offs.map((o) => `${o.rarity}:${o.copies}x${o.cash}${o.weekly ? 'w' : ''}`).join() === 'C:2x300,R:1x700,E:1x2500w,L:1x10000w', `today's offers: ${offs.map((o) => `${o.id} ${H.cardDef(o.card).name} (${o.copies} for ${o.cash})`).join('; ')}`);
  const b = mk({ seed: 999 });
  ok(JSON.stringify(b.hb.counterOffers()) === JSON.stringify(offs), 'the same offers for everyone (another save, another seed)');
  for (const o of offs) ok(a.hb.buyOffer(o.id), `bought ${o.id}`);
  ok(a.w.c === 20000 - 300 - 700 - 2500 - 10000 && a.hb.gems.earned === gems0, `cash only: ${20000 - a.w.c} cash taken, gems untouched (${a.hb.gems.earned})`);
  ok(offs.every((o) => !a.hb.buyOffer(o.id)), 'each offer buys once');
  a.clock.t += DAY; a.w.c = 20000;
  const d2 = a.hb.counterOffers();
  ok(d2[0].id !== offs[0].id && d2[2].id === offs[2].id && !d2[0].bought && d2[2].bought, `tomorrow: a new Common and Rare (${d2[0].id}), the same week's Epic, still bought (${d2[2].id})`);
  a.clock.t += 6 * DAY;
  const w2 = a.hb.counterOffers();
  ok(w2[2].id !== offs[2].id && !w2[2].bought && a.hb.buyOffer(w2[3].id), `next Monday: a new Epic and Legendary (${w2[2].id}, ${w2[3].id})`);
  const src = readFileSync(path.join(ROOT, 'src/game/house/counter.ts'), 'utf8');
  ok(!/from '\.\/gems'|spend\(|gems/.test(src.replace(/^\/\/.*$/gm, '')), 'counter.ts never touches gems (static)');
});

await group('workbench.parts', () => {
  const a = mk(), id = cardsOf('R')[0].id, other = cardsOf('R')[1].id;
  K.addCopies(a.hb.s, id, 1, T0); a.hb.s.parts = 100;
  ok(!a.hb.workbench(id) && a.hb.s.parts === 100, 'HL1: no Workbench yet (it opens at HL3)');
  a.hb.s.hl = 3;
  ok(a.hb.workbench(id) && a.hb.s.parts === 70 && a.hb.s.cards[id].copies === 2, `HL3: a chosen Rare copy for 30 Parts (${a.hb.s.parts} left, ${a.hb.s.cards[id].copies} copies)`);
  ok(!a.hb.workbench(other), 'only a card you have found');
  a.hb.s.parts = 29;
  ok(!a.hb.workbench(id) && a.hb.s.parts === 29, '29 Parts: refused, nothing taken');
  const g0 = a.hb.gems.earned; a.hb.s.parts = 600; const l = cardsOf('L')[0].id; K.addCopies(a.hb.s, l, 1, T0);
  ok(a.hb.workbench(l) && a.hb.s.parts === 0 && a.hb.gems.earned === g0, 'a Legendary copy for 600 Parts; Parts are never gems');
});

await group('gems.earnedFirst', () => {
  const g = G.freshGems(); G.earn(g, 100, 'weekly', T0); g.test = 200;
  ok(G.spend(g, 150, 'copy', T0, { bought: true }) && g.earned === 0 && g.test === 150, `150 from 100 earned + 200 test: earned first (earned ${g.earned}, test ${g.test})`);
  ok(g.ledger.map((e) => `${e.bucket}${e.delta}`).join() === 'earned100,earned-100,test-50', `the ledger: ${g.ledger.map((e) => `${e.bucket} ${e.delta}`).join(', ')}`);
  ok(!G.spend(g, 10, 'copy', T0, { bought: false }) && g.test === 150, 'where bought gems may not be spent, only earned gems count');
  ok(!G.spend(g, 151, 'copy', T0, { bought: true }) && g.test === 150, 'short: nothing taken');
  const a = mk(); a.hb.gems.earned = 2000; const L = cardsOf('L'); K.addCopies(a.hb.s, L[0].id, 1, T0); K.addCopies(a.hb.s, L[1].id, 1, T0);
  ok(a.hb.chooseCopy(L[0].id) && !a.hb.chooseCopy(L[1].id) && a.hb.gems.earned === 1400, `one Legendary chosen copy a day (${a.hb.gems.earned} gems left)`);
  a.clock.t += DAY; ok(a.hb.chooseCopy(L[1].id), 'and another tomorrow');
  const E = cardsOf('E')[0].id; ok(!a.hb.chooseCopy(E), 'only cards you have found');
  const u13 = mk({ age: 'under13' }); u13.hb.gems.earned = 100; u13.hb.gems.test = 500; const c = cardsOf('C')[0].id; K.addCopies(u13.hb.s, c, 1, T0);
  for (let i = 0; i < 12; i++) u13.hb.chooseCopy(c);
  ok(u13.hb.gems.earned === 0 && u13.hb.gems.test === 500, `under 13: earned gems only (10 copies bought, test gems untouched ${u13.hb.gems.test})`);
  const kor = mk({ sf: 'KOR' }); kor.hb.gems.earned = 100; K.addCopies(kor.hb.s, c, 1, T0);
  ok(!kor.hb.chooseCopy(c) && kor.hb.gems.earned === 100, 'Korea: no gem spending at all');
});

await group('gems.money', () => {
  ok(H.money(150) === '$1.50', `money(150) = "${H.money(150)}"`);
  ok(H.money(0) === '$0.00' && H.money(10) === '$0.10' && H.money(1000) === '$10.00' && H.money(123456) === '$1,234.56', `money(0, 10, 1000, 123456) = ${[0, 10, 1000, 123456].map(H.money).join(', ')}`);
  ok(H.priceText(150) === '150 gems ($1.50)' && H.priceText(1000) === '1,000 gems ($10.00)', `"${H.priceText(150)}", "${H.priceText(1000)}"`);
  ok(RAR.map((r) => H.priceText(H.copyPrice(r))).join(' / ') === '10 gems ($0.10) / 30 gems ($0.30) / 150 gems ($1.50) / 600 gems ($6.00)', `chosen copies: ${RAR.map((r) => H.priceText(H.copyPrice(r))).join(' / ')}`);
  ok(H.timePrice(1) === 1 && H.timePrice(HOUR) === 10 && H.timePrice(HOUR + 1) === 11 && H.timePrice(96 * HOUR) === 960, `paid time is linear, rounded up: 1 ms ${H.timePrice(1)}, 1 h ${H.timePrice(HOUR)}, 1 h + 1 ms ${H.timePrice(HOUR + 1)}, 96 h ${H.timePrice(96 * HOUR)}`);
  ok(/not money and have no cash value/.test(H.LICENCE), `the licence line: "${H.LICENCE}"`);
});

// ================================================================================================ the house
await group('gates.each', () => {
  const ready = () => {
    const a = mk({ cash: 30000, rungs: { lot57: 3, stoppage: 3 }, heat4: true }), s = a.hb.s;
    s.hl = 9; s.drive.milesSeen = 2500;
    for (const r of D.rooms) s.rooms[r.id] = 3;
    for (let i = 0; i < 26; i++) s.weeks[`2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + Math.floor(i / 12)).padStart(2, '0')}`] = { goals: 6, weekly: true, lived: true, chrome: false };
    for (const c of H.CARDS) { K.addCopies(s, c.id, 99, T0); s.cards[c.id].lvl = 5; }
    for (const c of H.CARDS.filter((x) => x.r === 'C').slice(0, 30)) s.cards[c.id].lvl = 3;    // Style 1,040 - 60 = 980
    return a;
  };
  const a = ready(), g = a.hb.gates(10);
  ok(Object.values(g).every(Boolean), `every Landmark gate met: ${Object.keys(g).join(', ')} (Style ${a.hb.style()})`);
  const knock = {
    cash: (a) => { a.w.c = 29999; }, style: (a) => { for (const c of H.CARDS.filter((x) => x.r === 'L')) a.hb.s.cards[c.id].lvl = 1; },
    miles: (a) => { a.hb.s.drive.milesSeen = 2499; }, venues: (a) => { a.hb.s.rungs.stoppage = 2; }, heat4: null,
    lived: (a) => { delete a.hb.s.weeks[Object.keys(a.hb.s.weeks)[0]]; }, decor: (a) => { delete a.hb.s.cards[H.CARDS.find((c) => c.fam === 'decor').id]; },
    rooms: (a) => { a.hb.s.rooms.showroom = 2; },
  };
  for (const [k, f] of Object.entries(knock)) {
    if (!f) continue;
    const b = ready(); f(b);
    const gg = b.hb.gates(10), off = Object.keys(gg).filter((x) => !gg[x]);
    const cash0 = b.w.c, built = b.hb.build({ kind: 'hl' });
    ok(off.join() === k && !built && b.w.c === cash0, `${k} alone blocks Landmark (gates off: ${off.join()}; build refused, cash kept)`);
  }
  const c = ready(); c.hb.s.hl = 6; c.hb.s.heat4 = false; const g7 = c.hb.gates(7);
  ok(!g7.heat4 && Object.entries(g7).filter(([x]) => x !== 'heat4').every(([, v]) => v), 'HL7 needs a Pursuit run to Heat 4 (heat4 alone off)');
  const d = ready(); const cash0 = d.w.c;
  ok(d.hb.build({ kind: 'hl' }) && d.w.c === cash0 - 30000 && d.hb.s.crews.some((x) => x.job?.kind === 'hl'), 'all met: the build starts and takes its 30,000');
  d.clock.t += 95 * HOUR; d.hb.checkin(); ok(d.hb.s.hl === 9, '95 h: still building (96 h)');
  d.clock.t += HOUR; const ev = d.hb.checkin();
  ok(d.hb.s.hl === 10 && ev.some((e) => e.type === 'level' && e.hl === 10) && d.hb.s.plaques.includes('landmark') && ev.some((e) => e.type === 'gems' && e.delta === 50), 'at 96 h: Landmark, its plaque and 50 gems');
  // rooms: tier 3 waits for the level above the one that opened the room
  const r = mk({ cash: 10000 });
  ok(r.hb.build({ kind: 'room', room: 'studio' }) && r.w.c === 9200, 'the studio\'s tier 2 for 800');
  ok(!r.hb.build({ kind: 'room', room: 'trophy' }), 'one crew, busy: no second build at HL1');
  r.clock.t += 2 * HOUR; r.hb.checkin();
  ok(r.hb.s.rooms.studio === 2 && !r.hb.build({ kind: 'room', room: 'studio' }), 'tier 2 done in 2 h; tier 3 needs HL2');
  r.hb.s.hl = 6; r.hb.checkin();
  ok(r.hb.s.crews.length === 2, 'a 2nd crew, free, at HL6');
});

await group('livedIn', () => {
  const a = mk();                                          // Monday T0
  for (let i = 0; i < 5; i++) a.hb.goal(i % 2 ? 'miles' : 'fast');
  ok(HS.livedCount(a.hb.s) === 0, '5 goals: not yet');
  a.hb.goal('miles');
  ok(HS.livedCount(a.hb.s) === 1 && a.ev.some((e) => e.type === 'lived' && e.by === 'goals'), '6 goals in a week: a lived-in week');
  const before = a.hb.s.serial;
  a.clock.t += 7 * DAY; a.hb.checkin();
  const chrome = a.ev.filter((e) => e.type === 'crate' && e.src === 'livedin');
  ok(chrome.length === 1 && chrome[0].crate === 'chrome' && a.hb.s.serial >= before + 1, 'Monday: the goals route brings one Chrome Crate');
  a.clock.t += DAY; a.hb.checkin();
  ok(a.ev.filter((e) => e.type === 'crate' && e.src === 'livedin').length === 1, 'and only one');
  const b = mk(); b.hb.goal('miles'); b.hb.weekly();
  ok(HS.livedCount(b.hb.s) === 1 && b.ev.some((e) => e.type === 'lived' && e.by === 'weekly'), 'the weekly challenge alone: a lived-in week');
  for (let i = 0; i < 6; i++) b.hb.goal('fast');
  b.clock.t += 7 * DAY; b.hb.checkin();
  ok(!b.ev.some((e) => e.type === 'crate' && e.src === 'livedin') && HS.livedCount(b.hb.s) === 1, 'the weekly route (even with 6 goals too): no Chrome Crate, one week');
  const c = mk(); for (let w = 0; w < 30; w++) { for (let i = 0; i < 6; i++) c.hb.goal('miles'); c.clock.t += 7 * DAY; }
  c.hb.checkin();
  ok(HS.livedCount(c.hb.s) === 30 && c.hb.gates(10).lived === true, `30 weeks of 6 goals: ${HS.livedCount(c.hb.s)} lived-in weeks; the Landmark gate (26) met`);
  const d = mk(); for (let w = 0; w < 25; w++) { d.hb.weekly(); d.clock.t += 7 * DAY; }
  ok(!d.hb.gates(10).lived, '25 weeks: the lived-in gate still shut (no way to buy a week)');
});

await group('season', () => {
  const a = mk({ points: 40 });                            // Season 0 starts at T0 (the epoch); 40 Road Points before the house
  a.hb.roadPoints(40); ok(a.hb.s.season.tier === 0, 'Road Points from before count nothing');
  a.hb.roadPoints(40 + 24.9); ok(a.hb.s.season.tier === 0, '24.9 points: tier 0');
  a.hb.roadPoints(40 + 75); ok(a.hb.s.season.tier === 3 && a.ev.filter((e) => e.type === 'gems' && e.src === 'season').length === 1, 'tier 3: 12 gems');
  a.hb.roadPoints(40 + 125); const c5 = a.ev.filter((e) => e.type === 'crate' && e.src === 'season');
  ok(a.hb.s.season.tier === 5 && c5.length === 1 && c5[0].crate === 'chrome', 'tier 5: a Chrome Crate');
  a.hb.roadPoints(40 + 125); a.hb.roadPoints(40 + 100);
  ok(a.ev.filter((e) => e.type === 'crate' && e.src === 'season').length === 1, 'rewards once');
  a.hb.roadPoints(40 + 2000);
  const gemsSeason = a.ev.filter((e) => e.type === 'gems' && e.src === 'season').reduce((s, e) => s + e.delta, 0), crates = a.ev.filter((e) => e.type === 'crate' && e.src === 'season').map((e) => e.crate);
  ok(a.hb.s.season.tier === 30 && gemsSeason === 120 && crates.join() === 'chrome,chrome,chrome,chrome,chrome,legend', `tier 30 at most: ${gemsSeason} gems, ${crates.join(', ')}`);
  a.clock.t += 28 * DAY; a.hb.roadPoints(40 + 2000 + 10);
  ok(a.hb.s.season.id === 1 && a.hb.s.season.tier === 0 && a.hb.s.season.rpAtStart === 40 + 2000, `a new season (${a.hb.s.season.id}) starts from the points at its start (${a.hb.s.season.rpAtStart})`);
  a.hb.roadPoints(40 + 2000 + 25); ok(a.hb.s.season.tier === 1, 'and climbs again');
  ok(H.seasonOf(new Date(2027, 0, 31, 23, 59).getTime()) === 0 && H.seasonOf(new Date(2027, 1, 1, 0, 1).getTime()) === 1, 'seasons are 28 local days from Monday 4 Jan 2027');
});

// ================================================================================================ policy
await group('policy.failClosed', () => {
  const paid = PO.PAID, ctx = (age, storefront, o = {}) => ({ age, storefront, ...o });
  ok(paid.every((f) => !PO.allowed(f, ctx('unknown', 'USA'))), 'unknown age, US storefront: nothing paid');
  for (const sf of ['AUS', 'CAN', 'NZL', 'XYZ', 'us', 'U$A', '', null, undefined, 42]) ok(paid.every((f) => !PO.allowed(f, ctx('adult', sf, { parentYes: true }))), `adult, storefront ${JSON.stringify(sf)}: nothing paid`);
  ok([...paid, 'spendEarned'].every((f) => !PO.allowed(f, ctx('adult', 'KOR'))) && PO.allowed('freeCrates', ctx('adult', 'KOR')), 'Korea: nothing paid, no gem spending; free crates and the house still on');
  ok(!PO.allowed('bogus', ctx('adult', 'USA')), 'a feature the table does not know: false');
  // the table (section 10.4) by storefront: packs, crates, time, chosen copies (for an adult with a parent's yes moot)
  const want = { USA: '1 1 1 all', GBR: '0 0 0 earned', DEU: '0 0 0 earned', NLD: '0 0 0 earned', FRA: '0 0 0 earned', NOR: '0 0 0 earned', BEL: '0 0 0 earned', BRA: '0 0 0 earned', JPN: '0 0 0 earned', KOR: '0 0 0 off', AUS: '0 0 0 earned', CAN: '0 0 0 earned', NZL: '0 0 0 earned', web: '0 0 0 earned' };
  const bad = [];
  for (const [sf, w] of Object.entries(want)) {
    const c = ctx('adult', sf === 'web' ? null : sf);
    const got = `${+PO.allowed('gemPacks', c)} ${+PO.allowed('gemCrates', c)} ${+PO.allowed('paidTime', c)} ${PO.allowed('spendBought', c) ? 'all' : PO.allowed('spendEarned', c) ? 'earned' : 'off'}`;
    if (got !== w) bad.push(`${sf}: ${got} (want ${w})`);
  }
  ok(!bad.length, `section 10.4 for an adult: ${Object.keys(want).length} storefronts match${bad.length ? ': ' + bad.join('; ') : ''}`);
  ok(PO.rowFor('BEL').key === 'BEL' && PO.rowFor('DEU').key === 'EU' && PO.rowFor('DEU').row.minorGemsOff === true, 'Belgium has its own row; Germany the EU row with euMinorGemsOff');
  // ages (section 10.2) in the US
  const us = (age, o) => paid.filter((f) => PO.allowed(f, ctx(age, 'USA', o))).join(',') || 'nothing';
  ok(us('under13') === 'nothing' && PO.allowed('spendEarned', ctx('under13', 'USA')), `under 13: ${us('under13')} paid; earned gems spend`);
  ok(us('teen') === 'spendBought' && us('teen', { parentYes: true }) === 'spendBought,gemPacks', `13 to 17: ${us('teen')}; with a parent's yes: ${us('teen', { parentYes: true })} (never crates or time)`);
  ok(us('adult') === 'spendBought,gemPacks,gemCrates,paidTime' && us('adult', { hideCrates: true }) === 'spendBought,gemPacks,paidTime', `18+: ${us('adult')}; with "Hide gem crates": ${us('adult', { hideCrates: true })}`);
  ok(PO.ageBandOf('ok') === 'teen' && PO.ageBandOf('unknown') === 'unknown' && PO.ageBandOf(undefined) === 'unknown' && PO.ageBandOf('under13') === 'under13', "migration: today's stored 'ok' reads as 'teen' until asked again");
  // the regional switch: a storefront change closes gem crates at once (with crates shipped, as slice 7 will)
  let sf = 'USA';
  const hb = new H.HouseBook(mem(), wallet(), () => T0, () => 'adult', () => sf, { live: H.ALL_LIVE, seed: 1 });
  ok(PAIDALL(hb).length === 0, `slice 1: HouseBook.allowed() is false for every paid feature, even for a US adult (${PAIDALL(hb).join() || 'none'})`);
  const saved = { ...D.shipped }; Object.assign(D.shipped, { gemCrates: true, gemPacks: true, paidTime: true, boughtGems: true });
  try {
    ok(hb.allowed('gemCrates') && hb.allowed('paidTime'), 'with crates shipped, a US adult may buy them');
    sf = 'BEL'; ok(!hb.allowed('gemCrates') && !hb.allowed('paidTime') && !hb.allowed('gemPacks'), 'the storefront becomes Belgium: gem crates, paid time and packs off at once');
    sf = 'USA'; const half = new H.HouseBook(mem(), wallet(), () => T0, () => 'adult', () => sf, { live: (c) => c.fam === 'decor', seed: 1 });
    ok(!half.allowed('gemCrates'), 'a gem crate stays off until every family in its pool is live (R12)');
    const def = new H.HouseBook(mem(), wallet(), () => T0, () => 'adult', () => 'USA', { seed: 1 });
    ok(!def.allowed('gemCrates'), "with data.json's live flags (nothing live in slice 1): off");
  } finally { Object.assign(D.shipped, saved); }
});
function PAIDALL(hb) { return PO.PAID.filter((f) => hb.allowed(f)); }

await group('policy.guardrails', () => {
  const T = T0;
  ok(PO.capFor('adult', {}, T) === 5000 && PO.capFor('teen', {}, T) === 1000 && PO.capFor('under13', {}, T) === 0 && PO.capFor('unknown', {}, T) === 0, 'caps: adult $50 per 30 days, teen $10, under 13 and unknown $0');
  let pr = PO.setCap('adult', {}, 20000, T);
  ok(PO.capFor('adult', pr, T + 71.9 * HOUR) === 5000 && PO.capFor('adult', pr, T + 72 * HOUR) === 20000, 'an adult raise to $200 lands only after 72 h');
  ok(PO.capFor('adult', PO.setCap('adult', {}, 99999, T), T + 100 * HOUR) === 20000, 'never above $200');
  pr = PO.setCap('adult', pr, 2000, T + HOUR);
  ok(PO.capFor('adult', pr, T + HOUR) === 2000 && PO.capFor('adult', pr, T + 100 * HOUR) === 2000, 'a cut lands at once and drops the pending raise');
  ok(PO.capFor('teen', PO.setCap('teen', {}, 5000, T), T) === 2000, 'a teen cap is $20 at most');
  const buys = [{ at: T - 40 * DAY, cents: 4999 }, { at: T - 2 * DAY, cents: 1999 }, { at: T - HOUR, cents: 999 }];
  ok(PO.spent30(buys, T) === 2998, `spent in 30 days: $${(PO.spent30(buys, T) / 100).toFixed(2)} (the 40-day-old pack left out)`);
  const base = { storefront: 'USA', prefs: {}, purchases: buys, now: T };
  ok(PO.whyNotPack({ ...base, age: 'adult', cents: 1999 }) === null, 'adult: $19.99 more fits under $50');
  ok(/Over your limit/.test(PO.whyNotPack({ ...base, age: 'adult', cents: 4999 }) ?? ''), `adult: $49.99 more does not ("${PO.whyNotPack({ ...base, age: 'adult', cents: 4999 })}")`);
  ok(/parent/.test(PO.whyNotPack({ ...base, age: 'teen', purchases: [], cents: 99 }) ?? '') && PO.whyNotPack({ ...base, age: 'teen', parentYes: true, purchases: [], cents: 999 }) === null && !!PO.whyNotPack({ ...base, age: 'teen', parentYes: true, purchases: [], cents: 1999 }), 'teen: a parent\'s yes needed, then $10 a month');
  ok(!!PO.whyNotPack({ ...base, age: 'under13', parentYes: true, purchases: [], cents: 99 }) && !!PO.whyNotPack({ ...base, age: 'adult', storefront: 'GBR', purchases: [], cents: 99 }), 'under 13, or outside the US: no packs');
  ok(!PO.pauseDue(buys.slice(1), T) && PO.pauseDue([...buys, { at: T - 60000, cents: 99 }, { at: T - 1000, cents: 99 }], T), 'the pause sheet after 3 purchases in 24 hours');
});

// ================================================================================================ Progress unchanged
await group('progress.unchanged', async () => {
  // one recorded week: drives at several speeds and tiers, goals, the all-three bonus, streak days, the weekly challenge,
  // the marketer job at Vega & Vinnie's, a Pursuit run to Heat 5. Cash and Road Points with and without the house.
  const MPH = 1 / P.MPS_TO_MPH, idle = { throttle: 1, brake: 0, steer: 0, handbrake: false };
  function play(withHouse) {
    const clock = { t: new Date(2027, 0, 4, 8, 0).getTime() }, w = wallet(1000), store = mem();
    const pr = new P.Progress(store, w, () => clock.t, ['rossini-gt']);
    let hb = null, off = () => {};
    if (withHouse) {
      hb = new H.HouseBook(store, wallet(0), () => clock.t, () => 'adult', () => 'USA', { live: H.ALL_LIVE, seed: 3 });
      const prof = { p: { homes: [], home: '', credits: 0 }, save() {} };
      off = H.attachHouse(pr, prof, hb);
    }
    const drive = (secs, mph, tier = 'easy', o = {}) => { const dt = 1 / 30; for (let t = 0; t < secs; t += dt) pr.tick(dt, { driving: true, tier, mps: mph * MPH, auto: o.auto, controls: { ...idle, steer: Math.floor(t) % 2 ? 0.1 : -0.1, throttle: 0.8 + 0.01 * (t % 5) } }); };
    for (let day = 0; day < 7; day++) {
      clock.t = new Date(2027, 0, 4 + day, 9, 0).getTime();
      if (day === 2) continue;                              // a missed day (the streak saver)
      drive(600, 70); drive(120, 160, 'extreme'); drive(60, 210, 'medium'); drive(30, 90, 'easy', { auto: true });
      pr.venueEnter(day % 2 ? 'stoppage' : 'lot57'); if (day === 1) pr.buyAccess('stoppage');
      pr.venueDid(day % 2 ? 'stoppage' : 'lot57', 'sit'); pr.venueDid('stoppage', 'talk');
      for (let k = 0; k < 40; k++) pr.venueTick(day % 2 ? 'stoppage' : 'lot57', 30, { active: true, social: k % 3 === 0 });
      for (let t = 0; t < 250; t += 1) pr.chase(t, t < 120 ? 4 : 5);
    }
    off();
    return { cash: w.c, points: pr.s.points, state: JSON.stringify(pr.s), hb };
  }
  const a = play(false), b = play(true);
  ok(a.cash === b.cash, `cash after a week: ${a.cash.toFixed(6)} without the house, ${b.cash.toFixed(6)} with it`);
  ok(a.points === b.points, `Road Points: ${a.points.toFixed(6)} and ${b.points.toFixed(6)}`);
  ok(a.state === b.state, 'the whole progress save is byte for byte the same');
  const hb = b.hb, kinds = {}; for (const list of [hb.s.slots, hb.s.porch, hb.s.mailbox]) for (const c of list) kinds[c.src] = (kinds[c.src] ?? 0) + 1;
  ok(hb.hasKey && hb.s.drive.idx > 0 && kinds.heat >= 1 && kinds.venue >= 1 && hb.gems.earned > 50 && hb.s.heat4, `meanwhile the house earned: crates ${JSON.stringify(kinds)} (drive cycle at ${hb.s.drive.idx}), ${hb.gems.earned} gems, season tier ${hb.s.season.tier}`);
  ok(kinds.heat === 6, `one Heat Crate a day at Heat 4+ (${kinds.heat} in 6 days of play, 250 steps a day)`);
  // the chase event fires before the Founders' Road early return, and only where Game calls chase (never for Auto-drive)
  const evs = []; const pr = new P.Progress(mem(), wallet(), () => T0); pr.on((e) => evs.push(e)); pr.chase(10, 2);
  ok(evs.length === 1 && evs[0].type === 'chase' && evs[0].heat === 2 && pr.s.hyper.chase === 0, 'progress.chase emits {type: chase, secs, heat} first, even when Founders\' Road ignores the step');
  const game = readFileSync(path.join(ROOT, 'src/game/Game.ts'), 'utf8');
  ok(/if \(!this\.autoDrive && !this\.attract && !\(IOS_APP \? adHooks\.run\.continued : false\)\) this\.progress\.chase\(/.test(game), 'Game.ts calls progress.chase only when not Auto-drive, not the attract drive and not an ad-continued run');
});

// ================================================================================================ migration and saves
await group('migrate.orangewood', async () => {
  const store = new Map(); globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const { ProfileBook } = await import('../src/game/profile.ts');
  const ls = globalThis.localStorage;
  const seed = (bought) => { store.clear(); const pb = new ProfileBook(); pb.p.credits = 500; pb.p.xp = 0; if (bought) { pb.p.homes = ['orangewood', 'old-towne']; pb.p.home = 'old-towne'; } pb.save(); return pb; };
  const attach = (miles = 50) => { const pb = new ProfileBook(); const pr = new P.Progress(ls, wallet(), () => T0); pr.s.miles = miles; const hb = new H.HouseBook(ls, wallet(), () => T0, () => 'adult', () => 'USA', { live: H.ALL_LIVE, seed: 5 }); const off = H.attachHouse(pr, pb, hb); off(); return { pb, hb }; };
  // a buyer: 8,000 back once and the First Tenant plaque; Orangewood stays theirs, so the garage slots don't move
  seed(true); const slots0 = new ProfileBook().slots;
  const a = attach();
  ok(a.pb.p.credits === 8500 && a.pb.p.orangewoodRefund === true && a.hb.s.migrated.homes === 'done' && a.hb.s.plaques.includes('first-tenant') && a.pb.slots === slots0, `a buyer: 500 + 8,000 = ${a.pb.p.credits} cash, the plaque, Orangewood kept (garage slots ${slots0} -> ${a.pb.slots})`);
  ok(attach().pb.p.credits === 8500, 'loaded again: no second refund');
  ok(a.pb.sellHome('orangewood') !== null && a.pb.p.homes.includes('orangewood') && a.pb.sellHome('old-towne') === null, `Orangewood is not sold now ("${new ProfileBook().sellHome('orangewood')}"); the other homes still are`);
  // a crash after each write: replay from the store as it stood after write k
  seed(true);
  const writes = []; const real = ls.setItem; ls.setItem = (k, v) => { real(k, v); if (k === 'tsu.profile' || k === 'tsu.house') writes.push({ k, v: v.includes('"homes":"pending"') ? 'pending' : JSON.parse(v).migrated?.homes ?? (JSON.parse(v).orangewoodRefund ? 'profile+refund' : 'profile'), snap: new Map(store) }); };
  attach(); ls.setItem = real;
  const marks = writes.map((x) => `${x.k.slice(4)}:${x.v}`);
  const w1 = writes.findIndex((x) => x.v === 'pending'), w2 = writes.findIndex((x) => x.v === 'profile+refund'), w3 = writes.findIndex((x, i) => i > w2 && x.v === 'done');
  ok(w1 >= 0 && w2 > w1 && w3 > w2, `the three writes in order: house pending (#${w1}), profile with credits and the flag (#${w2}), house done (#${w3}) of ${marks.length}`);
  const results = writes.map((x, i) => { store.clear(); for (const [k, v] of x.snap) store.set(k, v); const r = attach(); const r2 = attach(); return `${i}:${r2.pb.p.credits}${r2.hb.s.plaques.includes('first-tenant') ? 'P' : ''}${r.hb.s.migrated.homes === 'done' ? '' : '!'}`; });
  ok(results.every((r) => /:8500P$/.test(r)), `a crash after any of the ${writes.length} writes, then two loads: paid exactly once every time (${results.join(' ')})`);
  // a lost or cleared house save after the refund: never paid again
  seed(true); attach(); store.delete('tsu.house'); store.delete('tsu.gems');
  const again = attach();
  ok(again.pb.p.credits === 8500 && again.hb.s.plaques.includes('first-tenant'), `the house save cleared after the refund: still ${again.pb.p.credits} (the profile's flag), plaque restored`);
  // never bought: Orangewood comes with the key; same one slot a buyer had; clearing the house save pays nothing
  seed(false); const s0 = new ProfileBook().slots; const b = attach();
  ok(b.pb.p.homes.includes('orangewood') && b.pb.p.orangewoodGranted === true && b.pb.p.credits === 500 && b.pb.slots === s0 + 1, `never bought: Orangewood added (slots ${s0} -> ${b.pb.slots}), no cash`);
  store.delete('tsu.house'); const b2 = attach();
  ok(b2.pb.p.credits === 500 && !b2.hb.s.plaques.includes('first-tenant'), 'a cleared house save is not mistaken for a buyer');
  // before the key: nothing happens to the profile
  seed(true); const c = attach(2);
  ok(c.pb.p.credits === 500 && c.hb.s.migrated.homes === 'no' && !c.hb.hasKey, 'under 5 active miles: no key, the refund waits for it');
  delete globalThis.localStorage;
});

await group('migrate.v73', async () => {
  // the saves the published build (v73) writes, as it writes them: a profile that bought Orangewood, a progress save with
  // 250 active miles, 300 Road Points, Diamond Boulevard at Regular and a Heat 5 run, and the store's age answer ('ok')
  const store = new Map(); globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const ls = globalThis.localStorage;
  const { ProfileBook } = await import('../src/game/profile.ts');
  const pb0 = new ProfileBook(); pb0.p.credits = 1234; pb0.p.homes = ['orangewood']; pb0.p.home = 'orangewood'; pb0.save();
  const pass = (rung, secs) => ({ visits: 9, first: T0 - 40 * DAY, stamps: ['visit', 'sit'], spots: [], seconds: secs, rung });
  ls.setItem('tsu.progress', JSON.stringify({ v: 1, miles: 250, points: 300, venuePts: { day: '', n: 0 }, marketer: { day: '', cash: 0 }, announced: ['rossini-gt', 'rossini-brio', 'rossini-corsa'], unseen: [], hyper: { earnedAt: null, chase: 31 }, passport: { lot57: pass(2, 4000), stoppage: pass(1, 300) }, access: [], cosmetics: [], daily: { day: '', goals: [], bonus: false, fastToday: 0, milesToday: 0 }, streak: { count: 3, best: 5, last: '', saverWeek: '' }, weekly: null, firstSeen: T0 - 60 * DAY }));
  ls.setItem('ocu.store.age', JSON.stringify({ ok13: true, at: T0 - 30 * DAY }));
  const keys0 = [...store.keys()].sort().join(), prog0 = ls.getItem('tsu.progress');
  // the next build loads them and attaches the house
  const pb = new ProfileBook(), pr = new P.Progress(ls, wallet(), () => T0, pb.p.vehicles);
  const stored = JSON.parse(ls.getItem('ocu.store.age')).ok13 ? 'ok' : 'under13', band = PO.ageBandOf(stored);
  const hb = new H.HouseBook(ls, wallet(), () => T0, () => band, () => 'USA', { live: H.ALL_LIVE });
  const ev = []; hb.on((e) => ev.push(e));
  const off = H.attachHouse(pr, pb, hb); off();
  const held = [...hb.s.slots, ...hb.s.porch, ...hb.s.mailbox].map((c) => `${c.crate}:${c.src}`);
  ok(hb.hasKey && held.join() === 'legend:welcome' && hb.s.drive.idx === 0 && hb.s.drive.milesSeen === 250, `the key at once; one Legend Crate (${held.join()}); no crate for the 250 past miles`);
  ok(hb.gems.earned === 50 && hb.s.rungs.lot57 === 2 && hb.s.rungs.stoppage === 1 && hb.s.heat4, `50 housewarming gems only; the rungs (Diamond Boulevard ${hb.s.rungs.lot57}, Vega & Vinnie's ${hb.s.rungs.stoppage}) and the Heat run count as gates, not paid again`);
  ok(pb.p.credits === 1234 + 8000 && pb.p.homes.includes('orangewood') && hb.s.plaques.includes('first-tenant') && hb.s.migrated.homes === 'done', `Orangewood's buyer: ${pb.p.credits} cash (1,234 + 8,000), the First Tenant plaque, the home kept`);
  ok(hb.s.season.rpAtStart === 300 && hb.s.season.tier === 0, 'the Season Road starts at the 300 Road Points already earned');
  ok(band === 'teen' && !PO.allowed('gemCrates', { age: band, storefront: 'USA' }) && !PO.allowed('paidTime', { age: band, storefront: 'USA' }), "the stored 'ok' (13 or over) reads as 13 to 17 until asked again: no gem crates, no paid time");
  ok(ls.getItem('tsu.progress') === prog0 && [...store.keys()].sort().join() === [...new Set([...keys0.split(','), 'tsu.gems', 'tsu.house'])].sort().join(), `the progress save untouched; the house adds only tsu.house and tsu.gems (${[...store.keys()].sort().join(', ')})`);
  ok(new H.HouseBook(ls, wallet(), () => T0 + DAY, () => band, () => 'USA', { live: H.ALL_LIVE }).hasKey && new ProfileBook().p.credits === 9234, 'loaded again the next day: the same house, no second refund');
  delete globalThis.localStorage;
});

await group('migrate.key', () => {
  const MPH = 1 / P.MPS_TO_MPH, idle = { throttle: 1, brake: 0, steer: 0, handbrake: false };
  const setup = (miles = 0, points = 0) => {
    const clock = { t: T0 }, store = mem(), pr = new P.Progress(store, wallet(), () => clock.t);
    pr.s.miles = miles; pr.s.points = points;
    const hb = new H.HouseBook(store, wallet(), () => clock.t, () => 'adult', () => 'USA', { live: H.ALL_LIVE, seed: 9 });
    const ev = []; hb.on((e) => ev.push(e));
    const off = H.attachHouse(pr, { p: { homes: [], home: '', credits: 0 }, save() {} }, hb);
    const drive = (secs, mph, o = {}) => { const dt = 1 / 30; for (let t = 0; t < secs; t += dt) pr.tick(dt, { driving: true, tier: 'free', mps: mph * MPH, auto: o.auto, controls: o.auto ? idle : { ...idle, steer: Math.floor(t) % 2 ? 0.1 : -0.1, throttle: 0.8 + 0.01 * (t % 5) } }); };
    return { pr, hb, ev, drive, off, clock };
  };
  const a = setup();
  a.drive(600, 60, { auto: true });
  ok(!a.hb.hasKey && a.pr.s.miles === 0, `10 minutes of Auto-drive at 60 mph: no key (${a.pr.s.miles} active miles)`);
  a.drive(4 * 60, 60);
  ok(!a.hb.hasKey, `4 active miles: no key yet (${a.pr.s.miles.toFixed(2)})`);
  a.drive(70, 60);
  ok(a.hb.hasKey && a.ev.filter((e) => e.type === 'key').length === 1 && a.hb.gems.earned === 50, `at 5 active miles (${a.pr.s.miles.toFixed(2)}): the key, once, and 50 housewarming gems`);
  ok(a.hb.s.drive.idx === 0 && a.hb.s.slots.length === 0, 'miles before the key earn no crate');
  a.drive(15 * 60 + 10, 60);
  ok(a.hb.s.drive.idx === 1 && a.hb.s.slots[0]?.crate === 'road', `15 active miles after the key: the first drive crate (${a.hb.s.slots[0]?.crate})`);
  a.off();
  // a player who already drove: the key on first load, no crates for past miles, the welcome Legend Crate at 100+
  const b = setup(250, 300);
  const kinds = [...b.hb.s.slots, ...b.hb.s.porch, ...b.hb.s.mailbox].map((c) => `${c.crate}:${c.src}`);
  ok(b.hb.hasKey && kinds.join() === 'legend:welcome' && b.hb.s.drive.milesSeen === 250 && b.hb.s.drive.idx === 0, `250 past miles: the key at once, one Legend Crate (${kinds.join()}), no drive crates for past miles`);
  ok(b.hb.s.season.rpAtStart === 300, 'the Season Road starts from the Road Points at migration');
  const c = setup(60); ok(c.hb.hasKey && c.hb.s.slots.length + c.hb.s.mailbox.length === 0, '60 past miles: the key, no welcome crate (under 100)');
  // a progress-only paid car earns at the capped speed: the house reads progress's miles, nothing else
  const d = setup(5); const m0 = d.pr.s.miles; const dt = 1 / 30;
  for (let t = 0; t < 600; t += dt) d.pr.tick(dt, { driving: true, tier: 'free', mps: 120, paid: 60, controls: { ...idle, steer: Math.floor(t) % 2 ? 0.1 : -0.1, throttle: 0.9 } });
  ok(Math.abs((d.pr.s.miles - m0) - 600 * 60 / 1609.344) < 0.05 && d.hb.s.drive.milesSeen === d.pr.s.miles, `a car driven at 120 m/s and paid at 60 counts ${(d.pr.s.miles - m0).toFixed(2)} miles for crates (the cap's distance)`);
});

const canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))) : v));
await group('save.roundtrip', () => {
  const a = mk({ cash: 50000, rungs: { lot57: 2 } });
  a.hb.syncMiles(5 + 15 * 9); for (let i = 0; i < 4; i++) a.hb.goal('venue'); a.hb.weekly(); a.hb.chase(5);
  a.clock.t += 9 * HOUR; a.hb.checkin(); a.hb.open(a.hb.s.slots.find((c) => c.state === 'ready').uid);
  a.hb.build({ kind: 'room', room: 'studio' }); a.hb.buyOffer(a.hb.counterOffers()[0].id); a.hb.ackOdds('showroom');
  a.hb.s.placed['studio.1'] = Object.keys(a.hb.s.cards)[0];
  a.hb.save();
  const b = new H.HouseBook(a.store, wallet(), () => a.clock.t, () => 'adult', () => 'USA', { live: H.ALL_LIVE, seed: 123 });
  ok(canon(b.s) === canon(a.hb.s) && canon(b.gems) === canon(a.hb.gems), `saved and loaded: the same house (${JSON.stringify(a.hb.s).length.toLocaleString()} bytes; ${a.hb.s.slots.length + a.hb.s.porch.length + a.hb.s.mailbox.length} crates held, ${Object.keys(a.hb.s.cards).length} cards) and gems (${a.hb.gems.ledger.length} ledger lines)`);
  ok(!b.readonly && b.s.seed === a.hb.s.seed, 'the seed is the save\'s, not the new constructor\'s');
  // damaged saves load without throwing and without inventing anything
  for (const bad of ['{', '[]', '{"v":1,"slots":[{"crate":"nope"}],"cards":{"x":{"copies":5}},"hl":99,"parts":-4,"pending":{"a":9}}']) {
    const st = mem(); st.setItem('tsu.house', bad); st.setItem('tsu.gems', bad);
    const h = new H.HouseBook(st, wallet(), () => T0, () => 'adult', () => 'USA', { seed: 4 });
    ok(h.s.slots.length === 0 && Object.keys(h.s.cards).length === 0 && h.s.hl <= 10 && h.s.parts === 0 && Object.keys(h.s.pending).length === 0 && h.gems.earned === 0, `a damaged save (${bad.slice(0, 30)}...) loads clean`);
  }
  // pending is rebuilt from the crates themselves
  const st = mem(); const raw = JSON.parse(a.store.getItem('tsu.house')); raw.pending = { [H.CARDS[0].id]: 99 }; st.setItem('tsu.house', JSON.stringify(raw));
  const c = new H.HouseBook(st, wallet(), () => T0, () => 'adult', () => 'USA', { seed: 4 });
  ok(canon(c.s.pending) === canon(a.hb.s.pending), 'a tampered pending count is rebuilt from the held crates');
});

await group('save.futureReadonly', () => {
  const st = mem(); const v2 = JSON.stringify({ v: 2, seed: 5, keyAt: T0, hl: 4, migrated: { homes: 'done', welcome: true }, newField: [1, 2, 3] });
  st.setItem('tsu.house', v2);
  const h = new H.HouseBook(st, wallet(100), () => T0 + DAY, () => 'adult', () => 'USA', { seed: 4 });
  h.syncMiles(500); h.goal('venue'); h.weekly(); h.chase(5); h.checkin(); h.levelUp('x'); h.build({ kind: 'hl' }); h.save();
  ok(h.readonly && h.s.hl === 4 && st.getItem('tsu.house') === v2 && st.getItem('tsu.gems') === null, 'a v2 save: read (HL4) but never written, whatever is called');
  const g = mem(); g.setItem('tsu.gems', JSON.stringify({ v: 3, earned: 10 }));
  const h2 = new H.HouseBook(g, wallet(), () => T0, () => 'adult', () => 'USA', { seed: 4 });
  ok(h2.readonly, 'a newer gem save makes the whole house read-only too');
});

// ================================================================================================ data and the sim
await group('data', () => {
  ok(H.CARDS.length === 80 && RAR.map((r) => cardsOf(r).length).join() === '32,24,16,8' && H.CARDS.filter((c) => c.fam === 'decor').length === 40, '80 cards: 32 Common, 24 Rare, 16 Epic, 8 Legendary; 40 decor');
  ok(new Set(H.CARDS.map((c) => c.id)).size === 80 && new Set(H.CARDS.map((c) => c.name)).size === 80, 'ids and names unique');
  ok(H.CARDS.every((c, i) => c.col === D.collections[Math.floor(i / 10)].id && c.fam === D.perCollection[i % 10][0] && c.r === D.perCollection[i % 10][1]), 'every collection: decor C C R R L, outfit C E, poster E, emote C, frame R');
  ok(H.CARDS.filter((c) => c.r === 'L').every((c) => c.fam === 'decor' && !!c.feature), "each collection's Legendary is a house feature");
  ok(H.CARDS.every((c) => c.art === 'build') && Object.values(D.families).filter((f) => typeof f === 'object').every((f) => f.live === false) && H.CARDS.filter((c) => H.liveFromData(c)).length === 0, 'slice 1: no art ready, no family live, so nothing is in any shipped pool');
  const names = new Set(), walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === 'name' && typeof x === 'string') names.add(x.toLowerCase()); else walk(x); } };
  for (const f of ['catalog.json', 'cosmetics.json']) walk(JSON.parse(readFileSync(path.join(ROOT, 'src/store', f), 'utf8')));
  const clash = H.CARDS.filter((c) => names.has(c.name.toLowerCase()));
  ok(names.size > 20 && clash.length === 0, `no card shares a name with any of the ${names.size} store items (catalog.json, cosmetics.json): ${clash.map((c) => c.name).join(', ') || 'none'}`);
  const prof = readFileSync(path.join(ROOT, 'src/game/profile.ts'), 'utf8');
  const shared = H.CARDS.filter((c) => prof.includes(`name: '${c.name}'`)).map((c) => c.name);
  console.log(`    note for the reviewer: card names also used elsewhere in the game: ${shared.join(', ') || 'none'} (profile.ts achievements; not a store item)`);
  const RD = D.rooms; ok(RD.reduce((a, r) => a + r.t2.cash + r.t3.cash, 0) === 50400 && D.levels.reduce((a, l) => a + (l.cash ?? 0), 0) === 77000 && D.levels.reduce((a, l) => a + (l.mins ?? 0), 0) / 60 === 296.5, 'house cash 77,000 + rooms 50,400 = 127,400; builds 296.5 h (section 4.3, 4.4)');
  ok(RD.reduce((a, r) => a + r.decor[2], 0) === 54, 'decor spots at tier 3: 54 (section 4.4)');
  ok(D.packs.map((p) => p.id).join() === 'com.topspeedoc.ultra.gems.100,com.topspeedoc.ultra.gems.200,com.topspeedoc.ultra.gems.500,com.topspeedoc.ultra.gems.1000,com.topspeedoc.ultra.gems.2000,com.topspeedoc.ultra.gems.5000', 'the six pack ids (section 7.3)');
  // what the sim assumes about progress.ts (data.json progress) is what progress.ts does
  const src = readFileSync(path.join(ROOT, 'src/game/progress.ts'), 'utf8');
  const variants = (name) => [...(new RegExp(`const ${name} = \\[([^\\]]*)\\]`).exec(src)?.[1] ?? '').matchAll(/n: (\d+), cash: (\d+)/g)].map((m) => [+m[1], +m[2]]);
  const weekly = [...src.matchAll(/kind: '(\w+)' as const, target: (\d+), cash: (\d+), points: (\d+)/g)].map((m) => [m[1] === 'venuemin' ? 'venue' : m[1], +m[2], +m[3], +m[4]]);
  const venue = [...(/const VENUE_VARIANTS = \[([^\]]*)\]/.exec(src)?.[1] ?? '').matchAll(/cash: (\d+)/g)].map((m) => +m[1]);
  const pg = D.progress, mirror = {
    drive: JSON.stringify(variants('DRIVE_VARIANTS')) === JSON.stringify(pg.goals.drive), fast: JSON.stringify(variants('FAST_VARIANTS')) === JSON.stringify(pg.goals.fast),
    venue: JSON.stringify(venue) === JSON.stringify(pg.goals.venue), allThree: P.ALL_THREE_BONUS === pg.goals.allThree, streak: P.STREAK_BONUS.perDay === pg.goals.streakPerDay && P.STREAK_BONUS.maxDays === pg.goals.streakMax,
    weekly: JSON.stringify(weekly) === JSON.stringify(pg.weekly.map((w) => [w.kind, w.target, w.cash, w.rp])), membership: P.MEMBERSHIPS.stoppage.price === pg.vvMembership,
    venuePoints: P.VENUE_POINTS.perMinute === pg.venuePoints.perMinute && P.VENUE_POINTS.perDay === pg.venuePoints.perDay, marketerCap: P.MARKETER.perDay === pg.marketer.perDay, goalPoints: P.GOAL_POINTS === pg.goalPoints,
    rungs: P.REGULAR_SECS === D.venue.regularMin * 60 && P.LEGEND_SECS === D.venue.legendMin * 60, key: P.ACTIVE.minMph === 40,
    marketerRate: pg.marketer.perMinute >= P.MARKETER.perMinute && pg.marketer.perMinute <= P.MARKETER.socialPerMinute, rpPerMile: pg.roadPointsPerMile >= 1 && pg.roadPointsPerMile <= 1.5,
  };
  ok(Object.values(mirror).every(Boolean), `data.json's copy of progress.ts matches it: ${Object.entries(mirror).map(([k, v]) => `${k} ${v ? 'ok' : 'DIFFERS'}`).join(', ')}`);
});

await group('rng.same', async () => {
  const sim = await import('./house-sim.mjs');
  const same = [1, 42, 5000, 0xdeadbeef].every((sd) => { const a = H.rng(sd), b = sim.rng(sd); for (let i = 0; i < 1000; i++) if (a() !== b()) return false; return true; });
  ok(same, "rng.ts's generator is the simulator's, number for number (4 seeds x 1,000)");
  ok(RAR.every((r, i) => H.pickRarity({ C: 25, R: 25, E: 25, L: 25 }, i * 0.25 + 0.01) === sim.pickRarity({ C: 25, R: 25, E: 25, L: 25 }, i * 0.25 + 0.01)), 'and pickRarity walks the table the same way');
  ok(JSON.stringify(sim.CFG.chests) === JSON.stringify(D.crates) && sim.buildCards().map((c) => c.id).join() === H.CARDS.map((c) => c.id).join(), 'the sim reads the same crate tables and cards as the game');
});

await group('engine.freePath', async () => {
  if (QUICK) { console.log('    (skipped: --quick)'); return; }
  // the simulator's "regular, free" player played through HouseBook itself (tests/house-engine.mjs), 20 seeds, against the
  // simulator's own model of the same player (40 runs), at the mid cash case (14 a mile)
  const { runEngine } = await import('./house-engine.mjs');
  const sim = await import('./house-sim.mjs');
  const q = (xs, p) => { const a = xs.filter((x) => x != null).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : null; };
  const out = []; for (let seed = 1; seed <= 20; seed++) out.push(runEngine(H, { seed, weeks: 80 }));
  const lm = out.map((r) => r.landmark), mw = out.map((r) => r.masterwork);
  const row = sim.runRow(sim.ARCHETYPES.find((a) => a.id === 'regular, free'), 'mid', 40);
  const simLm = row.lm + 1, simP90 = row.lmP90 + 1, simMw = row.mw == null ? null : row.mw + 1;
  console.log(`    shipped code (20 seeds): Landmark week min ${q(lm, 0)}, median ${q(lm, 0.5)}, p90 ${q(lm, 0.9)}; Masterwork median ${q(mw, 0.5) ?? '>80'}`);
  console.log(`    simulator (40 runs):     Landmark week min ${row.lmMin + 1}, median ${simLm}, p90 ${simP90}; Masterwork median ${simMw ?? '>160'}`);
  console.log(`    shipped code, medians: cash ${Math.round(q(out.map((r) => r.cashWeek), 0.5))} a week of play; ${q(out.map((r) => r.gems), 0.5)} free gems; ${q(out.map((r) => r.opened), 0.5)} crates and boxes opened; ${Math.round(q(out.map((r) => r.waitMiles), 0.5))} miles waited with the bench full`);
  ok(lm.every((w) => w != null) && q(lm, 0.9) <= 52 && q(lm, 0) >= 26, `the free path in the shipped code: Landmark within 52 weeks at p90 (${q(lm, 0.9)}) and never before week 26 (earliest ${q(lm, 0)})`);
  ok(Math.abs(q(lm, 0.5) - simLm) <= 3, `the shipped code and the simulator agree within 3 weeks (medians ${q(lm, 0.5)} and ${simLm})`);
  ok(out.every((r) => r.cashWrites.length > 0 && r.cashWrites.every((x) => x < 0)), `every cash write the house made was a spend (${out.reduce((a, r) => a + r.cashWrites.length, 0).toLocaleString()} writes)`);
});

await group('sim.check', () => {
  if (QUICK) { console.log('    (skipped: --quick)'); return; }
  const t0 = Date.now();
  let out = '', code = 0;
  try { out = execFileSync(process.execPath, [path.join(ROOT, 'tests/house-sim.mjs'), '--check'], { encoding: 'utf8', timeout: 600000 }); } catch (e) { out = String(e.stdout ?? '') + String(e.stderr ?? ''); code = e.status ?? 1; }
  console.log(out.replace(/\s+$/, '').split('\n').map((l) => '    ' + l.trim()).join('\n'));
  ok(code === 0 && /^PASS/m.test(out), `node tests/house-sim.mjs --check exits ${code} in ${((Date.now() - t0) / 1000).toFixed(0)} s, with the numbers from data.json`);
});

console.log(`\n${n - fails} of ${n} checks passed`);
process.exit(fails ? 1 : 0);

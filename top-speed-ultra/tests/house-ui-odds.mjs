// The house's odds sheet (slice 3, src/ui/house/oddsView.ts) against the simulator (tests/house-sim.mjs), the file
// PROJECT_OC_HOUSE.md section 6.3's table comes from. No browser:
//   node --experimental-strip-types --no-warnings tests/house-ui-odds.mjs
// 1. The full pool (all 80 cards live, the sim's own pool): for every crate in data.json, the view-model's numbers,
//    printed the sim's way (oddsView.simLines), equal `node tests/house-sim.mjs --odds` line for line, byte for byte.
// 2. The same for two smaller live pools (slice 3's decor and posters only; and one with no Legendary at all): the sim
//    is run on a copy of data.json holding just that pool (in a temporary folder; the real file is never touched), so
//    "the same pool" means the same cards on both sides.
// 3. The player's own odds (the Your odds tab): every row's per-card chances plus Spare Parts sum to the row's 100%;
//    a maxed card is gone; roll-down only (a Common draw never gives a Rare); the Legend Crate's last draw goes to the
//    Legendaries you lack; pity counters.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { oddsView, simLines } from '../src/ui/house/oddsView.ts';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DATA = JSON.parse(readFileSync(path.join(ROOT, 'src/game/house/data.json'), 'utf8'));
let fails = 0, n = 0;
const ok = (c, msg) => { n++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${msg}`); if (!c) fails++; };
const RAR = ['C', 'R', 'E', 'L'];

/** a crate as the screens build it from data.json (src/ui/house/catalog.ts does the same) */
const crateOf = (id, D = DATA) => {
  const c = D.crates[id];
  return { id, name: c.name, mins: c.mins, draws: c.draws, families: c.pool === 'boulevard' ? D.boulevardFamilies : null, newLegend: !!c.newLegend, paid: c.paid };
};
const poolOf = (cards) => cards.map((c) => ({ id: c.id, name: c.name, r: c.r, fam: c.fam }));
/** the view-model's lines for every crate in data.json's order, under the sim's header */
const ours = (D, pool) => Object.keys(D.crates).flatMap((id) => simLines(oddsView(crateOf(id, D), pool, { prices: D.directGems })));
/** run the sim's --odds on a data.json, from a temporary copy of the game's layout when it isn't the real one */
function simOdds(D) {
  if (D === DATA) return execFileSync(process.execPath, [path.join(ROOT, 'tests/house-sim.mjs'), '--odds'], { encoding: 'utf8' });
  const dir = mkdtempSync(path.join(tmpdir(), 'house-ui-odds-'));
  try {
    mkdirSync(path.join(dir, 'tests')); mkdirSync(path.join(dir, 'src/game/house'), { recursive: true });
    copyFileSync(path.join(ROOT, 'tests/house-sim.mjs'), path.join(dir, 'tests/house-sim.mjs'));
    writeFileSync(path.join(dir, 'src/game/house/data.json'), JSON.stringify(D));
    return execFileSync(process.execPath, [path.join(dir, 'tests/house-sim.mjs'), '--odds'], { encoding: 'utf8' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
function same(label, D, pool) {
  const sim = simOdds(D).trimEnd().split('\n').slice(2);       // the sim's two header lines are its own
  const mine = ours(D, pool);
  const diff = sim.findIndex((l, i) => l !== mine[i]);
  ok(sim.length === mine.length && diff < 0, `${label}: ${mine.length} lines identical to house-sim.mjs --odds${diff >= 0 ? `\n      sim:  ${sim[diff]}\n      ours: ${mine[diff]}` : ''}`);
  return sim;
}

console.log('the odds table against the simulator');
const simFull = same('all 80 cards live', DATA, poolOf(DATA.cards));
ok(simFull.some((l) => l.startsWith('| Road Crate | 4 | 75% | 22% | 2.6% | 0.4% | 2.34% / 0.92% / 0.163% / 0.050% | 11.5% | 1.6% |')), 'the Road Crate row reads as PROJECT_OC_HOUSE.md section 6.3 prints it');
const slice3 = DATA.cards.filter((c) => c.fam === 'decor' || c.fam === 'poster');
same(`slice 3's live pool (decor and posters: ${slice3.length} cards)`, { ...DATA, cards: slice3 }, poolOf(slice3));
const noLeg = DATA.cards.filter((c) => c.r !== 'L');
same(`no Legendary live (${noLeg.length} cards)`, { ...DATA, cards: noLeg }, poolOf(noLeg));

console.log('the player\'s own odds');
const pool = poolOf(DATA.cards).map((c) => ({ ...c, held: 0, pending: 0, max: 1 + DATA.levelCopies[c.r].reduce((a, b) => a + b, 0) }));
const sums = (v) => v.rows.map((_, gi) => v.cards.reduce((s, c) => s + c.perDraw[gi], 0) + v.partsRow[gi]);
for (const id of Object.keys(DATA.crates)) {
  const v = oddsView(crateOf(id), pool);
  const s = sums(v);
  ok(s.every((x) => Math.abs(x - 100) < 1e-9), `${id}: each draw's card chances sum to 100% on a fresh book`);
}
// every Common maxed, every Legendary but one held: the Road Crate's Common draws give Spare Parts, its Legendary
// draws all land on the one card left; the Legend Crate's last draw goes to the Legendary you lack
const late = pool.map((c) => (c.r === 'C' ? { ...c, held: c.max } : c.r === 'L' && c.id !== 'night-drive.midnight-neon-wall' ? { ...c, held: 3 } : c));
const road = oddsView(crateOf('road'), late);
ok(Object.keys(DATA.crates).every((id) => sums(oddsView(crateOf(id), late)).every((x) => Math.abs(x - 100) < 1e-9)), 'late in the book too: every draw\'s card chances plus Spare Parts sum to 100%');
ok(!road.cards.some((c) => c.r === 'C'), 'a maxed card leaves the pool (no Common can come)');
ok(Math.abs(road.parts.C - 75) < 1e-9 && road.parts.R === 0, 'roll-down only: with every Common maxed, the 75% Common draws give Spare Parts, never a Rare');
ok(road.notes.some((t) => /Commons in this crate are at their maximum: its Common draws give Spare Parts/.test(t)), 'the sheet says so in a sentence');
const legend = oddsView(crateOf('legend'), late);
const lastRow = legend.rows.length - 1;
const neon = legend.cards.find((c) => c.id === 'night-drive.midnight-neon-wall');
ok(neon && Math.abs(neon.perDraw[lastRow] - 100) < 1e-9, 'the Legend Crate\'s last draw is the Legendary you lack (100%)');
const noE = oddsView(crateOf('heat'), pool.map((c) => (c.r === 'E' || c.r === 'L' ? { ...c, held: c.max } : c)));
ok(noE.cards.every((c) => c.r === 'C' || c.r === 'R') && noE.notes.some((t) => /Epic draws are Rares/.test(t)), 'with Epics and Legendaries maxed, the Heat Crate\'s Epic draws are Rares (down, never up)');
const pity = oddsView(crateOf('road'), pool, { pity: { E: 4, L: 30, rule: DATA.pity } });
ok(pity.pity.applies && pity.pity.epicIn === 7 && pity.pity.first === 'L', 'pity: 4 dry crates put an Epic 7 crates away; 30 put a Legendary first in the next crate');
ok(!oddsView(crateOf('mara'), pool, { pity: { E: 0, L: 0, rule: DATA.pity } }).pity.applies, 'pity: Mara\'s Box (1 draw) does not count');
const empty = oddsView(crateOf('boulevard'), poolOf(slice3));
ok(empty.empty && empty.cards.length === 0, 'the Boulevard Crate with only decor and posters live: an empty pool, said plainly');

console.log(`\n${fails ? 'FAIL' : 'PASS'}: ${n - fails}/${n}`);
process.exit(fails ? 1 : 0);

// OC Ultra, the house economy (PROJECT_OC_HOUSE.md, the synthesis): free-path simulator.
// Plain Node 18+, no dependencies, deterministic (seeded). Moved here from /home/user/house/house-sim.mjs in slice 1
// (2026-12-16): every number now comes from src/game/house/data.json, the same file the game's house code
// (src/game/house/*.ts) and its odds sheet read, so the shipped numbers and the simulated ones cannot drift. The logic
// below is the synthesis sim unchanged; with the same numbers it prints the same tables (checked byte for byte against
// the /home/user/house copy on 2026-12-16 for --odds, --check, --debug and a 40-seed --json run).
//
// Spine: designs/engagement-sim.mjs (minute-accurate check-ins, slots, porch and mailbox, the drive cycle, Mara's Box,
// rooms and crews, the Season Road, lived-in weeks). Grafted from designs/fairness_sim.py: one copy per draw; a card
// leaves the pool once held + sealed copies reach its maximum; pity counters; the paid-crate fair-value rule (expected
// contents at direct-buy prices within 5% of the gem price); chance and paid time 18+; no streak gems; the bench works
// through the line by itself. Added in the synthesis: a draw rolls its rarity, then down, never up; a draw with nothing
// left at or below its rarity gives Spare Parts (earned only) that buy chosen copies at the Workbench; Mara's Counter
// (cash only: daily Common and Rare, weekly Epic and Legendary); a lived-in week earned by daily goals brings a Chrome
// Crate (the catch-up for players who drive less). (The designs: owner-refs/briefs/house-designs-2026-12-16/.)
//
// Rerun (from the game folder, top-speed-ultra/):
//   node tests/house-sim.mjs --check            the economy's rules as assertions (exit 1 on any failure), ~50 s
//   node tests/house-sim.mjs --odds             the exact odds table the odds sheet shows
//   node tests/house-sim.mjs --mc=road          a million crates through the draw code vs the table (chi-square); --n=200000
//   node tests/house-sim.mjs                    the free-path table, 200 seeds per row, mid cash (--runs=, --cash=low|mid|high)
//   node tests/house-sim.mjs --cash=12.5        the same at a measured cash per active mile (tests/house-soak.mjs)
//   node tests/house-sim.mjs --gems             free gems per week by source over the first 26 weeks
//   node tests/house-sim.mjs --json             every number, raw
//   node tests/house-sim.mjs --only=casual,heavy  only the rows whose name contains one of these
//   node tests/house-sim.mjs --debug='regular, free'  one seed's copies, Parts and cash sinks at weeks 10/20/26/30/40/60
// Importing this file runs nothing (tests/house.mjs imports simulate, runRow, rng and CFG); the command line does.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const RUNS = Number(args.runs ?? 200);
const CASH_CASE = String(args.cash ?? 'mid');
const MAX_WEEKS = 160;

// ------------------------------------------------------------------------------------------------ the numbers
// src/game/house/data.json, in the shape this simulator has always used (CFG)
export const DATA = JSON.parse(readFileSync(new URL('../src/game/house/data.json', import.meta.url), 'utf8'));
const D = DATA;
export const CFG = {
  // cash per ACTIVE mile, all-in: an assumption until the drive soak (tests/house-soak.mjs) measures it
  cashPerMile: D.assumptions.cashPerMile,
  // progress.ts today (unchanged): daily goals, the all-three bonus, the streak, the weekly challenge, the marketer job
  goals: D.progress.goals,
  livedInGoals: D.livedInGoals,
  weekly: D.progress.weekly,
  marketer: D.progress.marketer,
  vvMembership: D.progress.vvMembership,
  roadPointsPerMile: D.progress.roadPointsPerMile,
  venuePoints: D.progress.venuePoints,
  freeGems: D.freeGems,
  gems: D.gems,
  directGems: D.directGems,
  packs: D.packs.map((p) => [p.cents / 100, p.gems]),
  collections: D.collections.map((c) => c.id),
  perCollection: D.perCollection,
  levelCopies: D.levelCopies,
  partsPerDraw: D.partsPerDraw,
  levelCash: D.levelCash,
  styleBase: D.styleBase,
  boulevardFamilies: D.boulevardFamilies,
  counter: D.counter,
  chests: D.crates,
  pity: D.pity,
  driveCycle: D.driveCycle,
  milesPerDriveChest: D.milesPerDriveCrate,
  porch: D.porch,
  maraBoxEveryMin: D.maraBox.everyMin, maraBoxMax: D.maraBox.max,
  slotsAt: D.slotsAt,
  season: D.season,
  levels: [null, ...D.levels],
  rooms: D.rooms,
  venue: D.venue,
};

// the players (Monday = day 0). checkins: minutes after midnight; driveShare: the part of the day's miles driven just
// before each check-in; venue time happens before the last check-in. (designs/engagement.md's three players)
const PLAYERS = {
  casual:    { days: [1, 3, 6], miles: 20, checkins: [720, 1200], driveShare: [0.3, 0.7], fastSecs: 30, venueP: 0.35, venueMin: 15, heat4P: 0.25 },
  regular:   { days: [0, 1, 3, 4, 5], miles: 45, checkins: [480, 780, 1260], driveShare: [0, 0.33, 0.67], fastSecs: 70, venueP: 0.6, venueMin: 15, heat4P: 0.5 },
  dedicated: { days: [0, 1, 2, 3, 4, 5, 6], miles: 80, checkins: [420, 660, 900, 1140, 1380], driveShare: [0, 0.25, 0.25, 0.25, 0.25], fastSecs: 150, venueP: 0.9, venueMin: 20, heat4P: 0.8 },
};
// policy: what gems are used for. direct = chosen copies; crates = Showroom Crates; heavy = slot, crew, speed-ups, then
// chosen copies. adult = false: no gem crates and no paid time (speed-ups, the early slot and crew) whatever the gems are.
export const ARCHETYPES = [
  { id: 'casual, free',                 player: 'casual',    usd: 0,     policy: 'direct', adult: true },
  { id: 'regular, free',                player: 'regular',   usd: 0,     policy: 'direct', adult: true },
  { id: 'regular, free, gems on crates', player: 'regular',  usd: 0,     policy: 'crates', adult: true },
  { id: 'regular, free, under 18',      player: 'regular',   usd: 0,     policy: 'direct', adult: false },
  { id: 'dedicated, free',              player: 'dedicated', usd: 0,     policy: 'direct', adult: true },
  { id: 'casual, $9.99/mo direct',      player: 'casual',    usd: 9.99,  policy: 'direct', adult: true },
  { id: 'regular, $4.99/mo crates',     player: 'regular',   usd: 4.99,  policy: 'crates', adult: true },
  { id: 'regular, $9.99/mo crates',     player: 'regular',   usd: 9.99,  policy: 'crates', adult: true },
  { id: 'regular, $9.99/mo direct',     player: 'regular',   usd: 9.99,  policy: 'direct', adult: true },
  { id: 'regular, $9.99/mo, 16 y.o.',   player: 'regular',   usd: 9.99,  policy: 'direct', adult: false },
  { id: 'regular, $49.99/mo crates',    player: 'regular',   usd: 49.99, policy: 'crates', adult: true },
  { id: 'regular, $49.99/mo heavy',     player: 'regular',   usd: 49.99, policy: 'heavy',  adult: true },
  { id: 'dedicated, $49.99/mo heavy',   player: 'dedicated', usd: 49.99, policy: 'heavy',  adult: true },
];

// ------------------------------------------------------------------------------------------------ the cards
const RAR = ['C', 'R', 'E', 'L'];
// the 80 cards, in data.json's order (collection by collection, perCollection's slots): the order the draw code indexes.
// Every card counts as live here: the sim models the planned book (PROJECT_OC_HOUSE.md section 14.6).
export function buildCards() {
  return D.cards.map((c) => ({ id: c.id, col: c.col, fam: c.fam, r: c.r }));
}
const CARDS = buildCards();
const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));
const POOLS = {
  all: Object.fromEntries(RAR.map((r) => [r, CARDS.filter((c) => c.r === r)])),
  boulevard: Object.fromEntries(RAR.map((r) => [r, CARDS.filter((c) => c.r === r && CFG.boulevardFamilies.includes(c.fam))])),
};
const maxCopies = (r) => 1 + CFG.levelCopies[r].reduce((a, b) => a + b, 0);
const MAX_STYLE = CARDS.reduce((s, c) => s + CFG.styleBase[c.r] * 5, 0);
const DECOR = CARDS.filter((c) => c.fam === 'decor').length;
// the level a number of copies reaches
function levelOf(r, copies) { if (copies <= 0) return 0; let lv = 1, used = 1; for (const k of CFG.levelCopies[r]) { if (copies >= used + k) { lv++; used += k; } else break; } return lv; }

// ------------------------------------------------------------------------------------------------ RNG and draws
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function pickRarity(odds, u) { let acc = 0; const tot = RAR.reduce((s, r) => s + odds[r], 0); for (const r of RAR) { acc += odds[r] / tot; if (u < acc) return r; } return 'L'; }

/** the odds sheet's numbers: expected copies by rarity, P(>= 1 Epic or better), P(>= 1 Legendary), and the crate's value
 *  at direct-buy prices (the fair-value yardstick). Before pity, on a fresh collection (no card maxed). */
export function oddsSummary(key) {
  const ch = CFG.chests[key];
  let pNoEpicPlus = 1, pNoLeg = 1, value = 0; const exp = { C: 0, R: 0, E: 0, L: 0 };
  for (const [n, odds] of ch.draws) {
    const tot = RAR.reduce((s, r) => s + odds[r], 0);
    for (const r of RAR) { const p = odds[r] / tot; exp[r] += n * p; value += n * p * CFG.directGems[r]; }
    pNoEpicPlus *= Math.pow(1 - (odds.E + odds.L) / tot, n); pNoLeg *= Math.pow(1 - odds.L / tot, n);
  }
  return { key, name: ch.name, draws: ch.draws.reduce((s, d) => s + d[0], 0), exp, pEpicPlus: 1 - pNoEpicPlus, pLegend: 1 - pNoLeg, directValue: value, valueRatio: ch.paid ? value / ch.paid : null };
}

// ------------------------------------------------------------------------------------------------ one player
export function simulate(arch, seed, cashCase = CASH_CASE, maxWeeks = MAX_WEEKS) {
  const P = PLAYERS[arch.player], R = rng(seed), cashPerMile = CFG.cashPerMile[cashCase] ?? Number(cashCase);
  const s = {
    cash: 0, gemsFree: 0, gemsPaid: 0, usd: 0, miles: 0, rp: 0, lived: 0, heat4: false, member: false,
    venueMin: { lot57: 0, stoppage: 0 }, rung: { lot57: 0, stoppage: 0 },
    hl: 1, rooms: CFG.rooms.map(() => 1), crews: [{ until: 0, job: null }], crew2: false, slot5: false,
    slots: [], porch: [], mailbox: [], bench: null, pendingMiles: 0, cycle: 0, maraAnchor: 0, maraHeld: 1,
    copies: new Map(), pending: new Map(), parts: 0, partsEarned: 0, copySrc: {}, snaps: {}, counterBought: new Set(), sinks: {}, style: 0, decor: 0, maxed: 0, colFound: new Set(), pity: { L: 0, E: 0 },
    streak: { count: 0, last: -9, saverWeek: -1 }, season: { tier: 0, rp: 0, idx: -1 }, gemSrc: {}, gemSrc26: null, rp26: 0,
    seasonTiers: [], opened: {}, freeGemsEarned: 0, cashEarned: 0, legendDirectDay: -1, uid: 0,
    at: { hl: Array(11).fill(null), landmark: null, masterwork: null }, gates: {}, lastGate: null, lostDrive: 0,
  };
  const sink = (k, n) => { s.sinks[k] = (s.sinks[k] ?? 0) + n; };
  const held = (id) => s.copies.get(id) ?? 0;
  const pend = (id) => s.pending.get(id) ?? 0;
  const lvl = (id) => levelOf(CARD[id].r, held(id));
  const slotsN = () => Math.max(s.slot5 ? 5 : 0, CFG.slotsAt.filter(([h]) => s.hl >= h).pop()[1]);
  const gems = () => s.gemsFree + s.gemsPaid;
  const spendGems = (n) => { if (gems() < n) return false; const f = Math.min(s.gemsFree, n); s.gemsFree -= f; s.gemsPaid -= n - f; return true; };
  const addGems = (n, src) => { s.gemsFree += n; s.freeGemsEarned += n; s.gemSrc[src] = (s.gemSrc[src] ?? 0) + n; };
  addGems(CFG.freeGems.housewarming, 'housewarming');

  // copies arrive: a card's level is what its copies allow once its level's cash is paid (upgradeCards). Here we only
  // count copies; levels are bought with cash below. A card found for the first time is level 1 at once (free).
  const lvlPaid = new Map();                      // the level paid for (1 once found)
  const paidLvl = (id) => lvlPaid.get(id) ?? 0;
  function addCopies(id, n, src = 'crate') {
    const c = CARD[id];
    const before = held(id);
    s.copySrc[src + c.r] = (s.copySrc[src + c.r] ?? 0) + n;
    s.copies.set(id, Math.min(maxCopies(c.r), before + n));
    if (before === 0 && n > 0) {
      lvlPaid.set(id, 1); s.style += CFG.styleBase[c.r]; if (c.fam === 'decor') s.decor++;
      if (!s.colFound.has(c.col) && CARDS.every((x) => x.col !== c.col || held(x.id) > 0)) { s.colFound.add(c.col); addGems(CFG.freeGems.collectionFound, 'collection'); }
    }
  }
  // a card leaves the pool once held + sealed copies reach its maximum
  const open = (c) => held(c.id) + pend(c.id) < maxCopies(c.r);
  function drawCard(poolName, r, wantNew) {
    const pool = POOLS[poolName];
    const order = [r, ...RAR.slice(0, RAR.indexOf(r)).reverse()];   // its rarity, then down; never up (the long tail stays long)
    for (const rr of order) {
      let list = pool[rr].filter(open);
      if (wantNew && rr === 'L') { const un = list.filter((c) => held(c.id) + pend(c.id) === 0); if (un.length) list = un; }
      if (list.length) return list[Math.floor(R() * list.length)];
    }
    return null;                                    // nothing at or below: Spare Parts instead
  }
  // sealing: contents are rolled when the crate is earned or bought, with pity applied in earn order
  function seal(key) {
    const ch = CFG.chests[key], out = [], nDraws = ch.draws.reduce((a, d) => a + d[0], 0);
    let first = true;
    for (const [n, odds] of ch.draws) for (let i = 0; i < n; i++) {
      let r;
      if (first && nDraws >= CFG.pity.minDraws && s.pity.L >= CFG.pity.L) r = 'L';
      else if (first && nDraws >= CFG.pity.minDraws && s.pity.E >= CFG.pity.E) r = 'E';
      else r = pickRarity(odds, R());
      first = false;
      const c = drawCard(ch.pool, r, ch.newLegend && odds.L === 100);
      if (c) { out.push(c.id); s.pending.set(c.id, pend(c.id) + 1); } else out.push('parts:' + r);
    }
    if (nDraws >= CFG.pity.minDraws) {
      const got = out.map((id) => (id.startsWith('parts:') ? id.slice(6) : CARD[id].r));
      s.pity.L = got.includes('L') ? 0 : s.pity.L + 1;
      s.pity.E = got.includes('L') || got.includes('E') ? 0 : s.pity.E + 1;
    }
    return { uid: ++s.uid, key, contents: out, state: 'sealed', until: 0 };
  }
  function openCrate(cr) {
    s.opened[cr.key] = (s.opened[cr.key] ?? 0) + 1;
    for (const id of cr.contents) { if (id.startsWith('parts:')) { s.parts += CFG.partsPerDraw[id.slice(6)]; s.partsEarned += CFG.partsPerDraw[id.slice(6)]; continue; } s.pending.set(id, pend(id) - 1); addCopies(id, 1); }
  }
  // a crate earned: a free slot, else the porch; a drive crate waits (the cycle pauses) when both are full, and any
  // other crate (Heat, Boulevard, Weekly, Season, welcome) is never lost: it waits in the mailbox
  function earnChest(key, t, drive = false) {
    if (s.slots.length < slotsN()) { s.slots.push(seal(key)); advanceBench(t); return true; }
    if (s.porch.length < CFG.porch) { s.porch.push(seal(key)); return true; }
    if (drive) return false;
    s.mailbox.push(seal(key)); return true;
  }
  function refill(t) {
    while (s.slots.length < slotsN() && (s.porch.length || s.mailbox.length)) s.slots.push(s.porch.length ? s.porch.shift() : s.mailbox.shift());
    while (s.porch.length < CFG.porch && s.mailbox.length) s.porch.push(s.mailbox.shift());
    advanceBench(t);
  }
  // the bench works through the slots in earn order by itself, one crate at a time; a finished crate waits, ready
  function advanceBench(t) {
    for (;;) {
      if (s.bench && s.bench.until <= t) { const at = s.bench.until; s.bench.state = 'ready'; s.bench = null; startNext(at); continue; }
      if (!s.bench) startNext(t);
      return;
    }
    function startNext(at) { const nx = s.slots.find((c) => c.state === 'sealed'); if (nx) { nx.state = 'unlocking'; nx.until = at + CFG.chests[nx.key].mins; s.bench = nx; } }
  }
  function openReady() {
    for (const cr of s.slots.filter((c) => c.state === 'ready')) { openCrate(cr); s.slots.splice(s.slots.indexOf(cr), 1); }
  }

  const copyStyle = () => { let cs = 0; for (const [id, have] of s.copies) cs += CFG.styleBase[CARD[id].r] * levelOf(CARD[id].r, have); return cs; };
  const roomT3Done = () => s.rooms.every((t) => t === 3);
  function gatesFor(n) {
    const L = CFG.levels[n];
    return {
      cash: s.cash >= L.cash, style: s.style >= L.style, miles: s.miles >= L.miles,
      venues: (!L.rungs || Object.entries(L.rungs).every(([v, k]) => s.rung[v] >= k)) && (!L.anyRegular || s.rung.lot57 >= 2 || s.rung.stoppage >= 2),
      heat4: !L.heat4 || s.heat4, lived: !L.lived || s.lived >= L.lived,
      decor: !L.allDecor || s.decor === DECOR, rooms: !L.allRoomsT3 || roomT3Done(),
    };
  }
  const building = (job) => s.crews.some((c) => c.job === job);
  function reserveFor() {
    const n = s.hl + 1; if (n > 10) return 0;
    const g = gatesFor(n);
    return Object.entries(g).every(([k, v]) => v || k === 'cash' || k === 'rooms') ? CFG.levels[n].cash : 0;
  }
  function roomNeed() {
    let m = 0;
    CFG.rooms.forEach((rm, i) => { if (s.hl < rm.open || s.rooms[i] === 3) return; const next = s.rooms[i] + 1; if (next === 3 && s.hl < rm.open + 1) return; const c = (next === 2 ? rm.t2 : rm.t3).cash; if (!m || c < m) m = c; });
    return m;
  }
  function tryBuilds(t, week) {
    if (s.crews.length < 2 && (s.hl >= 6 || s.crew2)) s.crews.push({ until: 0, job: null });
    for (const crew of s.crews) {
      if (crew.job) continue;
      const n = s.hl + 1;
      if (n <= 10 && !building('hl')) {
        const g = gatesFor(n);
        if (n === 10) { for (const [k, v] of Object.entries(g)) if (v && s.gates[k] == null) s.gates[k] = week; s.lastMissing = Object.keys(g).filter((k) => !g[k]); }
        if (Object.values(g).every(Boolean)) {
          if (n === 10) s.lastGate = s.prevMissing ?? ['nothing'];
          s.cash -= CFG.levels[n].cash; sink('levels', CFG.levels[n].cash); crew.job = 'hl'; crew.until = t + CFG.levels[n].mins; continue;
        }
        if (n === 10) s.prevMissing = Object.keys(g).filter((k) => !g[k]);
      }
      const reserve = reserveFor();
      let best = null;
      CFG.rooms.forEach((rm, i) => {
        if (s.hl < rm.open || s.rooms[i] === 3 || building('room' + i)) return;
        const next = s.rooms[i] + 1; if (next === 3 && s.hl < rm.open + 1) return;
        const spec = next === 2 ? rm.t2 : rm.t3;
        if (s.cash >= spec.cash + reserve && (!best || spec.cash < best.spec.cash)) best = { i, spec, next };
      });
      if (best) { s.cash -= best.spec.cash; sink('rooms', best.spec.cash); crew.job = 'room' + best.i; crew.until = t + best.spec.mins; crew.tier = best.next; }
    }
  }
  function finishBuilds(t, week) {
    for (const crew of s.crews) if (crew.job && crew.until <= t) {
      if (crew.job === 'hl') { s.hl++; s.at.hl[s.hl] = week; addGems(CFG.freeGems.houseLevel, 'houseLevel'); if (s.hl === 10) s.at.landmark = week; }
      else s.rooms[Number(crew.job.slice(4))] = crew.tier;
      crew.job = null;
    }
  }
  // card levels: cash buys a level the copies allow. While Style is short of the next house level, every coin goes to the
  // best Style per cash; after that only cash beyond the level's reserve (plus a 2,000 float for rooms); after Landmark,
  // everything
  function upgradeCards() {
    const n = s.hl + 1, target = n <= 10 ? CFG.levels[n].style : Infinity;
    for (;;) {
      const keep = s.hl >= 10 ? 0 : s.style < target ? 0 : reserveFor() + roomNeed() + 2000;
      let best = null;
      for (const [id, have] of s.copies) {
        const c = CARD[id], pl = paidLvl(id); if (pl === 0 || pl === 5) continue;
        if (levelOf(c.r, have) <= pl) continue;
        const cost = CFG.levelCash[c.r][pl - 1];
        if (s.cash < cost + keep) continue;
        const ratio = CFG.styleBase[c.r] / cost;
        if (!best || ratio > best.ratio) best = { id, c, cost, ratio };
      }
      if (!best) break;
      lvlPaid.set(best.id, paidLvl(best.id) + 1); s.style += CFG.styleBase[best.c.r]; s.cash -= best.cost; sink('cardLevels', best.cost);
      if (paidLvl(best.id) === 5) s.maxed++;
    }
  }
  function counter(day) {
    // Mara's Counter: a Common and a Rare offer each day, an Epic and a Legendary offer each week (Monday to Sunday), the
    // same for everyone (seeded by the day or week); each offer can be bought once. Bought for a card not yet at its
    // maximum, with cash beyond the next level's reserve plus a 5,000 float.
    const keep = reserveFor() + 5000, week = Math.floor(day / 7);
    if (s.hl < 10 && copyStyle() >= CFG.levels[s.hl + 1].style) return;   // the copies already allow the next level's Style: keep the cash
    for (const r of RAR) {
      const o = CFG.counter[r], period = o.weekly ? 'w' + week : 'd' + day, k = r + period;
      if (s.counterBought.has(k)) continue;
      const dr = rng((o.weekly ? week * 104729 : day * 7919) + 17 + RAR.indexOf(r)), list = POOLS.all[r], c = list[Math.floor(dr() * list.length)];
      if (!open(c)) continue;
      const room = maxCopies(r) - held(c.id) - pend(c.id);
      if (s.cash >= o.cash + keep) { s.cash -= o.cash; sink('counter', o.cash); s.counterBought.add(k); addCopies(c.id, Math.min(o.copies, room), 'counter'); }
    }
  }
  // chosen copies (gems, or Parts at the Workbench from HL3): the found card that is cheapest per Style to take to its next
  // level; at most one Legendary copy a day for gems
  function chosenBuys(day, floor, withParts) {
    if (withParts && s.hl < 3) return;
    for (;;) {
      let best = null;
      for (const [id, have] of s.copies) {
        const c = CARD[id]; if (have === 0 || !open(c)) continue;
        if (!withParts && c.r === 'L' && s.legendDirectDay === day) continue;
        const lv = levelOf(c.r, have); if (lv >= 5) continue;
        const need = 1 + CFG.levelCopies[c.r].slice(0, lv).reduce((a, b) => a + b, 0) - have;   // copies to the next level
        const score = need * CFG.directGems[c.r] / CFG.styleBase[c.r];
        if (!best || score < best.score) best = { id, c, score };
      }
      if (!best) return;
      const price = CFG.directGems[best.c.r];
      if (withParts) { if (s.parts < price) return; s.parts -= price; addCopies(best.id, 1, 'parts'); continue; }
      if (gems() - price < floor) return;
      spendGems(price); addCopies(best.id, 1, 'gems'); if (best.c.r === 'L') s.legendDirectDay = day;
    }
  }
  function directBuys(day, floor) { chosenBuys(day, floor, false); }
  function speedChests(t) {
    advanceBench(t);
    for (;;) {
      const waiting = s.slots.filter((c) => c.state === 'sealed').length + s.porch.length + s.mailbox.length;
      if (!s.bench || waiting === 0) return;
      const cost = Math.max(1, Math.ceil((s.bench.until - t) / 60 * CFG.gems.speedPerHour));
      if (!spendGems(cost)) return;
      s.bench.until = t; advanceBench(t); openReady(); refill(t);
    }
  }
  function gemPolicy(t, day) {
    const pol = arch.policy;
    if (pol === 'crates' && arch.adult) { while (gems() >= CFG.chests.showroom.paid) { spendGems(CFG.chests.showroom.paid); openCrate(seal('showroom')); } return; }
    if (pol === 'heavy' && arch.adult) {
      if (!s.slot5 && s.hl < 7 && spendGems(CFG.gems.slot5)) s.slot5 = true;
      if (!s.crew2 && s.hl < 6 && spendGems(CFG.gems.crew2)) s.crew2 = true;
      speedChests(t);
      for (const crew of s.crews) if (crew.job) { const cost = Math.ceil((crew.until - t) / 60 * CFG.gems.speedPerHour); if (cost > 0 && gems() >= cost) { spendGems(cost); crew.until = t; } }
      directBuys(day, 600);
      return;
    }
    directBuys(day, 0);
  }

  for (let day = 0; day < maxWeeks * 7; day++) {
    const week = Math.floor(day / 7), wd = day % 7, plays = P.days.includes(wd), base = day * 1440;
    if (wd === 0) { if (s.week && !s.week.lived && s.week.goals >= CFG.livedInGoals) { s.lived++; earnChest('chrome', day * 1440); } s.week = { kind: CFG.weekly[week % 3], miles: 0, fast: 0, venue: 0, done: false, goals: 0, lived: false }; }
    if (day === 26 * 7) { s.gemSrc26 = { ...s.gemSrc }; s.rp26 = s.rp; }
    if (wd === 0 && [10, 20, 26, 30, 40, 60].includes(week)) s.snaps[week] = { sinks: { ...s.sinks }, style: s.style, cash: Math.round(s.cash), cashEarned: Math.round(s.cashEarned), parts: s.partsEarned, src: { ...s.copySrc }, hl: s.hl, rooms: s.rooms.join('') };
    const si = Math.floor(day / CFG.season.days); if (si !== s.season.idx) { if (s.season.idx >= 0) s.seasonTiers.push(s.season.tier); s.season = { tier: 0, rp: 0, idx: si }; }
    if (arch.usd > 0 && day % 30 === 0) { const pk = CFG.packs.find(([usd]) => usd === arch.usd); s.gemsPaid += pk[1]; s.usd += pk[0]; }
    if (!plays) continue;
    const dg = CFG.goals.drive[(day * 31 + 7) % 3], fg = CFG.goals.fast[(day * 17 + 3) % 3], vCash = CFG.goals.venue[(day * 13 + 1) % 3];
    const venueToday = R() < P.venueP, heat4Today = R() < P.heat4P;
    let goalsDone = 0, goalCash = 0;
    if (P.miles >= dg[0]) { goalsDone++; goalCash += dg[1]; }
    if (P.fastSecs >= fg[0]) { goalsDone++; goalCash += fg[1]; }
    if (venueToday) { goalsDone++; goalCash += vCash; }
    P.checkins.forEach((m, k) => {
      const t = base + m, last = k === P.checkins.length - 1;
      advanceBench(t);
      const mi = P.miles * P.driveShare[k];
      if (mi > 0) {
        s.miles += mi; s.week.miles += mi; const earned = mi * cashPerMile; s.cash += earned; s.cashEarned += earned; addRP(mi * CFG.roadPointsPerMile, t);
        s.pendingMiles += mi;
        while (s.pendingMiles >= CFG.milesPerDriveChest) {
          const key = { R: 'road', C: 'chrome', L: 'legend' }[CFG.driveCycle[s.cycle % CFG.driveCycle.length]];
          if (!earnChest(key, t, true)) { s.lostDrive += s.pendingMiles - CFG.milesPerDriveChest; s.pendingMiles = CFG.milesPerDriveChest; break; }
          s.cycle++; s.pendingMiles -= CFG.milesPerDriveChest;
        }
        if (heat4Today && last) { s.heat4 = true; earnChest('heat', t); }
      }
      if (last) {
        s.week.fast += P.fastSecs;
        if (venueToday) venueVisit(P.venueMin, t);
        s.cash += goalCash; s.cashEarned += goalCash; addRP(2 * goalsDone, t);
        if (goalsDone === 3) { s.cash += CFG.goals.allThree; s.cashEarned += CFG.goals.allThree; addGems(CFG.freeGems.allThree, 'allThree'); }
        if (goalsDone > 0) streak(day);
        s.week.goals += goalsDone;
        if (venueToday) earnChest('boulevard', t);
        checkWeekly(t);
      }
      checkin(t, week, day);
    });
    if (s.at.landmark != null && s.at.masterwork != null) break;
  }
  return s;

  function venueVisit(mins, t) {
    if (s.rung.stoppage >= 1 && !s.member && s.cash >= CFG.vvMembership + reserveFor() + 1000) { s.cash -= CFG.vvMembership; sink('membership', CFG.vvMembership); s.member = true; }
    const canVV = s.member || s.rung.stoppage === 0;
    const where = s.rung.lot57 === 0 ? 'lot57' : canVV && (s.rung.stoppage === 0 || s.venueMin.stoppage <= s.venueMin.lot57) ? 'stoppage' : 'lot57';
    s.venueMin[where] += mins; s.week.venue += mins;
    addRP(Math.min(CFG.venuePoints.perDay, mins * CFG.venuePoints.perMinute), t);
    if (where === 'stoppage' && s.member) { const m = Math.min(CFG.marketer.perDay, mins * CFG.marketer.perMinute); s.cash += m; s.cashEarned += m; }
    const before = s.rung[where];
    let rung = 1; if (s.venueMin[where] >= CFG.venue.regularMin) rung = 2; if (s.venueMin[where] >= CFG.venue.legendMin) rung = 3;
    for (let k = before + 1; k <= rung; k++) { addGems(CFG.freeGems.rung[k - 1], 'rung'); earnChest('boulevard', t); }
    s.rung[where] = Math.max(before, rung);
  }
  function addRP(n, t) {
    s.rp += n; s.season.rp += n;
    while (s.season.tier < CFG.season.tiers && s.season.rp >= (s.season.tier + 1) * CFG.season.rpPerTier) {
      s.season.tier++;
      const tr = s.season.tier;
      if (tr % 3 === 0) addGems(CFG.freeGems.seasonEvery3Tiers, 'season');
      if (CFG.season.chromeAt.includes(tr)) earnChest('chrome', t);
      if (CFG.season.legendAt.includes(tr)) earnChest('legend', t);
    }
  }
  function streak(day) {
    const st = s.streak, gap = day - st.last, wk = Math.floor(day / 7);
    if (gap === 0) return;
    if (gap === 1) st.count++;
    else if (gap === 2 && st.saverWeek !== wk) { st.count++; st.saverWeek = wk; }
    else st.count = 1;
    st.last = day;
    if (st.count > 1) { const c = CFG.goals.streakPerDay * Math.min(st.count, CFG.goals.streakMax); s.cash += c; s.cashEarned += c; }
  }
  function checkWeekly(t) {
    const w = s.week; if (w.done) return;
    const v = w.kind.kind === 'miles' ? w.miles : w.kind.kind === 'fast' ? w.fast : w.venue;
    if (v >= w.kind.target) { w.done = true; w.lived = true; s.lived++; s.cash += w.kind.cash; s.cashEarned += w.kind.cash; addGems(CFG.freeGems.weekly, 'weekly'); addRP(w.kind.rp, t); earnChest('weekly', t); }
  }
  function checkin(t, week, day) {
    finishBuilds(t, week);
    { const add = Math.floor((t - s.maraAnchor) / CFG.maraBoxEveryMin); if (add > 0) { s.maraHeld = Math.min(CFG.maraBoxMax, s.maraHeld + add); s.maraAnchor = s.maraHeld === CFG.maraBoxMax ? t : s.maraAnchor + add * CFG.maraBoxEveryMin; } }
    while (s.maraHeld > 0) { s.maraHeld--; openCrate(seal('mara')); }
    advanceBench(t); openReady(); refill(t);
    gemPolicy(t, day);
    chosenBuys(day, 0, true);
    tryBuilds(t, week);
    upgradeCards();
    tryBuilds(t, week);
    counter(day);
    if (s.at.landmark != null && s.at.masterwork == null && s.maxed === CARDS.length) s.at.masterwork = week;
    { const g = gatesFor(10); for (const k of ['style', 'lived', 'venues', 'miles', 'decor']) if (g[k] && s.gates[k] == null) s.gates[k] = week; }
    if (s.gates.copies == null && copyStyle() >= CFG.levels[10].style) s.gates.copies = week;
  }
}

// ------------------------------------------------------------------------------------------------ run it
const q = (xs, p) => { const a = xs.filter((x) => x != null).sort((x, y) => x - y); if (!a.length) return null; return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
const wk = (x) => (x == null ? `>${MAX_WEEKS}` : String(x + 1));   // week 1 is the first week of play
export function runRow(arch, cashCase, runs = RUNS, seed0 = 1000) {
  const out = []; for (let i = 0; i < runs; i++) out.push(simulate(arch, seed0 + i, cashCase));
  const hl = (n) => q(out.map((s) => s.at.hl[n]), 0.5);
  const lm = out.map((s) => s.at.landmark), mw = out.map((s) => s.at.masterwork);
  const usdTo = out.map((s) => (s.at.landmark == null ? null : Math.round(arch.usd * Math.ceil((s.at.landmark * 7 + 1) / 30) * 100) / 100));
  const last = {}; for (const s of out) { const k = (s.lastGate ?? ['not reached']).join('+'); last[k] = (last[k] ?? 0) + 1; }
  return {
    id: arch.id, hl3: hl(3), hl5: hl(5), hl8: hl(8), hl9: hl(9), lmMin: q(lm, 0), lmP10: q(lm, 0.1), lm: q(lm, 0.5), lmP90: q(lm, 0.9),
    reached: out.filter((s) => s.at.landmark != null).length / out.length, mw: q(mw, 0.5), usd: q(usdTo, 0.5),
    freeGemsWk: Math.round(q(out.map((s) => s.freeGemsEarned / Math.max(1, Math.min(MAX_WEEKS, (s.at.landmark ?? MAX_WEEKS) + 1))), 0.5)),
    cashWk: Math.round(q(out.map((s) => s.cashEarned / Math.max(1, (s.at.masterwork ?? MAX_WEEKS) + 1)), 0.5)),
    gates: Object.fromEntries(['style', 'cash', 'lived', 'venues', 'miles', 'decor', 'rooms', 'copies'].map((k) => [k, q(out.map((s) => s.gates[k] ?? null), 0.5)])),
    lastGate: Object.entries(last).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(100 * v / out.length)}%`).join(', '),
    lostDriveMiles: Math.round(q(out.map((s) => s.lostDrive), 0.5)),
  };
}
export const ODDS = Object.keys(CFG.chests).map(oddsSummary);
const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) await main();

async function main() {

  if (args.debug) { const a = ARCHETYPES.find((x) => x.id === args.debug); const st = simulate(a, 1000); console.log(JSON.stringify({ snaps: st.snaps, landmark: st.at.landmark, mw: st.at.masterwork, gates: st.gates, opened: st.opened, lostDriveMiles: Math.round(st.lostDrive), parts: st.partsEarned, copySrc: st.copySrc, sinks: st.sinks }, null, 1)); process.exit(0); }
  if (args.odds) {
    console.log('| Crate | Draws | Common | Rare | Epic | Legendary | Each Common / Rare / Epic / Legendary card, per draw | P(at least 1 Epic or better) | P(at least 1 Legendary) | Value at direct-buy prices |');
    console.log('| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |');
    for (const [key, ch] of Object.entries(CFG.chests)) {
      const pool = POOLS[ch.pool], o = oddsSummary(key);
      ch.draws.forEach(([n, odds], i) => {
        const per = RAR.map((r) => (odds[r] && pool[r].length ? (odds[r] / pool[r].length).toFixed(r === 'C' || r === 'R' ? 2 : 3) + '%' : '-')).join(' / ');
        const head = i ? '' : ch.name + (ch.paid ? ` (${ch.paid} gems)` : '');
        console.log(`| ${head} | ${n} | ${odds.C}% | ${odds.R}% | ${odds.E}% | ${odds.L}%${ch.newLegend && odds.L === 100 ? ' (one you lack first)' : ''} | ${per} | ${i ? '' : (100 * o.pEpicPlus).toFixed(1) + '%'} | ${i ? '' : (100 * o.pLegend).toFixed(1) + '%'} | ${i ? '' : Math.round(o.directValue) + ' gems' + (o.valueRatio ? ` (${o.valueRatio.toFixed(3)}x)` : '')} |`);
      });
    }
    process.exit(0);
  }
  if (args.mc) {
    const key = String(args.mc), ch = CFG.chests[key], R = rng(42), N = Number(args.n ?? 1e6);
    for (const [n, odds] of ch.draws) {
      const tot = RAR.reduce((a, r) => a + odds[r], 0), cnt = { C: 0, R: 0, E: 0, L: 0 };
      for (let i = 0; i < N * n; i++) cnt[pickRarity(odds, R())]++;
      let chi = 0, df = 0;
      for (const r of RAR) { const e = N * n * odds[r] / tot; if (e > 0) { chi += (cnt[r] - e) ** 2 / e; df++; } else if (cnt[r]) chi = Infinity; }
      console.log(`${ch.name}: ${n} draw(s) x ${N}: ` + RAR.map((r) => `${r} ${(100 * cnt[r] / (N * n)).toFixed(3)}% (table ${odds[r]}%)`).join(', ') + `; chi-square ${chi.toFixed(2)} on ${df - 1} df`);
    }
    process.exit(0);
  }
  if (args.check) {
    const fail = [], note = [];
    for (const [key, ch] of Object.entries(CFG.chests)) for (const [, odds] of ch.draws) { const t = RAR.reduce((a, r) => a + odds[r], 0); if (Math.abs(t - 100) > 1e-9) fail.push(`${key}: odds sum ${t}`); }
    for (const [key, ch] of Object.entries(CFG.chests)) if (ch.paid) {
      if (ch.pool !== 'all') fail.push(`${key}: a paid crate draws from the same pool as the free ones`);
      if (!CFG.packs.some(([, g]) => g === ch.paid)) fail.push(`${key}: a paid crate's price must equal one pack exactly (Buy with Apple in one step, no stranded gems)`);
      const v = oddsSummary(key).valueRatio; note.push(`${key} fair value ${v.toFixed(3)}x`); if (v < 0.95 || v > 1.05) fail.push(`${key}: value at direct-buy prices ${v.toFixed(3)}x its price, outside 0.95..1.05`);
    }
    for (const [usd, g] of CFG.packs) if (Math.abs(usd / g - 0.01) > 0.0002) fail.push(`pack ${g} gems at $${usd}: not the flat rate`);
    const src = (await import('node:fs')).readFileSync(new URL(import.meta.url), 'utf8');
    const body = (name) => { let i = src.indexOf('function ' + name + '('); if (i >= 0) return src.slice(i, src.indexOf('\n  }\n', i)); i = src.indexOf('const ' + name + ' = '); return i < 0 ? '' : src.slice(i, src.indexOf('\n', i)); };
    for (const fn of ['seal', 'openCrate', 'addCopies', 'spendGems', 'speedChests', 'gemPolicy', 'chosenBuys', 'directBuys', 'drawCard']) { const b = body(fn); if (!b) fail.push(`${fn} not found`); if (/s\.cash\s*[+-]=|cashEarned|addRP|s\.miles\s*\+=|s\.lived\s*\+/.test(b)) fail.push(`${fn} touches cash, miles, Road Points or lived-in weeks`); }
    const A = Object.fromEntries(ARCHETYPES.map((a) => [a.id, a]));
    if (/spendGems|gems\(\)/.test(body('counter'))) fail.push('the Counter takes gems: it must be cash only');
    if ((src.match(/s\.parts \+=/g) ?? []).length !== 1 || !/s\.parts \+=/.test(body('openCrate'))) fail.push('Spare Parts must come only from opened crates');
    { const teen = simulate(A['regular, $9.99/mo, 16 y.o.'], 77, 'mid'); if ((teen.opened.showroom ?? 0) + (teen.opened.goldkey ?? 0) > 0 || teen.slot5 || teen.crew2) fail.push('an under-18 player bought a crate or paid time'); }
    const med = (a, cc, n = 60, seed = 5000) => { const r = runRow(a, cc, n, seed); return r; };
    for (const cc of ['low', 'mid', 'high']) {
      const free = med(A['regular, free'], cc), u18 = med(A['regular, free, under 18'], cc);
      note.push(`${cc}: regular free median ${free.lm + 1} p90 ${free.lmP90 + 1}; under 18 median ${u18.lm + 1}`);
      if (free.lmP90 == null || free.lmP90 + 1 > 52) fail.push(`regular free (${cc} cash): Landmark p90 over 52 weeks`);
      if (u18.lmP90 == null || u18.lmP90 + 1 > 52) fail.push(`regular free under 18 (${cc} cash): Landmark p90 over 52 weeks`);
      if (Math.abs(u18.lm - free.lm) > 2) fail.push(`under 18 differs from adult free by more than 2 weeks (${cc})`);
      const heavy = med(A['regular, $49.99/mo heavy'], cc), crates50 = med(A['regular, $49.99/mo crates'], cc), d = med(A['dedicated, $49.99/mo heavy'], cc);
      if ((crates50.lm + 1) < 0.75 * (free.lm + 1)) fail.push(`$49.99/mo on crates brings a regular player's Landmark more than 25% sooner (${cc})`);
      note.push(`${cc}: regular $49.99 heavy median ${heavy.lm + 1}, min ${heavy.lmMin + 1}; dedicated $49.99 heavy min ${d.lmMin + 1}`);
      if (heavy.lmMin + 1 < 26 || d.lmMin + 1 < 26) fail.push(`a spender reached Landmark before week 26 (${cc})`);
      if ((heavy.lm + 1) < 0.75 * (free.lm + 1)) fail.push(`$49.99/mo brings a regular player's Landmark more than 25% sooner (${cc})`);
      const cr = med(A['regular, $9.99/mo crates'], cc), di = med(A['regular, $9.99/mo direct'], cc);
      if (cr.lm < di.lm) fail.push(`crates beat direct buys at the same budget (${cc}): the random route must never be the faster one`);
    }
    console.log(note.map((n) => '  ' + n).join('\n'));
    console.log(fail.length ? 'FAIL\n' + fail.join('\n') : 'PASS: odds sum to 100; paid crates share the free pool, equal one pack, and are worth 0.95-1.05x their price at direct-buy prices; packs are flat-rate; no crate or gem path touches cash, miles, Road Points or lived-in weeks; the Counter is cash only; Spare Parts come only from crates; under-18 players buy no crate and no paid time; regular free and under-18 players reach Landmark within 52 weeks at p90 (low, mid, high cash) and within 2 weeks of each other; no spender beats week 26; $49.99 a month brings Landmark at most 25% sooner; crates never beat direct buys at the same budget');
    process.exit(fail.length ? 1 : 0);
  }
  if (args.gems) {
    const SRC = ['allThree', 'weekly', 'season', 'rung', 'houseLevel', 'collection', 'housewarming'];
    console.log('| Player | ' + SRC.join(' | ') + ' | total a week | of which one-off | recurring | Season Road tiers (median) | Road Points a week |');
    console.log('| --- | ' + SRC.map(() => '---:').join(' | ') + ' | ---: | ---: | ---: | ---: | ---: |');
    for (const a of ARCHETYPES.filter((x) => x.usd === 0 && x.policy === 'direct' && x.adult)) {
      const out = []; for (let i = 0; i < RUNS; i++) out.push(simulate(a, 1000 + i, CASH_CASE, 27));
      const med = (k) => q(out.map((x) => (x.gemSrc26?.[k] ?? 0) / 26), 0.5);
      const tot = q(out.map((x) => Object.values(x.gemSrc26 ?? {}).reduce((p, v) => p + v, 0) / 26), 0.5);
      const one = q(out.map((x) => ['rung', 'houseLevel', 'collection', 'housewarming'].reduce((p, k) => p + (x.gemSrc26?.[k] ?? 0), 0) / 26), 0.5);
      const tiers = q(out.map((x) => q(x.seasonTiers.slice(0, 6), 0.5)), 0.5);
      console.log(`| ${a.id} | ${SRC.map((k) => med(k).toFixed(1)).join(' | ')} | ${tot.toFixed(1)} | ${one.toFixed(1)} | ${(tot - one).toFixed(1)} | ${tiers} | ${Math.round(q(out.map((x) => x.rp26 / 26), 0.5))} |`);
    }
    process.exit(0);
  }
  const rows = ARCHETYPES.filter((a) => !args.only || String(args.only).split(',').some((k) => a.id.includes(k))).map((a) => runRow(a, CASH_CASE));
  if (args.json) { console.log(JSON.stringify({ CFG, ODDS, rows }, null, 1)); process.exit(0); }
  console.log(`OC Ultra house economy (synthesis), ${RUNS} seeds per row, cash ${CASH_CASE} (${CFG.cashPerMile[CASH_CASE] ?? Number(CASH_CASE)} a mile). Week N = reached during the Nth week of play. Medians unless marked.`);
  console.log(`Cards ${CARDS.length} (decor ${DECOR}); max Style ${MAX_STYLE}; Landmark needs ${CFG.levels[10].style}. Copies to max one card: C ${maxCopies('C')}, R ${maxCopies('R')}, E ${maxCopies('E')}, L ${maxCopies('L')}.`);
  console.log('\n| Player | HL3 | HL5 | HL8 | HL9 | Landmark min / p10 / median / p90 | reached by wk 160 | Masterwork | $ to Landmark | free gems a week | cash a week | last gate before Landmark |');
  console.log('| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |');
  for (const r of rows) console.log(`| ${r.id} | ${wk(r.hl3)} | ${wk(r.hl5)} | ${wk(r.hl8)} | ${wk(r.hl9)} | ${wk(r.lmMin)} / ${wk(r.lmP10)} / **${wk(r.lm)}** / ${wk(r.lmP90)} | ${Math.round(100 * r.reached)}% | ${wk(r.mw)} | ${r.usd == null ? '-' : '$' + r.usd.toFixed(2)} | ${r.freeGemsWk} | ${r.cashWk} | ${r.lastGate} |`);
  console.log('\nThe week each Landmark gate was first met (medians):');
  console.log('| Player | Style | cash in hand | lived-in weeks | venues | miles | all decor | rooms at tier 3 | copies allow the Style |');
  console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const r of rows) console.log(`| ${r.id} | ${['style', 'cash', 'lived', 'venues', 'miles', 'decor', 'rooms', 'copies'].map((k) => wk(r.gates[k])).join(' | ')} |`);
}

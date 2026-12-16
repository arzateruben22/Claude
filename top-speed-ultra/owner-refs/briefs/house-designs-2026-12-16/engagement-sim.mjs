// OC Ultra, the house economy: free-path simulator for the "engagement-first" design (engagement.md).
// Plain Node, no dependencies, deterministic (seeded). Rerun: `node engagement-sim.mjs` (add `--runs=500` for more seeds,
// `--cash=low|mid|high` for the cash-per-mile assumption, `--json` for raw numbers).
//
// What it models: one simulated player per seed, minute-accurate check-ins, chest slots with one unlock at a time, the
// porch (overflow), Mara's Box every 4 h, the 20-chest drive cycle, Heat/Boulevard/Weekly/Legend crates, the Season Road,
// daily goals, streaks, the weekly challenge, venue time and passport rungs, card copies and levels, Spare Parts, Mara's
// Counter, two build crews, house levels with every gate, room tiers, and (for spenders) monthly gem packs, paid crates,
// speed-ups and the early 5th slot / 2nd crew. Cash comes only from driving, goals and the venue job (never from gems or
// crates). Everything numeric is in CFG below: change a number, rerun, read the table.

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const RUNS = Number(args.runs ?? 200);
const CASH_CASE = String(args.cash ?? 'mid');

// ------------------------------------------------------------------------------------------------ the numbers
export const CFG = {
  // cash per ACTIVE mile, all-in (distance 8.05 + clean passes, near misses, speed bonus). An assumption until slice 1
  // measures it from the drive soak: low = Free Drive with little traffic, high = Pursuit / heavy traffic.
  cashPerMile: { low: 10, mid: 16, high: 24 },
  // progress.ts today (unchanged): daily goals, the all-three bonus, the streak, the weekly challenge, the marketer job
  goals: { drive: [[8, 110], [10, 140], [12, 170]], fast: [[15, 120], [20, 150], [25, 180]], venue: [120, 130, 140], allThree: 150, streakPerDay: 20, streakMax: 7 },
  leaseGoals: 6,                                     // a lease week: the weekly challenge done, or this many daily goals that week
  weekly: [{ kind: 'miles', target: 100, cash: 600, rp: 8 }, { kind: 'fast', target: 180, cash: 500, rp: 6 }, { kind: 'venue', target: 30, cash: 500, rp: 6 }],
  marketer: { perMinute: 15, perDay: 400 },          // blended 10/30 a minute, the day's cap 400 (progress.ts MARKETER)
  vvMembership: 1200,
  roadPointsPerMile: 1.15,                           // Free Drive 1, Easy 1, Medium 1.25, Extreme 1.5: a mix
  venuePoints: { perMinute: 0.5, perDay: 50 },
  // free gems (new, all deterministic)
  freeGems: { allThree: 5, weekly: 30, streak7: 15, seasonEvery3Tiers: 12, houseLevel: 50, rung: [20, 40, 80] },
  // gem prices (1 gem = about 1 cent; the packs are flat-rate, no bonus gems)
  gems: { speedPerHour: 10, goldKey: 400, showroom: 1000, slot5: 400, crew2: 500 },
  packs: [[0.99, 100], [1.99, 200], [4.99, 500], [9.99, 1000], [19.99, 2000], [49.99, 5000]],
  // cards
  copiesPerDraw: { C: 3, R: 2, E: 1, L: 1 },
  levelCopies: { C: [2, 4, 8, 16], R: [2, 4, 8, 12], E: [2, 4, 6, 10], L: [1, 2, 4, 6] },
  levelCash: { C: [40, 100, 200, 400], R: [80, 200, 400, 800], E: [200, 400, 800, 1600], L: [400, 800, 1600, 3200] },
  styleBase: { C: 1, R: 2, E: 4, L: 8 },
  partsPerExcess: { C: 0.25, R: 1, E: 5, L: 20 },
  partsPerCopy: { C: 5, R: 15, E: 100, L: 400 },
  directGems: { C: 12, R: 36, E: 150, L: 600 },      // the direct-buy price of one copy (the non-random alternative)
  families: { decor: { C: 16, R: 12, E: 8, L: 4 }, paint: { C: 4, R: 4, E: 3, L: 1 }, outfit: { C: 4, R: 4, E: 3, L: 1 }, emote: { C: 3, R: 3, E: 1, L: 1 }, frame: { C: 3, R: 2, E: 2, L: 1 } },
  boulevardFamilies: ['outfit', 'emote', 'frame'],
  // Mara's Counter: daily cash offers (deterministic; the earned path to a specific card)
  counter: { C: { copies: 3, cash: 300 }, R: { copies: 2, cash: 800 }, E: { copies: 1, cash: 2500, weekday: 0 }, L: { copies: 1, cash: 10000, weekday: 4 } },
  // chests: draws are [count, {C,R,E,L} percent]; minutes to unlock; pool; extras
  chests: {
    shop:      { name: "Mara's Box",      mins: 0,    pool: 'all',       copiesScale: 1 / 3, draws: [[2, { C: 80, R: 19, E: 1, L: 0 }]] },
    road:      { name: 'Road Crate',      mins: 180,  pool: 'all',       draws: [[4, { C: 75, R: 23, E: 1.8, L: 0.2 }]] },
    chrome:    { name: 'Chrome Crate',    mins: 480,  pool: 'all',       draws: [[5, { C: 65, R: 32, E: 2.6, L: 0.4 }], [1, { C: 0, R: 90, E: 9, L: 1 }]] },
    heat:      { name: 'Heat Crate',      mins: 480,  pool: 'all',       draws: [[5, { C: 64, R: 33, E: 2.6, L: 0.4 }], [1, { C: 0, R: 0, E: 95, L: 5 }]] },
    boulevard: { name: 'Boulevard Crate', mins: 240,  pool: 'boulevard', draws: [[3, { C: 67, R: 30, E: 2.6, L: 0.4 }], [1, { C: 0, R: 92, E: 7, L: 1 }]] },
    weekly:    { name: 'Weekly Crate',    mins: 720,  pool: 'all',       parts: 20, draws: [[8, { C: 64, R: 33, E: 2.6, L: 0.4 }], [1, { C: 0, R: 88, E: 10, L: 2 }], [1, { C: 0, R: 0, E: 94, L: 6 }]] },
    legend:    { name: 'Legend Crate',    mins: 1440, pool: 'all',       newLegend: true, draws: [[7, { C: 60, R: 35, E: 4.4, L: 0.6 }], [1, { C: 0, R: 0, E: 0, L: 100 }]] },
    goldkey:   { name: 'Gold Key Crate',  mins: 0,    pool: 'all',       paid: 400, draws: [[5, { C: 50, R: 35, E: 12, L: 3 }], [1, { C: 0, R: 75, E: 20, L: 5 }]] },
    showroom:  { name: 'Showroom Crate',  mins: 0,    pool: 'all',       paid: 1000, draws: [[11, { C: 45, R: 35, E: 15, L: 5 }], [1, { C: 0, R: 0, E: 80, L: 20 }]] },
  },
  driveCycle: 'RRCRRRCRRRRCRRRCRRRL',               // 20 drive chests: 15 Road, 4 Chrome, 1 Legend, then repeat
  milesPerDriveChest: 10,
  porch: 3,
  maraBoxEveryMin: 240, maraBoxMax: 3,              // three wait (12 h): a night's sleep loses nothing
  queueOne: true,                                   // one crate may be queued behind the one unlocking, free
  slotsAt: [[1, 2], [3, 3], [5, 4], [7, 5]],         // [house level, slots]
  season: { days: 28, rpPerTier: 25, tiers: 30, chromeAt: [5, 10, 15, 20, 25], legendAt: [30] },
  // house levels: cash, build minutes, Style needed, and the earned-only gates
  levels: [
    null,
    { name: 'The Studio' },
    { name: 'Fixed Up',      cash: 1000,  mins: 30,   style: 5,   miles: 20 },
    { name: 'The Workbench', cash: 1500,  mins: 120,  style: 20,  miles: 60,   rungs: { lot57: 1 } },
    { name: 'The Lounge',    cash: 2500,  mins: 360,  style: 50,  miles: 150 },
    { name: 'Next Door',     cash: 4000,  mins: 720,  style: 120, miles: 300,  rungs: { stoppage: 1 } },
    { name: 'The Roof Deck', cash: 6000,  mins: 1440, style: 220, miles: 500,  anyRegular: true },
    { name: 'The Back Lot',  cash: 8000,  mins: 2160, style: 340, miles: 800,  heat4: true },
    { name: 'The Showroom',  cash: 10000, mins: 2880, style: 500, miles: 1200, rungs: { lot57: 2, stoppage: 2 } },
    { name: 'The Sign',      cash: 14000, mins: 4320, style: 700, miles: 1800, weeklies: 12 },
    { name: 'Landmark',      cash: 20000, mins: 5760, style: 900, miles: 2500, rungs: { lot57: 3, stoppage: 3 }, weeklies: 26, allDecor: true, allRoomsT3: true },
  ],
  // rooms: the level that opens them; tier 2 and tier 3 cash and minutes (tier 3 also needs house level open + 1)
  rooms: [
    { id: 'studio', open: 1 }, { id: 'trophy', open: 2 }, { id: 'workshop', open: 3 }, { id: 'lounge', open: 4 },
    { id: 'kitchen', open: 5 }, { id: 'roof', open: 6 }, { id: 'garage', open: 7 }, { id: 'showroom', open: 8 },
  ].map((r, i) => ({ ...r, t2: { cash: 800 + 300 * i, mins: 120 + 120 * i }, t3: { cash: 2000 + 700 * i, mins: 480 + 240 * i } })),
  venue: { regularMin: 60, legendMin: 300 },
};

// the players (Monday = day 0). checkins: minutes after midnight; driveShare: the part of the day's miles driven just
// before each check-in; venue time happens before the last check-in.
const PLAYERS = {
  casual:    { days: [1, 3, 6], miles: 20, checkins: [720, 1200], driveShare: [0.3, 0.7], fastSecs: 30, venueP: 0.35, venueMin: 15, heat4P: 0.25 },
  regular:   { days: [0, 1, 3, 4, 5], miles: 45, checkins: [480, 780, 1260], driveShare: [0, 0.33, 0.67], fastSecs: 70, venueP: 0.6, venueMin: 15, heat4P: 0.5 },
  dedicated: { days: [0, 1, 2, 3, 4, 5, 6], miles: 80, checkins: [420, 660, 900, 1140, 1380], driveShare: [0, 0.25, 0.25, 0.25, 0.25], fastSecs: 150, venueP: 0.9, venueMin: 20, heat4P: 0.8 },
};
const ARCHETYPES = [
  { id: 'casual-free',       player: 'casual',    monthlyUsd: 0,     policy: 'free',  adult: true },
  { id: 'regular-free',      player: 'regular',   monthlyUsd: 0,     policy: 'free',  adult: true },
  { id: 'regular-free-u18',  player: 'regular',   monthlyUsd: 0,     policy: 'minor', adult: false },
  { id: 'dedicated-free',    player: 'dedicated', monthlyUsd: 0,     policy: 'free',  adult: true },
  { id: 'regular-$4.99/mo',  player: 'regular',   monthlyUsd: 4.99,  policy: 'spend', adult: true },
  { id: 'regular-$9.99/mo',  player: 'regular',   monthlyUsd: 9.99,  policy: 'spend', adult: true },
  { id: 'regular-$49.99/mo', player: 'regular',   monthlyUsd: 49.99, policy: 'heavy', adult: true },
  { id: 'dedicated-$49.99/mo', player: 'dedicated', monthlyUsd: 49.99, policy: 'heavy', adult: true },
];

// ------------------------------------------------------------------------------------------------ the cards
const RAR = ['C', 'R', 'E', 'L'];
export function buildCards() {
  const cards = [];
  for (const [fam, counts] of Object.entries(CFG.families)) for (const r of RAR) for (let i = 0; i < counts[r]; i++) cards.push({ id: `${fam}-${r}-${i + 1}`, fam, r });
  return cards;
}
const CARDS = buildCards();
const POOLS = {
  all: Object.fromEntries(RAR.map((r) => [r, CARDS.filter((c) => c.r === r)])),
  boulevard: Object.fromEntries(RAR.map((r) => [r, CARDS.filter((c) => c.r === r && CFG.boulevardFamilies.includes(c.fam))])),
};
const maxCopies = (r) => 1 + CFG.levelCopies[r].reduce((a, b) => a + b, 0);
const style = (r, lvl) => CFG.styleBase[r] * lvl;
const MAX_STYLE = CARDS.reduce((s, c) => s + style(c.r, 5), 0);

// ------------------------------------------------------------------------------------------------ RNG
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function pickRarity(odds, u) { let acc = 0; const tot = RAR.reduce((s, r) => s + odds[r], 0); for (const r of RAR) { acc += odds[r] / tot; if (u < acc) return r; } return 'L'; }

// ------------------------------------------------------------------------------------------------ odds tables (exact)
/** the per-chest numbers the odds screen shows: expected copies by rarity, P(at least one Epic+), P(at least one
 *  Legendary), and the chest's value in direct-buy gems */
export function oddsSummary(key) {
  const ch = CFG.chests[key], scale = ch.copiesScale ?? 1;
  let pNoEpicPlus = 1, pNoLeg = 1, value = 0; const exp = { C: 0, R: 0, E: 0, L: 0 };
  for (const [n, odds] of ch.draws) {
    const tot = RAR.reduce((s, r) => s + odds[r], 0);
    for (const r of RAR) { const p = odds[r] / tot; exp[r] += n * p * Math.max(1, Math.round(CFG.copiesPerDraw[r] * scale)); value += n * p * Math.max(1, Math.round(CFG.copiesPerDraw[r] * scale)) * CFG.directGems[r]; }
    pNoEpicPlus *= Math.pow(1 - (odds.E + odds.L) / tot, n); pNoLeg *= Math.pow(1 - odds.L / tot, n);
  }
  return { key, name: ch.name, draws: ch.draws.reduce((s, d) => s + d[0], 0), exp, pEpicPlus: 1 - pNoEpicPlus, pLegend: 1 - pNoLeg, directValue: value, valueRatio: ch.paid ? value / ch.paid : null };
}

// ------------------------------------------------------------------------------------------------ one player
function simulate(arch, seed, cashCase = CASH_CASE, maxWeeks = 160) {
  const P = PLAYERS[arch.player], R = rng(seed), cashPerMile = CFG.cashPerMile[cashCase];
  const s = {
    cash: 0, gemsFree: 0, gemsPaid: 0, usd: 0, miles: 0, rp: 0, weeklies: 0, heat4: false, member: false,
    venueMin: { lot57: 0, stoppage: 0 }, rung: { lot57: 0, stoppage: 0 },
    hl: 1, rooms: CFG.rooms.map(() => 1), crews: [{ until: 0, job: null }], crew2: false, slot5: false,
    slots: [], unlocking: null, queued: null, porch: [], mailbox: [], pendingMiles: 0, cycle: 0, maraNext: 0, maraHeld: 1,
    styleAt: {}, openedPre: {}, copiesPre: { C: 0, R: 0, E: 0, L: 0 }, cards: new Map(), parts: 0, style: 0, decor: 0, maraAnchor: 0, streak: { count: 0, last: -9, saverWeek: -1 },
    season: { tier: 0, rp: 0, idx: -1 }, gemSrc: {}, gemSrc26: null, rp26: 0, seasonTiers: [], opened: {}, freeGemsEarned: 0, cashEarned: 0,
    at: { hl: Array(11).fill(null), landmark: null, masterwork: null }, gates: {},
  };
  const cardOf = (id) => { let c = s.cards.get(id); if (!c) { c = { lvl: 0, copies: 0 }; s.cards.set(id, c); } return c; };
  const card = Object.fromEntries(CARDS.map((c) => [c.id, c]));
  const slotsN = () => Math.max(s.slot5 ? 5 : 0, CFG.slotsAt.filter(([h]) => s.hl >= h).pop()[1]);
  const gems = () => s.gemsFree + s.gemsPaid;
  const spendGems = (n) => { if (gems() < n) return false; const f = Math.min(s.gemsFree, n); s.gemsFree -= f; s.gemsPaid -= n - f; return true; };
  const addGems = (n, src) => { s.gemsFree += n; s.freeGemsEarned += n; s.gemSrc[src] = (s.gemSrc[src] ?? 0) + n; };
  const curStyle = () => s.style;
  const decorFound = () => s.decor;
  let maxed = 0;
  const allMax = () => maxed === CARDS.length;
  const levelUp = (id, c) => { c.lvl++; s.style += CFG.styleBase[card[id].r]; if (c.lvl === 5) maxed++; };

  function addCopies(id, n) {
    const c = cardOf(id), r = card[id].r;
    if (c.lvl === 0) { levelUp(id, c); n -= 1; if (card[id].fam === 'decor') s.decor++; }
    c.copies += n;
    // copies beyond what maxing still needs become Spare Parts
    const need = CFG.levelCopies[r].slice(c.lvl - 1).reduce((a, b) => a + b, 0);
    if (c.copies > need) { s.parts += (c.copies - need) * CFG.partsPerExcess[r]; c.copies = need; }
  }
  function openChest(key) {
    const ch = CFG.chests[key], pool = POOLS[ch.pool], scale = ch.copiesScale ?? 1;
    s.opened[key] = (s.opened[key] ?? 0) + 1;
    if (s.at.hl[10] == null) s.openedPre[key] = (s.openedPre[key] ?? 0) + 1;
    for (const [n, odds] of ch.draws) for (let i = 0; i < n; i++) {
      const r = pickRarity(odds, R());
      let list = pool[r];
      if (ch.newLegend && odds.L === 100) { const unfound = list.filter((c) => !s.cards.get(c.id)?.lvl); if (unfound.length) list = unfound; }
      const c = list[Math.floor(R() * list.length)];
      addCopies(c.id, Math.max(1, Math.round(CFG.copiesPerDraw[r] * scale)));
      if (s.at.hl[10] == null) s.copiesPre[r] += Math.max(1, Math.round(CFG.copiesPerDraw[r] * scale));
    }
    if (ch.parts) s.parts += ch.parts;
  }
  // a crate earned: a free slot, else the porch; a drive crate waits (the cycle pauses) when both are full, and any
  // other crate (Heat, Boulevard, Weekly, Season) is never lost: it waits in the mailbox
  function earnChest(key, t, drive = false) {
    if (s.slots.length < slotsN()) { s.slots.push(key); return true; }
    if (s.porch.length < CFG.porch) { s.porch.push(key); return true; }
    if (drive) return false;
    s.mailbox.push(key); return true;
  }
  function refill() {
    while (s.slots.length < slotsN() && (s.porch.length || s.mailbox.length)) s.slots.push(s.porch.length ? s.porch.shift() : s.mailbox.shift());
    while (s.porch.length < CFG.porch && s.mailbox.length) s.porch.push(s.mailbox.shift());
  }
  const roomT3Done = () => s.rooms.every((t) => t === 3);
  function hlReady(n) {
    const L = CFG.levels[n]; if (!L) return false;
    const g = {
      cash: s.cash >= L.cash, style: curStyle() >= L.style, miles: s.miles >= L.miles,
      rungs: !L.rungs || Object.entries(L.rungs).every(([v, k]) => s.rung[v] >= k),
      anyRegular: !L.anyRegular || s.rung.lot57 >= 2 || s.rung.stoppage >= 2,
      heat4: !L.heat4 || s.heat4, weeklies: !L.weeklies || s.weeklies >= L.weeklies,
      allDecor: !L.allDecor || decorFound() === 40, rooms: !L.allRoomsT3 || roomT3Done(),
    };
    return g;
  }
  const building = (job) => s.crews.some((c) => c.job === job);
  // the cash the next house level is waiting for, once everything else it needs is in place (0 otherwise)
  function reserveFor() {
    const n = s.hl + 1; if (n > 10) return 0;
    const g = hlReady(n);
    return Object.entries(g).every(([k, v]) => v || k === 'cash' || k === 'rooms') ? CFG.levels[n].cash : 0;
  }
  // the cash of the cheapest room tier that can be built now (rooms at tier 3 are a Landmark gate)
  function roomNeed() {
    let m = 0;
    CFG.rooms.forEach((rm, i) => { if (s.hl < rm.open || s.rooms[i] === 3) return; const next = s.rooms[i] + 1; if (next === 3 && s.hl < rm.open + 1) return; const c = (next === 2 ? rm.t2 : rm.t3).cash; if (!m || c < m) m = c; });
    return m;
  }
  function tryBuilds(t, week) {
    if (s.crews.length < 2 && (s.hl >= 6 || s.crew2)) s.crews.push({ until: 0, job: null });
    for (const crew of s.crews) {
      if (crew.job) continue;
      // 1. the next house level
      const n = s.hl + 1;
      if (n <= 10 && !building('hl')) {
        const g = hlReady(n);
        if (n === 10) for (const k of ['cash', 'rooms']) if (g[k] && s.gates[k] == null) s.gates[k] = week;
        if (Object.values(g).every(Boolean)) { s.cash -= CFG.levels[n].cash; crew.job = 'hl'; crew.until = t + CFG.levels[n].mins; continue; }
      }
      // 2. a room tier, cheapest first, keeping the next level's cash once it is the only thing missing
      const reserve = reserveFor();
      let best = null;
      CFG.rooms.forEach((rm, i) => {
        if (s.hl < rm.open || s.rooms[i] === 3 || building('room' + i)) return;
        const next = s.rooms[i] + 1; if (next === 3 && s.hl < rm.open + 1) return;
        const spec = next === 2 ? rm.t2 : rm.t3;
        if (s.cash >= spec.cash + reserve && (!best || spec.cash < best.spec.cash)) best = { i, spec, next };
      });
      if (best) { s.cash -= best.spec.cash; crew.job = 'room' + best.i; crew.until = t + best.spec.mins; crew.tier = best.next; }
    }
  }
  function finishBuilds(t, week) {
    for (const crew of s.crews) if (crew.job && crew.until <= t) {
      if (crew.job === 'hl') { s.hl++; s.at.hl[s.hl] = week; addGems(CFG.freeGems.houseLevel, 'houseLevel'); if (s.hl === 10) s.at.landmark = week; }
      else s.rooms[Number(crew.job.slice(4))] = crew.tier;
      crew.job = null;
    }
  }
  // card levels: while Style is short of the next house level, every coin goes to the best Style per cash; after that
  // only cash beyond the level's reserve (plus a 2,000 float for rooms) does; after Landmark, everything does
  function upgradeCards() {
    const n = s.hl + 1, target = n <= 10 ? CFG.levels[n].style : Infinity;
    for (;;) {
      const keep = s.hl >= 10 ? 0 : curStyle() < target ? 0 : reserveFor() + roomNeed() + 2000;
      let best = null;
      for (const [id, c] of s.cards) {
        if (c.lvl === 0 || c.lvl === 5) continue;
        const r = card[id].r, need = CFG.levelCopies[r][c.lvl - 1], cost = CFG.levelCash[r][c.lvl - 1];
        if (c.copies < need || s.cash < cost + keep) continue;
        const ratio = CFG.styleBase[r] / cost;
        if (!best || ratio > best.ratio) best = { id, c, r, need, cost, ratio };
      }
      if (!best) break;
      best.c.copies -= best.need; levelUp(best.id, best.c); s.cash -= best.cost;
    }
  }
  function useParts() {
    // Spare Parts buy a copy of the card closest to its next level (cheapest first)
    for (;;) {
      let best = null;
      for (const [id, c] of s.cards) {
        if (c.lvl === 0 || c.lvl === 5) continue;
        const r = card[id].r, need = CFG.levelCopies[r][c.lvl - 1] - c.copies, cost = CFG.partsPerCopy[r];
        if (need <= 0 || s.parts < cost) continue;
        if (!best || need * cost < best.score) best = { id, r, cost, score: need * cost };
      }
      if (!best) break;
      s.parts -= best.cost; addCopies(best.id, 1);
    }
  }
  function counter(day) {
    // Mara's Counter: today's offers (seeded per day, the same for everyone that day); bought only for a card that is
    // short of copies for its next level, and only with cash beyond the next level's reserve plus a 5,000 float
    const dr = rng(day * 7919 + 17), keep = reserveFor() + 5000;
    for (const r of RAR) {
      const o = CFG.counter[r]; if (o.weekday !== undefined && day % 7 !== o.weekday) continue;
      const list = POOLS.all[r], c = list[Math.floor(dr() * list.length)], have = s.cards.get(c.id);
      if (have && (have.lvl === 5 || have.copies >= CFG.levelCopies[r][have.lvl - 1])) continue;
      if (s.cash >= o.cash + keep) { s.cash -= o.cash; addCopies(c.id, o.copies); }
    }
  }
  // the bench: a finished unlock opens; the crate queued behind it started by itself at that moment
  const minsOf = (k) => CFG.chests[k].mins;
  const openUnlocked = (u) => { openChest(u.key); s.slots.splice(s.slots.indexOf(u.key), 1); };
  function advanceBench(t) {
    while (s.unlocking && s.unlocking.until <= t) {
      const at = s.unlocking.until; openUnlocked(s.unlocking); s.unlocking = null;
      if (s.queued) { const k = s.queued; s.queued = null; s.unlocking = { key: k, until: at + minsOf(k) }; }
    }
  }
  // speed up the crate that is unlocking (then the next) while other crates wait and the gems last; the queued crate
  // then starts at once
  function speedChests(t, floor = 0) {
    advanceBench(t);
    for (;;) {
      if (!s.unlocking || s.slots.length + s.porch.length + s.mailbox.length <= 1) return;
      const cost = Math.max(1, Math.ceil((s.unlocking.until - t) / 60 * CFG.gems.speedPerHour));
      if (gems() - cost < floor || !spendGems(cost)) return;
      s.unlocking.until = t; advanceBench(t); refill();
      if (!s.unlocking && s.slots.length) { const key = s.slots.slice().sort((a, b) => minsOf(a) - minsOf(b))[0]; s.unlocking = { key, until: t + minsOf(key) }; }
    }
  }
  function gemPolicy(t) {
    const pol = arch.policy;
    if (pol === 'minor') {
      // no paid crates under 18: gems speed up a chest only when the porch is full (a drive chest would wait otherwise)
      if (s.porch.length >= CFG.porch) speedChests(t);
      return;
    }
    if (pol === 'free') { if (arch.adult) while (gems() >= CFG.chests.showroom.paid) { spendGems(CFG.chests.showroom.paid); openChest('showroom'); } return; }
    // spenders: the early 5th slot, then time (chest unlocks, then house builds for the heavy), then Showroom Crates
    if (!s.slot5 && s.hl < 7 && spendGems(CFG.gems.slot5)) s.slot5 = true;
    if (pol === 'heavy' && !s.crew2 && s.hl < 6 && spendGems(CFG.gems.crew2)) s.crew2 = true;
    speedChests(t);
    if (pol === 'heavy') for (const crew of s.crews) if (crew.job) { const cost = Math.ceil((crew.until - t) / 60 * CFG.gems.speedPerHour); if (cost > 0 && gems() >= cost) { spendGems(cost); crew.until = t; } }
    if (pol === 'heavy') while (gems() >= CFG.chests.showroom.paid + 600) { spendGems(CFG.chests.showroom.paid); openChest('showroom'); }
  }

  const days = maxWeeks * 7;
  for (let day = 0; day < days; day++) {
    const week = Math.floor(day / 7), wd = day % 7, plays = P.days.includes(wd), base = day * 1440;
    // a new week: the weekly challenge
    if (wd === 0) { if (s.week && !s.week.lease && s.week.goals >= CFG.leaseGoals) s.weeklies++; s.week = { kind: CFG.weekly[week % 3], miles: 0, fast: 0, venue: 0, done: false, goals: 0, lease: false }; }
    // a new season
    if (day === 26 * 7) { s.gemSrc26 = { ...s.gemSrc }; s.rp26 = s.rp; }
    const si = Math.floor(day / CFG.season.days); if (si !== s.season.idx) { if (s.season.idx >= 0) s.seasonTiers.push(s.season.tier); s.season = { tier: 0, rp: 0, idx: si }; }
    // the monthly gem pack (spenders), on the first day of each 30-day month
    if (arch.monthlyUsd > 0 && day % 30 === 0) { const pk = CFG.packs.find(([usd]) => usd === arch.monthlyUsd); s.gemsPaid += pk[1]; s.usd += pk[0]; }
    if (!plays) { if (wd === 6) { weekEnd(week); s.styleAt[week + 1] = s.style; } continue; }
    // today's goals
    const dg = CFG.goals.drive[(day * 31 + 7) % 3], fg = CFG.goals.fast[(day * 17 + 3) % 3], vCash = CFG.goals.venue[(day * 13 + 1) % 3];
    const venueToday = R() < P.venueP, heat4Today = R() < P.heat4P;
    let goalsDone = 0, goalCash = 0;
    if (P.miles >= dg[0]) { goalsDone++; goalCash += dg[1]; }
    if (P.fastSecs >= fg[0]) { goalsDone++; goalCash += fg[1]; }
    if (venueToday) { goalsDone++; goalCash += vCash; }
    P.checkins.forEach((m, k) => {
      const t = base + m, last = k === P.checkins.length - 1;
      // drive before this check-in
      const mi = P.miles * P.driveShare[k];
      if (mi > 0) {
        s.miles += mi; s.week.miles += mi; const earned = mi * cashPerMile; s.cash += earned; s.cashEarned += earned; addRP(mi * CFG.roadPointsPerMile);
        s.pendingMiles += mi;
        while (s.pendingMiles >= CFG.milesPerDriveChest) {
          const key = { R: 'road', C: 'chrome', L: 'legend' }[CFG.driveCycle[s.cycle % CFG.driveCycle.length]];
          if (!earnChest(key, t, true)) { s.pendingMiles = Math.min(s.pendingMiles, CFG.milesPerDriveChest); break; }
          s.cycle++; s.pendingMiles -= CFG.milesPerDriveChest;
        }
        if (heat4Today && last) { s.heat4 = true; earnChest('heat', t); }
      }
      if (last) {
        s.week.fast += P.fastSecs;
        if (venueToday) venueVisit(P.venueMin, t);
        // goals pay at the end of the day's play
        s.cash += goalCash; s.cashEarned += goalCash; addRP(2 * goalsDone);
        if (goalsDone === 3) { s.cash += CFG.goals.allThree; s.cashEarned += CFG.goals.allThree; addGems(CFG.freeGems.allThree, 'allThree'); }
        if (goalsDone > 0) streak(day);
        s.week.goals += goalsDone;
        if (venueToday) earnChest('boulevard', t);
        checkWeekly(t);
      }
      checkin(t, week, last, day);
    });
    if (wd === 6) { weekEnd(week); s.styleAt[week + 1] = s.style; }
    if (s.at.landmark != null && (s.at.masterwork != null || week > maxWeeks)) break;
  }
  return s;

  function venueVisit(mins, t) {
    // Diamond Boulevard is open to all; Vega & Vinnie's: the first visit is the guest pass, then the membership (1,200
    // cash, once, when there is cash beyond the next level's reserve); the player goes where they have spent less time
    if (s.rung.stoppage >= 1 && !s.member && s.cash >= CFG.vvMembership + reserveFor() + 1000) { s.cash -= CFG.vvMembership; s.member = true; }
    const canVV = s.member || s.rung.stoppage === 0;
    const where = s.rung.lot57 === 0 ? 'lot57' : canVV && (s.rung.stoppage === 0 || s.venueMin.stoppage <= s.venueMin.lot57) ? 'stoppage' : 'lot57';
    s.venueMin[where] += mins; s.week.venue += mins;
    addRP(Math.min(CFG.venuePoints.perDay, mins * CFG.venuePoints.perMinute));
    if (where === 'stoppage' && s.member) { const m = Math.min(CFG.marketer.perDay, mins * CFG.marketer.perMinute); s.cash += m; s.cashEarned += m; }
    const before = s.rung[where];
    let rung = 1; if (s.venueMin[where] >= CFG.venue.regularMin) rung = 2; if (s.venueMin[where] >= CFG.venue.legendMin) rung = 3;
    for (let k = before + 1; k <= rung; k++) { addGems(CFG.freeGems.rung[k - 1], 'rung'); earnChest('boulevard', t); }
    s.rung[where] = Math.max(before, rung);
  }
  function addRP(n) {
    s.rp += n; s.season.rp += n;
    while (s.season.tier < CFG.season.tiers && s.season.rp >= (s.season.tier + 1) * CFG.season.rpPerTier) {
      s.season.tier++;
      const tr = s.season.tier;
      if (tr % 3 === 0) addGems(CFG.freeGems.seasonEvery3Tiers, 'season');
      if (CFG.season.chromeAt.includes(tr)) earnChest('chrome', 0);
      if (CFG.season.legendAt.includes(tr)) earnChest('legend', 0);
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
    if (st.count % 7 === 0) addGems(CFG.freeGems.streak7, 'streak7');
  }
  function checkWeekly(t) {
    const w = s.week; if (w.done) return;
    const v = w.kind.kind === 'miles' ? w.miles : w.kind.kind === 'fast' ? w.fast : w.venue;
    if (v >= w.kind.target) { w.done = true; w.lease = true; s.weeklies++; s.cash += w.kind.cash; s.cashEarned += w.kind.cash; addGems(CFG.freeGems.weekly, 'weekly'); addRP(w.kind.rp); earnChest('weekly', t); }
  }
  function weekEnd() { /* the weekly resets on Monday (above) */ }
  function checkin(t, week, last, day) {
    finishBuilds(t, week);
    // Mara's Box: one every 4 h, at most 3 waiting; opened at once
    { const add = Math.floor((t - s.maraAnchor) / CFG.maraBoxEveryMin); if (add > 0) { s.maraHeld = Math.min(CFG.maraBoxMax, s.maraHeld + add); s.maraAnchor = s.maraHeld === CFG.maraBoxMax ? t : s.maraAnchor + add * CFG.maraBoxEveryMin; } }
    while (s.maraHeld > 0) { s.maraHeld--; openChest('shop'); }
    advanceBench(t); refill();
    gemPolicy(t);
    // a finished unlock opens; the porch moves into free slots; the next unlock starts
    // the bench: the crate unlocking, and the one queued behind it (it starts by itself when the first finishes)
    advanceBench(t);
    refill();
    const pick = (list) => list.slice().sort((a, b) => (last ? minsOf(b) - minsOf(a) : minsOf(a) - minsOf(b)))[0];
    if (!s.unlocking && s.slots.length) { s.queued = null; const key = pick(s.slots); s.unlocking = { key, until: t + minsOf(key) }; }
    if (CFG.queueOne && s.unlocking && !s.queued) { const rest = s.slots.slice(); rest.splice(rest.indexOf(s.unlocking.key), 1); if (rest.length) s.queued = pick(rest); }
    useParts();
    tryBuilds(t, week);
    upgradeCards();
    tryBuilds(t, week);
    counter(day);
    if (s.at.landmark != null && s.at.masterwork == null && allMax()) s.at.masterwork = week;
    { const L = CFG.levels[10], gg = s.gates; if (gg.style == null && curStyle() >= L.style) gg.style = week; if (gg.weeklies == null && s.weeklies >= L.weeklies) gg.weeklies = week;
      if (gg.rungs == null && s.rung.lot57 >= 3 && s.rung.stoppage >= 3) gg.rungs = week; if (gg.miles == null && s.miles >= L.miles) gg.miles = week; if (gg.allDecor == null && decorFound() === 40) gg.allDecor = week; }
  }
}

// ------------------------------------------------------------------------------------------------ run it
const q = (xs, p) => { const a = xs.filter((x) => x != null).sort((x, y) => x - y); if (!a.length) return null; return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
const fmt = (x) => (x == null ? '>160' : String(x + 1));   // weeks are counted from 1 (week 1 is the first week)
function runAll(cashCase) {
  const rows = [];
  for (const arch of ARCHETYPES) {
    const out = []; for (let i = 0; i < RUNS; i++) out.push(simulate(arch, 1000 + i, cashCase));
    const hl = (n) => out.map((s) => s.at.hl[n]);
    const lm = out.map((s) => s.at.landmark), mw = out.map((s) => s.at.masterwork);
    const usdTo = out.map((s) => (s.at.landmark == null ? null : Math.round(arch.monthlyUsd * Math.ceil((s.at.landmark * 7 + 1) / 30) * 100) / 100));
    const gate = (k) => q(out.map((s) => s.gates[k] ?? null), 0.5);
    const free26 = q(out.map((s) => s.freeGemsEarned / Math.max(1, Math.min(160, (s.at.masterwork ?? s.at.landmark ?? 160)))), 0.5);
    rows.push({ id: arch.id, hl3: q(hl(3), 0.5), hl5: q(hl(5), 0.5), hl8: q(hl(8), 0.5), hl9: q(hl(9), 0.5), lmP10: q(lm, 0.1), lm: q(lm, 0.5), lmP90: q(lm, 0.9), reached: out.filter((s) => s.at.landmark != null).length / out.length,
      mw: q(mw, 0.5), usdToLandmark: q(usdTo, 0.5), freeGemsPerWeek: Math.round(free26), cashPerWeek: Math.round(q(out.map((s) => s.cashEarned / Math.max(1, (s.at.masterwork ?? s.at.landmark ?? 160))), 0.5)),
      gateStyle: gate('style'), gateCash: gate('cash'), gateWeeklies: gate('weeklies'), gateRungs: gate('rungs'), gateMiles: gate('miles'), gateDecor: gate('allDecor'), gateRooms: gate('rooms'),
      paidCratesBy52: q(out.map((s) => s.opened.showroom ?? 0), 0.5) });
  }
  return rows;
}

const ODDS = Object.keys(CFG.chests).map(oddsSummary);
// --odds: the exact table the odds screen shows (per draw: rarity chance, and each card's chance = rarity / cards of it)
if (args.odds) {
  console.log('| Crate | Draws | Common | Rare | Epic | Legendary | Each Common / Rare / Epic / Legendary card, per draw | P(at least 1 Epic+) | P(at least 1 Legendary) |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const [key, ch] of Object.entries(CFG.chests)) {
    const pool = POOLS[ch.pool], o = oddsSummary(key);
    ch.draws.forEach(([n, odds], i) => {
      const per = RAR.map((r) => (odds[r] ? (odds[r] / pool[r].length).toFixed(r === 'C' || r === 'R' ? 2 : 3) + '%' : '-')).join(' / ');
      console.log(`| ${i ? '' : ch.name + (ch.paid ? ` (${ch.paid} gems)` : '')} | ${n} | ${odds.C}% | ${odds.R}% | ${odds.E}% | ${odds.L}%${ch.newLegend && odds.L === 100 ? ' (one you lack first)' : ''} | ${per} | ${i ? '' : (100 * o.pEpicPlus).toFixed(1) + '%'} | ${i ? '' : (100 * o.pLegend).toFixed(1) + '%'} |`);
    });
  }
  process.exit(0);
}
// --mc=<crate>: open a million of that crate with the game's own draw code and compare with the table (chi-square)
if (args.mc) {
  const key = String(args.mc), ch = CFG.chests[key], R = rng(42), N = Number(args.n ?? 1e6);
  for (const [n, odds] of ch.draws) {
    const tot = RAR.reduce((a, r) => a + odds[r], 0), cnt = { C: 0, R: 0, E: 0, L: 0 };
    for (let i = 0; i < N * n; i++) cnt[pickRarity(odds, R())]++;
    let chi = 0, df = 0;
    for (const r of RAR) { const e = N * n * odds[r] / tot; if (e > 0) { chi += (cnt[r] - e) ** 2 / e; df++; } }
    console.log(`${ch.name}: ${n} draw(s) x ${N}: ` + RAR.map((r) => `${r} ${(100 * cnt[r] / (N * n)).toFixed(3)}% (table ${odds[r]}%)`).join(', ') + `; chi-square ${chi.toFixed(2)} on ${df - 1} df`);
  }
  process.exit(0);
}
// --check: the economy's rules as assertions (a slice-1 test runs the same); exits 1 on any failure
if (args.check) {
  const fail = [];
  for (const [key, ch] of Object.entries(CFG.chests)) for (const [, odds] of ch.draws) { const t = RAR.reduce((a, r) => a + odds[r], 0); if (Math.abs(t - 100) > 1e-9) fail.push(`${key}: odds sum ${t}`); }
  for (const [key, ch] of Object.entries(CFG.chests)) if (ch.paid && ch.pool !== 'all') fail.push(`${key}: a paid crate must draw from the same pool as the free ones`);
  for (const [key, ch] of Object.entries(CFG.chests)) if (ch.paid && ch.paid % 100) fail.push(`${key}: a paid crate's price must be a multiple of 100 gems (no stranded gems against a pack)`);
  const src = (await import('node:fs')).readFileSync(new URL(import.meta.url), 'utf8');
  const body = (name) => { const i = src.indexOf('function ' + name + '('); return src.slice(i, src.indexOf('\n  }\n', i)); };
  for (const fn of ['openChest', 'addCopies', 'spendGems', 'speedChests', 'gemPolicy']) if (/s\.cash\s*\+=|cashEarned/.test(body(fn))) fail.push(`${fn} touches cash`);
  const reg = ARCHETYPES.find((a) => a.id === 'regular-free'), u18 = ARCHETYPES.find((a) => a.id === 'regular-free-u18');
  for (const cc of ['low', 'mid', 'high']) for (const a of [reg, u18]) {
    const lm = []; for (let i = 0; i < 40; i++) lm.push(simulate(a, 5000 + i, cc).at.landmark);
    const p90 = q(lm, 0.9); if (p90 == null || p90 > 52) fail.push(`${a.id} (${cc} cash): Landmark p90 ${p90 ?? '>160'} weeks, over 52`);
  }
  const heavy = ARCHETYPES.find((a) => a.id === 'regular-$49.99/mo'); { const lm = []; for (let i = 0; i < 40; i++) lm.push(simulate(heavy, 6000 + i).at.landmark); if (q(lm, 0.1) < CFG.levels[10].weeklies) fail.push('a spender reached Landmark before the lease weeks allow'); }
  console.log(fail.length ? 'FAIL\n' + fail.join('\n') : 'PASS: odds sum to 100; paid crates share the free pool and cost multiples of 100 gems; no crate or gem path adds cash; regular free and under-18 players reach Landmark within 52 weeks at p90 at low, mid and high cash; no spender beats the lease-week floor');
  process.exit(fail.length ? 1 : 0);
}
// --gems: free gems per week by source over the first 26 weeks (median of the seeds), and Season Road tiers per season
if (args.gems) {
  const SRC = ['allThree', 'weekly', 'streak7', 'season', 'rung', 'houseLevel'];
  console.log('| Player | ' + SRC.join(' | ') + ' | total / wk | of which one-off (rung + houseLevel) | Season Road tiers per season (median) | Road Points / wk |');
  console.log('| --- | ' + SRC.map(() => '---').join(' | ') + ' | --- | --- | --- | --- |');
  for (const a of ARCHETYPES.filter((x) => x.monthlyUsd === 0)) {
    const out = []; for (let i = 0; i < RUNS; i++) out.push(simulate(a, 1000 + i, CASH_CASE));
    const med = (k) => q(out.map((x) => (x.gemSrc26?.[k] ?? 0) / 26), 0.5);
    const tot = q(out.map((x) => Object.values(x.gemSrc26 ?? {}).reduce((p, v) => p + v, 0) / 26), 0.5);
    const one = q(out.map((x) => ((x.gemSrc26?.rung ?? 0) + (x.gemSrc26?.houseLevel ?? 0)) / 26), 0.5);
    const tiers = q(out.map((x) => q(x.seasonTiers.slice(0, 6), 0.5)), 0.5);
    console.log('| ' + a.id + ' | ' + SRC.map((k) => med(k).toFixed(1)).join(' | ') + ' | ' + tot.toFixed(1) + ' | ' + one.toFixed(1) + ' | ' + tiers + ' | ' + Math.round(q(out.map((x) => x.rp26 / 26), 0.5)) + ' |');
  }
  process.exit(0);
}
if (args.debug) { for (const a of ARCHETYPES) { const x = simulate(a, 1001); const wk = x.at.landmark ?? 160; console.log(a.id, 'style@12/24/36/48/60', [12, 24, 36, 48, 60].map((w) => x.styleAt[w] ?? 'done'), 'landmark wk', x.at.landmark, 'per week opened', Object.fromEntries(Object.entries(x.openedPre).map(([k, v]) => [k, +(v / wk).toFixed(1)])), 'copies/wk', Object.fromEntries(Object.entries(x.copiesPre).map(([k, v]) => [k, +(v / wk).toFixed(1)]))); } process.exit(0); }
if (args.json) { console.log(JSON.stringify({ CFG, ODDS, rows: runAll(CASH_CASE) }, null, 1)); process.exit(0); }

console.log(`OC Ultra house economy, free-path simulation. ${RUNS} seeds per player, cash ${CASH_CASE} (${CFG.cashPerMile[CASH_CASE]} cash per active mile). Week N = reached during the Nth week of play (week 1 is the first). Medians unless marked.`);
console.log(`Cards: ${CARDS.length} (max Style ${MAX_STYLE}); copies to max one card: C ${maxCopies('C')}, R ${maxCopies('R')}, E ${maxCopies('E')}, L ${maxCopies('L')}.`);
console.log('\nChest value check (expected copies; P(>=1 Epic or better); P(>=1 Legendary); direct-buy gem value; paid crates: value per gem spent)');
for (const o of ODDS) console.log(`  ${o.name.padEnd(16)} draws ${String(o.draws).padStart(2)}  C ${o.exp.C.toFixed(2).padStart(5)} R ${o.exp.R.toFixed(2).padStart(5)} E ${o.exp.E.toFixed(2).padStart(4)} L ${o.exp.L.toFixed(3).padStart(5)}  P(E+) ${(100 * o.pEpicPlus).toFixed(1).padStart(5)}%  P(L) ${(100 * o.pLegend).toFixed(1).padStart(5)}%  value ${Math.round(o.directValue).toString().padStart(4)} gems${o.valueRatio ? `  ratio ${o.valueRatio.toFixed(2)}x` : ''}`);
const rows = runAll(CASH_CASE);
console.log('\n| Player | HL3 | HL5 | HL8 | HL9 | Landmark p10 / median / p90 (weeks) | reached by wk 160 | Masterwork | $ to Landmark | free gems/wk | cash/wk | HL10 gates met (style, cash, weeklies, venues, miles, decor, rooms) |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of rows) console.log(`| ${r.id} | ${fmt(r.hl3)} | ${fmt(r.hl5)} | ${fmt(r.hl8)} | ${fmt(r.hl9)} | ${fmt(r.lmP10)} / ${fmt(r.lm)} / ${fmt(r.lmP90)} | ${Math.round(100 * r.reached)}% | ${fmt(r.mw)} | ${r.usdToLandmark == null ? '-' : '$' + r.usdToLandmark.toFixed(2)} | ${r.freeGemsPerWeek} | ${r.cashPerWeek} | ${[r.gateStyle, r.gateCash, r.gateWeeklies, r.gateRungs, r.gateMiles, r.gateDecor, r.gateRooms].map(fmt).join(', ')} |`);

// The house's saves (PROJECT_OC_HOUSE.md section 13.2): localStorage 'tsu.house' v1 and 'tsu.gems' v1. Loading checks
// every field (a hand-edited or damaged save never throws and never grows a crate), rebuilds the sealed-copy counts from
// the crates themselves, and migrates by version through a table, as progress.ts does. A save from a newer version
// loads read-only: an older build never overwrites it. Style and every gate are derived, never stored.
import { CRATE_IDS, D, cardDef } from './config';
import { countPending } from './crates';
import { freshGems } from './gems';
import { RARITIES, type Rarity, type CrateId, type CrateSrc, type Draw, type GemLedgerEntry, type GemSave, type HeldCrate, type HouseSave, type RoomId, type StorageLike, type WeekState } from './types';

export const HOUSE_KEY = 'tsu.house';
export const GEMS_KEY = 'tsu.gems';
export const HOUSE_VERSION = 1;
export const GEMS_VERSION = 1;

const num = (v: unknown, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
const nat = (v: unknown, d = 0) => Math.max(0, Math.floor(num(v, d)));
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const SRCS: CrateSrc[] = ['mara', 'drive', 'heat', 'venue', 'rung', 'weekly', 'livedin', 'season', 'welcome', 'gems'];

export function freshHouse(seed: number, now: number, seasonId: number): HouseSave {
  return {
    v: 1, seed: seed >>> 0 || 1, keyAt: null, hl: 1,
    rooms: Object.fromEntries(D.rooms.map((r) => [r.id, 1])) as Record<RoomId, 1 | 2 | 3>,
    crews: [{ job: null, startedAt: 0, until: 0 }], earlySlot: false, earlyCrew: false,
    slots: [], porch: [], mailbox: [], bought: [], serial: 0,
    drive: { idx: 0, milesSeen: 0, pending: 0 }, maraBox: { held: 0, anchor: now }, pity: { E: 0, L: 0 },
    cards: {}, pending: {}, parts: 0, placed: {}, weeks: {},
    season: { id: seasonId, rpAtStart: 0, tier: 0 }, counter: { bought: [] }, heatDay: '', collections: [],
    friends: Object.fromEntries(D.friends.map((f) => [f.id, { pts: 0, lvl: 1 as const, last: '' }])),
    plaques: [], seenOdds: {}, migrated: { homes: 'no', welcome: false },
    rungs: { lot57: 0, stoppage: 0 }, heat4: false,
  };
}

function draw(v: unknown): Draw | null {
  const o = obj(v);
  if (typeof o.card === 'string') return cardDef(o.card) ? { card: o.card } : null;
  if (typeof o.parts === 'string' && (RARITIES as readonly string[]).includes(o.parts)) return { parts: o.parts as Rarity };
  return null;
}
function crate(v: unknown): HeldCrate | null {
  const o = obj(v);
  if (!CRATE_IDS.includes(o.crate as CrateId)) return null;
  const contents = Array.isArray(o.contents) ? o.contents.map(draw) : [];
  if (contents.some((d) => d === null)) return null;                     // a card that no longer exists: drop the crate rather than guess
  const state = o.state === 'unlocking' || o.state === 'ready' ? o.state : 'sealed';
  return { uid: nat(o.uid), crate: o.crate as CrateId, earnedAt: num(o.earnedAt), src: SRCS.includes(o.src as CrateSrc) ? (o.src as CrateSrc) : 'drive', oddsVersion: str(o.oddsVersion), contents: contents as Draw[], state, until: num(o.until) };
}
const crates = (v: unknown) => (Array.isArray(v) ? v.map(crate).filter((c): c is HeldCrate => !!c) : []);

/** a saved house (v1) into this version's shape, every field checked */
function sanitizeHouse(r: Record<string, unknown>, now: number, seasonId: number): HouseSave {
  const s = freshHouse(nat(r.seed, 1), now, seasonId);
  s.keyAt = typeof r.keyAt === 'number' && isFinite(r.keyAt) ? r.keyAt : null;
  s.hl = Math.max(1, Math.min(10, nat(r.hl, 1)));
  const rooms = obj(r.rooms);
  for (const rm of D.rooms) { const t = nat(rooms[rm.id], 1); s.rooms[rm.id] = (t >= 1 && t <= 3 ? t : 1) as 1 | 2 | 3; }
  if (Array.isArray(r.crews) && r.crews.length) s.crews = r.crews.slice(0, 2).map((c) => {
    const o = obj(c), j = obj(o.job);
    const job = j.kind === 'hl' ? { kind: 'hl' as const } : j.kind === 'room' && D.rooms.some((x) => x.id === j.room) && (j.tier === 2 || j.tier === 3) ? { kind: 'room' as const, room: j.room as RoomId, tier: j.tier as 2 | 3 } : null;
    return { job, startedAt: num(o.startedAt), until: num(o.until) };
  });
  s.earlySlot = r.earlySlot === true; s.earlyCrew = r.earlyCrew === true;
  s.slots = crates(r.slots); s.porch = crates(r.porch); s.mailbox = crates(r.mailbox); s.bought = crates(r.bought);
  s.serial = Math.max(nat(r.serial), ...[...s.slots, ...s.porch, ...s.mailbox, ...s.bought].map((c) => c.uid));
  const d = obj(r.drive); s.drive = { idx: nat(d.idx), milesSeen: Math.max(0, num(d.milesSeen)), pending: Math.max(0, num(d.pending)) };
  const m = obj(r.maraBox); s.maraBox = { held: Math.min(D.maraBox.max, nat(m.held)), anchor: num(m.anchor, now) };
  const p = obj(r.pity); s.pity = { E: nat(p.E), L: nat(p.L) };
  for (const [id, v] of Object.entries(obj(r.cards))) {
    const c = cardDef(id), o = obj(v);
    if (!c) continue;
    const copies = Math.min(1 + D.levelCopies[c.r].reduce((a, b) => a + b, 0), nat(o.copies));
    if (!copies) continue;
    const lvl = Math.max(1, Math.min(5, nat(o.lvl, 1))) as 1 | 2 | 3 | 4 | 5;
    s.cards[id] = { copies, lvl, firstAt: num(o.firstAt) };
  }
  s.pending = countPending(s);
  s.parts = nat(r.parts);
  for (const [k, v] of Object.entries(obj(r.placed))) if (typeof v === 'string' && cardDef(v)) s.placed[k] = v;
  for (const [k, v] of Object.entries(obj(r.weeks))) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
    const o = obj(v), w: WeekState = { goals: nat(o.goals), weekly: o.weekly === true, lived: o.lived === true, chrome: o.chrome === true };
    s.weeks[k] = w;
  }
  const se = obj(r.season); s.season = { id: Math.floor(num(se.id, seasonId)), rpAtStart: Math.max(0, num(se.rpAtStart)), tier: Math.min(D.season.tiers, nat(se.tier)) };
  s.counter = { bought: strs(obj(r.counter).bought).slice(-D.counter.keep) };
  s.heatDay = str(r.heatDay);
  s.collections = strs(r.collections).filter((c) => D.collections.some((x) => x.id === c));
  for (const [k, v] of Object.entries(obj(r.friends))) if (s.friends[k]) { const o = obj(v); s.friends[k] = { pts: nat(o.pts), lvl: Math.max(1, Math.min(5, nat(o.lvl, 1))) as 1 | 2 | 3 | 4 | 5, last: str(o.last) }; }
  s.plaques = [...new Set(strs(r.plaques).filter((x) => D.plaques.includes(x)))];
  for (const [k, v] of Object.entries(obj(r.seenOdds))) if (CRATE_IDS.includes(k as CrateId) && typeof v === 'string') s.seenOdds[k as CrateId] = v;
  const mg = obj(r.migrated); s.migrated = { homes: mg.homes === 'pending' || mg.homes === 'done' ? mg.homes : 'no', welcome: mg.welcome === true };
  const rg = obj(r.rungs); s.rungs = { lot57: Math.min(3, nat(rg.lot57)) as 0 | 1 | 2 | 3, stoppage: Math.min(3, nat(rg.stoppage)) as 0 | 1 | 2 | 3 };
  s.heat4 = r.heat4 === true;
  return s;
}

/** migrations from older versions, one version at a time (v1 is the first: none yet; a v2 adds `1: (r) => ...`) */
const HOUSE_MIGRATIONS: Record<number, (r: Record<string, unknown>) => Record<string, unknown>> = {};

export interface Loaded<T> { s: T; readonly: boolean; existed: boolean }
/** the house save, or a fresh one; a newer version than this build's loads read-only */
export function loadHouse(store: StorageLike | null, now: number, seasonId: number, seed: () => number): Loaded<HouseSave> {
  let raw: unknown = null;
  try { const t = store?.getItem(HOUSE_KEY); raw = t ? JSON.parse(t) : null; } catch { raw = null; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { s: freshHouse(seed(), now, seasonId), readonly: false, existed: false };
  let r = raw as Record<string, unknown>, v = nat(r.v, 1);
  const readonly = v > HOUSE_VERSION;
  while (!readonly && v < HOUSE_VERSION && HOUSE_MIGRATIONS[v]) { r = HOUSE_MIGRATIONS[v](r); v++; }
  return { s: sanitizeHouse(r, now, seasonId), readonly, existed: true };
}
export function saveHouse(store: StorageLike | null, s: HouseSave) { try { store?.setItem(HOUSE_KEY, JSON.stringify(s)); } catch { /* a convenience: the next save retries */ } }

const GEM_MIGRATIONS: Record<number, (r: Record<string, unknown>) => Record<string, unknown>> = {};
export function loadGems(store: StorageLike | null): Loaded<GemSave> {
  let raw: unknown = null;
  try { const t = store?.getItem(GEMS_KEY); raw = t ? JSON.parse(t) : null; } catch { raw = null; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { s: freshGems(), readonly: false, existed: false };
  let r = raw as Record<string, unknown>, v = nat(r.v, 1);
  const readonly = v > GEMS_VERSION;
  while (!readonly && v < GEMS_VERSION && GEM_MIGRATIONS[v]) { r = GEM_MIGRATIONS[v](r); v++; }
  const g = freshGems();
  g.earned = nat(r.earned); g.boughtMirror = nat(r.boughtMirror); g.test = nat(r.test);
  g.ledger = (Array.isArray(r.ledger) ? r.ledger : []).map(obj).filter((e) => typeof e.at === 'number' && typeof e.delta === 'number' && (e.bucket === 'earned' || e.bucket === 'bought' || e.bucket === 'test'))
    .map((e) => ({ at: e.at as number, delta: e.delta as number, bucket: e.bucket as GemLedgerEntry['bucket'], src: str(e.src), ...(typeof e.ref === 'string' ? { ref: e.ref } : {}) }))
    .slice(-D.guardrails.ledgerMax);
  return { s: g, readonly, existed: true };
}
export function saveGems(store: StorageLike | null, g: GemSave) { try { store?.setItem(GEMS_KEY, JSON.stringify(g)); } catch { /* a convenience */ } }

// The house itself (PROJECT_OC_HOUSE.md sections 3.3, 3.4, 4.3 and 4.4): the level gates, rooms and their tiers, crews
// and builds in real time, lived-in weeks, and the Season Road on the Road Points progress.ts already keeps. Pure
// functions over the save; cash goes through the Wallet (the profile's credits) and only ever out of it here.
import { daysBetween, dayKey, weekKey } from '../progress';
import { D, roomDef, DECOR_COUNT } from './config';
import { decorFound, style } from './cards';
import type { BuildJob, HouseSave, LevelDef, RoomId, Wallet, WeekState } from './types';

const MIN = 60000;
export type GateKey = 'cash' | 'style' | 'miles' | 'venues' | 'heat4' | 'lived' | 'decor' | 'rooms';
export type Gates = Record<GateKey, boolean>;
export const GATE_KEYS: GateKey[] = ['cash', 'style', 'miles', 'venues', 'heat4', 'lived', 'decor', 'rooms'];

export const levelDef = (n: number): LevelDef | undefined => D.levels.find((l) => l.hl === n);
export const livedCount = (s: HouseSave) => Object.values(s.weeks).filter((w) => w.lived).length;
export const roomsAtT3 = (s: HouseSave) => D.rooms.every((r) => s.rooms[r.id] === 3);

/** every gate of house level n (2..10), each on its own: cash in hand, Style, active miles, venue rungs, a Heat 4 run,
 *  lived-in weeks, all 40 decor cards found, all 8 rooms at tier 3. All earned: gems buy none of them. */
export function gatesFor(s: HouseSave, n: number, cash: number): Gates {
  const L = levelDef(n);
  if (!L) return { cash: false, style: false, miles: false, venues: false, heat4: false, lived: false, decor: false, rooms: false };
  const rung = s.rungs;
  return {
    cash: cash >= (L.cash ?? 0),
    style: style(s) >= (L.style ?? 0),
    miles: s.drive.milesSeen >= (L.miles ?? 0),
    venues: (!L.rungs || Object.entries(L.rungs).every(([v, k]) => (rung[v as keyof typeof rung] ?? 0) >= (k ?? 0))) && (!L.anyRegular || rung.lot57 >= 2 || rung.stoppage >= 2),
    heat4: !L.heat4 || s.heat4,
    lived: !L.lived || livedCount(s) >= L.lived,
    decor: !L.allDecor || decorFound(s) === DECOR_COUNT,
    rooms: !L.allRoomsT3 || roomsAtT3(s),
  };
}

// ------------------------------------------------------------------------------------------------ crews and builds
/** build crews: 1, and a 2nd free at HL6 (or early, with gems, 18+, where on) */
export const crewCount = (s: HouseSave) => 1 + (s.hl >= D.crew2At || s.earlyCrew ? 1 : 0);
export function ensureCrews(s: HouseSave) { while (s.crews.length < crewCount(s)) s.crews.push({ job: null, startedAt: 0, until: 0 }); }
export const buildingHL = (s: HouseSave) => s.crews.some((c) => c.job?.kind === 'hl');
export const buildingRoom = (s: HouseSave, room: RoomId) => s.crews.some((c) => c.job?.kind === 'room' && c.job.room === room);

/** a room's next tier, its cash and its minutes, or null (not open yet, at tier 3, or tier 3 waits for the house one level up) */
export function nextRoomTier(s: HouseSave, room: RoomId): { tier: 2 | 3; cash: number; mins: number } | null {
  const r = roomDef(room);
  if (!r || s.hl < r.open) return null;
  const t = s.rooms[room];
  if (t >= 3) return null;
  if (t === 2 && s.hl < r.open + 1) return null;
  const spec = t === 1 ? r.t2 : r.t3;
  return { tier: (t + 1) as 2 | 3, cash: spec.cash, mins: spec.mins };
}

/** why a build can't start now, or null. A level needs every gate (its cash included); a room its cash. */
export function whyNotBuild(s: HouseSave, job: { kind: 'hl' } | { kind: 'room'; room: RoomId }, cash: number): string | null {
  ensureCrews(s);
  if (!s.crews.some((c) => !c.job)) return 'Every crew is busy';
  if (job.kind === 'hl') {
    const n = s.hl + 1, L = levelDef(n);
    if (!L) return 'The house is at its top level';
    if (buildingHL(s)) return `${L.name} is being built`;
    const g = gatesFor(s, n, cash), miss = Object.entries(g).filter(([, v]) => !v).map(([k]) => k);
    return miss.length ? `Not yet: ${miss.join(', ')}` : null;
  }
  const nx = nextRoomTier(s, job.room);
  if (!nx) return 'Nothing to build in that room now';
  if (buildingRoom(s, job.room)) return 'That room is being built';
  return cash >= nx.cash ? null : `${Math.ceil(nx.cash - cash).toLocaleString()} more cash needed`;
}

/** start a build: the cash leaves the wallet now, the crew works in real time. Returns the job, or null (nothing taken). */
export function startBuild(s: HouseSave, job: { kind: 'hl' } | { kind: 'room'; room: RoomId }, wallet: Wallet, now: number): { job: BuildJob; until: number } | null {
  if (whyNotBuild(s, job, wallet.cash())) return null;
  const crew = s.crews.find((c) => !c.job)!;
  let full: BuildJob, cash: number, mins: number;
  if (job.kind === 'hl') { const L = levelDef(s.hl + 1)!; full = { kind: 'hl' }; cash = L.cash ?? 0; mins = L.mins ?? 0; }
  else { const nx = nextRoomTier(s, job.room)!; full = { kind: 'room', room: job.room, tier: nx.tier }; cash = nx.cash; mins = nx.mins; }
  if (!(wallet.cash() >= cash)) return null;
  wallet.add(-cash);
  crew.job = full; crew.startedAt = now; crew.until = now + mins * MIN;
  return { job: full, until: crew.until };
}

/** the builds whose time is up: the level or the room tier lands */
export function finishBuilds(s: HouseSave, now: number): BuildJob[] {
  const done: BuildJob[] = [];
  for (const crew of s.crews) if (crew.job && crew.until <= now) {
    const j = crew.job;
    if (j.kind === 'hl') s.hl = Math.min(10, s.hl + 1);
    else s.rooms[j.room] = j.tier;
    done.push(j); crew.job = null;
  }
  ensureCrews(s);
  return done;
}

// ------------------------------------------------------------------------------------------------ lived-in weeks
export const weekOf = (s: HouseSave, now: number): WeekState => (s.weeks[weekKey(now)] ??= { goals: 0, weekly: false, lived: false, chrome: false });
/** a daily goal done: true when it makes this week lived-in (the 6th goal) */
export function noteGoal(s: HouseSave, now: number): boolean {
  const w = weekOf(s, now);
  w.goals++;
  if (!w.lived && w.goals >= D.livedInGoals) { w.lived = true; return true; }
  return false;
}
/** the weekly challenge done: true when it makes this week lived-in */
export function noteWeekly(s: HouseSave, now: number): boolean {
  const w = weekOf(s, now);
  w.weekly = true;
  if (!w.lived) { w.lived = true; return true; }
  return false;
}
/** past weeks lived in by daily goals alone (not the weekly challenge) whose Chrome Crate is due: marked and returned */
export function dueChromes(s: HouseSave, now: number): string[] {
  const cur = weekKey(now), out: string[] = [];
  for (const [k, w] of Object.entries(s.weeks)) if (k < cur && w.lived && !w.weekly && w.goals >= D.livedInGoals && !w.chrome) { w.chrome = true; out.push(k); }
  return out.sort();
}

// ------------------------------------------------------------------------------------------------ the Season Road
/** the season a moment falls in: 28-day seasons from the epoch (device-local days, starting on a Monday) */
export const seasonOf = (now: number) => Math.floor(daysBetween(D.season.epoch, dayKey(now)) / D.season.days);
/** the tier the Road Points earned this season reach */
export const tierFor = (s: HouseSave, total: number) => Math.max(0, Math.min(D.season.tiers, Math.floor((total - s.season.rpAtStart) / D.season.rpPerTier)));
/** Road Points move the Season Road: a new season starts from `startRp`; returns the tiers newly reached (rewards once) */
export function seasonRoad(s: HouseSave, total: number, now: number, startRp: number): { rolled: boolean; tiers: number[] } {
  const id = seasonOf(now);
  let rolled = false;
  if (id !== s.season.id) { s.season = { id, rpAtStart: startRp, tier: 0 }; rolled = true; }
  const t = tierFor(s, total), tiers: number[] = [];
  for (let k = s.season.tier + 1; k <= t; k++) tiers.push(k);
  if (t > s.season.tier) s.season.tier = t;
  return { rolled, tiers };
}
/** what a Season Road tier gives: gems every 3rd tier, a Chrome Crate at 5, 10, 15, 20 and 25, a Legend Crate at 30 */
export function tierReward(k: number): { gems: number; crate: 'chrome' | 'legend' | null } {
  return { gems: k % D.season.gemsEvery === 0 ? D.freeGems.seasonEvery3Tiers : 0, crate: D.season.chromeAt.includes(k) ? 'chrome' : D.season.legendAt.includes(k) ? 'legend' : null };
}


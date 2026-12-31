// Your driver profile: name, avatar, level and XP, credits (fictional, earned by driving, never bought), lifetime
// stats, the freeways you've driven, achievements. Saved on this device (localStorage) with a version number, so
// later versions can migrate it. Nothing leaves the device.

import { HYPERCAR_MYSTERY } from './mystery';
import { CASE_WAYS } from '../store/config';
import { homeById, garageSlots } from './homes';
import { onOwed, settle } from './owed';

export const PROFILE_VERSION = 1;
const KEY = 'tsu.profile';

export interface Profile {
  v: number;
  username: string;
  avatar: number;                    // index into AVATARS
  xp: number;
  credits: number;                   // OC Credits: fictional, in-game only
  timeDriven: number;                // seconds
  distance: number;                  // metres
  topSpeed: number;                  // m/s
  bestStreak: number;                // longest time over 100 mph, seconds
  nearMisses: number;
  cleanPasses: number;
  collisions: number;
  interchanges: number;              // times you've gone from one freeway onto another
  runs: number;
  freeways: string[];                // carriageways driven, e.g. 'CA-55 North'
  vehicles: string[];
  car: string;                       // the one you drive
  homes: string[];                   // the free Studio plus homes bought with credits
  studioGranted?: true;              // the grant and any refund were saved together
  home: string;                      // the one you live in ('' for none yet)
  story: { done: string[]; read: string[] };   // story.ts: jobs done and messages read
  achievements: string[];
  created: number;
  /** (2026-12-21) pictures fans took of Chad on foot ("Fan Club", src/onfoot/engine/fan-club-view.ts): a number only,
   *  for a later Driver page line; it changes nothing else. The walking pages add to it in storage directly. */
  fanPhotos?: number;
  /** (2026-12-22) cash paid for each Rooftop Key purchase, by its receipt (owed.ts): what this copy of the save has paid */
  keyPaid?: Record<string, number>;
}

export const AVATARS = [
  { bg: '#d0141e', fg: '#fff' }, { bg: '#f5c518', fg: '#111' }, { bg: '#1d4f9c', fg: '#fff' }, { bg: '#0a6a3a', fg: '#fff' },
  { bg: '#f3f1ec', fg: '#111' }, { bg: '#7a3cc2', fg: '#fff' }, { bg: '#e8701a', fg: '#111' }, { bg: '#2b2f36', fg: '#f5c518' },
];

export const ROUTES_ALL = ['I-5', 'I-405', 'CA-55', 'CA-57', 'CA-22', 'CA-91', 'CA-73', 'CA-133', 'CA-241', 'CA-261'];

export const ACHIEVEMENTS: { id: string; name: string; how: string }[] = [
  { id: 'ton', name: 'Ton Up', how: 'Reach 100 mph' },
  { id: 'double-ton', name: 'Double Ton', how: 'Reach 200 mph' },
  { id: 'first-merge', name: 'First Merge', how: 'Take a connector onto another freeway' },
  { id: 'orange-crush', name: 'Orange Crush', how: 'Drive the 5, the 22 and the 57' },
  { id: 'toll-roads', name: 'The Toll Roads', how: 'Drive the 73, 133, 241 and 261 (no tolls charged here)' },
  { id: 'ten', name: 'Ten for Ten', how: 'Drive all ten freeways' },
  { id: 'survivor', name: 'Survivor', how: 'Stay over 100 mph for 60 seconds' },
  { id: 'needle', name: 'Thread the Needle', how: '10 near misses in one run' },
  { id: 'hundred-miles', name: 'Commuter', how: 'Drive 100 miles in total' },
];

// level n needs 400·n^1.5 XP in total (level 1 at 0)
export const xpFor = (level: number) => Math.round(400 * Math.pow(Math.max(0, level - 1), 1.5));
export function levelOf(xp: number) { let l = 1; while (xpFor(l + 1) <= xp) l++; return l; }

function fresh(): Profile {
  return { v: PROFILE_VERSION, username: 'Driver', avatar: 0, xp: 0, credits: 0, timeDriven: 0, distance: 0, topSpeed: 0, bestStreak: 0,
    nearMisses: 0, cleanPasses: 0, collisions: 0, interchanges: 0, runs: 0, freeways: [], vehicles: ['rossini-gt'], car: 'rossini-gt', homes: ['orangewood'], home: 'orangewood', studioGranted: true, story: { done: [], read: [] }, achievements: [], created: Date.now() };
}

// older saves come in through here, one version at a time
function migrate(raw: Record<string, unknown>): Profile {
  const base = fresh();
  const p = { ...base, ...raw } as Profile;
  // Races were removed (owner, 2026-11-08): an older save's race wins are dropped, not shown or counted anywhere
  delete (p as unknown as Record<string, unknown>).racesWon;
  // (v0 never shipped; a future v2 would be handled with: if (p.v === 1) { ...; p.v = 2; })
  p.v = PROFILE_VERSION;
  for (const k of ['xp', 'credits', 'timeDriven', 'distance', 'topSpeed', 'bestStreak', 'nearMisses', 'cleanPasses', 'collisions', 'interchanges', 'runs'] as const) {
    if (typeof p[k] !== 'number' || !isFinite(p[k])) p[k] = 0;
  }
  if (!Array.isArray(p.freeways)) p.freeways = [];
  if (!Array.isArray(p.vehicles) || !p.vehicles.length) p.vehicles = ['rossini-gt'];
  if (typeof p.car !== 'string' || !p.vehicles.includes(p.car)) p.car = p.vehicles[0];
  if (!Array.isArray(p.achievements)) p.achievements = [];
  // Read the original inventory before applying free defaults. The marker
  // lives in the same profile as cash and follows account save/restore.
  p.homes = Array.isArray(raw.homes) ? raw.homes.filter((h): h is string => typeof h === 'string' && !!homeById(h)) : [];
  if (p.homes.includes('orangewood')) {
    if (raw.studioGranted !== true) p.credits += 8000;
  } else p.homes.push('orangewood');
  p.studioGranted = true;
  if (typeof p.home !== 'string' || !p.homes.includes(p.home)) p.home = p.homes[0] ?? '';
  const st = (p.story ?? {}) as { done?: unknown; read?: unknown }, strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  p.story = { done: strs(st.done), read: strs(st.read) };
  if (p.keyPaid !== undefined) p.keyPaid = Object.fromEntries(Object.entries(p.keyPaid && typeof p.keyPaid === 'object' ? p.keyPaid : {}).filter(([, n]) => typeof n === 'number' && isFinite(n)));
  p.username = String(p.username || 'Driver').slice(0, 20);
  p.avatar = Math.max(0, Math.min(AVATARS.length - 1, Number(p.avatar) || 0));
  return p;
}

export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const data = JSON.parse(raw), profile = migrate(data);
    if (data.studioGranted !== true) saveProfile(profile);
    return profile;
  } catch { return fresh(); }
}
export function saveProfile(p: Profile) {
  try {
    // (Fan Club) the walking pages count pictures in storage while this copy is held: the larger count is kept
    try { const was = JSON.parse(localStorage.getItem(KEY) ?? 'null')?.fanPhotos; if (typeof was === 'number' && isFinite(was) && was > (p.fanPhotos ?? 0)) p.fanPhotos = was; } catch { /* a convenience */ }
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch { /* a convenience */ }
}

// what a stretch of driving earns: XP and credits, plus anything newly unlocked
export interface Earned { xp: number; credits: number; levelUp: number | null; unlocked: string[] }
export class ProfileBook {
  p: Profile;
  private dirty = 0;
  constructor() { this.p = loadProfile(); const pay = () => { if (settle(this.p)) this.save(); }; pay(); onOwed(pay); }   // (owed.ts: the Rooftop Key's cash)
  get level() { return levelOf(this.p.xp); }

  // call often with small amounts; returns what changed worth telling you about. paid: the part of the distance
  // that earns XP and credits, when it is less than the distance driven (the hypercar's Free Drive earnings cap,
  // cars.ts earnCapFor); the distance driven still counts in full toward the profile's total
  add(d: { time?: number; distance?: number; paid?: number; speed?: number; streak?: number; nearMiss?: number; cleanPass?: number; collision?: number; freeway?: string; interchange?: number; runNearMisses?: number; cashMult?: number }): Earned {
    const p = this.p, before = this.level;
    let xp = 0, credits = 0;
    if (d.time) p.timeDriven += d.time;
    if (d.distance) { const pay = Math.min(d.distance, d.paid ?? d.distance); p.distance += d.distance; xp += pay / 100; credits += pay / 200; }
    if (d.speed && d.speed > p.topSpeed) p.topSpeed = d.speed;
    if (d.streak && d.streak > p.bestStreak) p.bestStreak = d.streak;
    if (d.nearMiss) { p.nearMisses += d.nearMiss; xp += 25 * d.nearMiss; credits += 10 * d.nearMiss; }
    if (d.cleanPass) { p.cleanPasses += d.cleanPass; xp += 8 * d.cleanPass; credits += 3 * d.cleanPass; }
    if (d.collision) p.collisions += d.collision;
    if (d.interchange) { p.interchanges += d.interchange; xp += 30 * d.interchange; credits += 15 * d.interchange; }
    if (d.freeway && !p.freeways.includes(d.freeway)) { p.freeways.push(d.freeway); xp += 150; credits += 50; }
    if (d.cashMult && d.cashMult !== 1) credits *= d.cashMult;      // Extreme runs pay more cash (progress.ts TIER_CASH); XP is unchanged
    p.xp += xp; p.credits += credits;
    const unlocked = this.check(d.runNearMisses ?? 0);
    const after = this.level;
    this.dirty += xp + (unlocked.length ? 1e9 : 0) + (d.freeway ? 1e9 : 0);
    if (this.dirty > 50) this.save();
    return { xp, credits, levelUp: after > before ? after : null, unlocked };
  }

  private check(runNearMisses: number): string[] {
    const p = this.p, got: string[] = [];
    const routes = new Set(p.freeways.map((f) => f.replace(/\s+(North|South|East|West)$/, '')));
    const has = (r: string[]) => r.every((x) => routes.has(x));
    const test: Record<string, boolean> = {
      ton: p.topSpeed >= 100 / 2.236936,
      'double-ton': p.topSpeed >= 200 / 2.236936,
      'first-merge': p.interchanges >= 1,
      'orange-crush': has(['I-5', 'CA-22', 'CA-57']),
      'toll-roads': has(['CA-73', 'CA-133', 'CA-241', 'CA-261']),
      ten: has(ROUTES_ALL),
      survivor: p.bestStreak >= 60,
      needle: runNearMisses >= 10,
      'hundred-miles': p.distance >= 160934,
    };
    for (const a of ACHIEVEMENTS) if (test[a.id] && !p.achievements.includes(a.id)) { p.achievements.push(a.id); got.push(a.name); }
    return got;
  }

  // Cars the store grants (src/store/entitlements.ts syncGarage): in the garage while the signed-in account owns
  // them, outside the slot count, and never sold back for credits (that would turn dollars into credits). `all` are
  // the vehicles only the store gives, so one that isn't owned (refunded, signed out) leaves the garage. Returns
  // whether the garage changed.
  private storeOnly = new Set<string>();
  // Cars the player's progress grants (src/game/progress.ts: the miles' cars and the earned OC Hypercar): in the garage
  // for good, outside the slot count, and never sold. A store sync must not take them away.
  private earned = new Set<string>();
  setStoreCars(owned: string[], all: string[]): boolean {
    this.storeOnly = new Set(all);
    const p = this.p, before = p.vehicles.join();
    p.vehicles = p.vehicles.filter((v) => !this.storeOnly.has(v) || owned.includes(v) || this.earned.has(v));
    for (const v of owned) if (this.storeOnly.has(v) && !p.vehicles.includes(v)) p.vehicles.push(v);
    if (!p.vehicles.includes(p.car)) p.car = p.vehicles[0];
    const changed = p.vehicles.join() !== before;
    if (changed) this.save();
    return changed;
  }
  // put the cars progress has opened into the garage (and keep them there); returns whether the garage changed
  setEarnedCars(ids: string[]): boolean {
    this.earned = new Set(ids);
    const p = this.p, before = p.vehicles.join();
    for (const v of ids) if (!p.vehicles.includes(v)) p.vehicles.push(v);
    const changed = p.vehicles.join() !== before;
    if (changed) this.save();
    return changed;
  }
  isEarnedCar(id: string) { return this.earned.has(id); }
  // the garage slots in use: every car but the store's and the ones progress opened
  get slotsUsed() { return this.p.vehicles.filter((v) => !this.storeOnly.has(v) && !this.earned.has(v)).length; }

  // Cars are not bought any more (owner, 2026-11-19): they open by active miles driven (progress.ts CAR_MILES) and the OC
  // Hypercar by Founders' Road or the store. Kept so older callers get a plain answer.
  buy(id: string): string | null {
    if (this.p.vehicles.includes(id)) return 'Already in your garage';
    return id === 'oc-hyper' ? HYPERCAR_MYSTERY ? 'Locked' : 'The OC Hypercar comes from Founders\' Road, free by driving, or from the Store'
      : id === 'rossini-corsa' ? `The Tempesta comes only from After Hours Cases, ${CASE_WAYS}: never by cash`
      : 'Cars open by miles driven now, not by cash';
  }
  // Cars are no longer sold back: one that opened by miles would come straight back, and cash is for cosmetics and access
  sell(id: string): string | null {
    if (id === 'oc-hyper') return 'The OC Hypercar can\'t be sold for cash';
    return this.p.vehicles.includes(id) ? 'Cars stay in your garage for good: they are not sold back' : 'Not yours';
  }
  // homes (the Lifestyle menu): credits only, at the home's level; the first one bought becomes where you live
  buyHome(id: string): string | null {
    const h = homeById(id), p = this.p;
    if (!h) return 'No such home';
    if (id === 'orangewood' || p.homes.includes(id)) return 'Already yours';
    if (this.level < h.level) return `Opens at level ${h.level}`;
    if (p.credits < h.price) return `${Math.ceil(h.price - p.credits).toLocaleString()} more credits needed`;
    p.credits -= h.price; p.homes.push(id); if (!p.home) p.home = id; this.save();
    return null;
  }
  // sold for 60 %. (Cars open by miles now and stay in the garage, so garage slots no longer gate a sale: the old
  // "sell a car first" check left a migrated player who had bought a car unable to sell a home.)
  sellHome(id: string): string | null {
    const h = homeById(id), p = this.p;
    if (!h || !p.homes.includes(id)) return 'Not yours';
    if (id === 'orangewood') return 'The Studio is always yours';
    const left = p.homes.filter((x) => x !== id);
    p.homes = left; p.credits += Math.round(h.price * 0.6);
    if (p.home === id) p.home = left[0] ?? '';
    this.save(); return null;
  }
  setHome(id: string) { if (this.p.homes.includes(id)) { this.p.home = id; this.save(); } }
  get slots() { return garageSlots(this.level, this.p.homes); }
  // (the car everyone starts with is everyone's: a save from the days cars were sold can be without it, and the OC Halo drives as it)
  choose(id: string) { if (id === 'rossini-gt' && !this.p.vehicles.includes(id)) this.p.vehicles.push(id); if (this.p.vehicles.includes(id)) { this.p.car = id; this.save(); } }
  reward(xp: number, credits: number) { const before = this.level; this.p.xp += xp; this.p.credits += credits; this.save(); return this.level > before ? this.level : null; }

  rename(name: string) { this.p.username = name.trim().slice(0, 20) || 'Driver'; this.save(); }
  setAvatar(i: number) { this.p.avatar = Math.max(0, Math.min(AVATARS.length - 1, i)); this.save(); }
  endRun() { this.p.runs++; this.save(); }
  save() { this.dirty = 0; settle(this.p); saveProfile(this.p); }
  reset() { const { keyPaid } = this.p; this.p = fresh(); if (keyPaid) this.p.keyPaid = keyPaid; this.save(); }
}

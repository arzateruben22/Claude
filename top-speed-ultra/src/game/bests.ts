// The run's two scores and where they are kept (owner, 2026-11-17/22). Pure logic with no engine in it, so a synthetic run
// can be checked exactly (the suite's modes group drives these through window.__game.api).
//
// FASTEST MINUTE, a board for each difficulty (Easy, Medium, Extreme): the best average speed over any continuous 60 s of a
// run, in mph, one decimal. A crash or a reset breaks the stretch (the next 60 s start from nothing); a window must be a
// full 60 s.
// BEST DRIFT, the Free Drive personal best (owner, 2026-11-22: drift moved out of its own mode into Free Drive, and it is
// a personal best, not a board): the best single drift chain. A chain is the car sliding at DRIFT_MIN_DEG or more of body
// slip above DRIFT_MIN_MPH; its points are the slip angle (degrees) times the speed (mph) summed over the time it spends
// sliding (degree-mph-seconds). It ends when the car is out of the slide for more than DRIFT_GAP_S (the points are
// banked) or when it crashes (the points are lost).
//
// Both are kept on this device only (localStorage). There is no server board yet: nothing here is shared or verified,
// and every place that shows them says so. Fastest Minute has two boards per difficulty: OPEN (every car you can earn; the
// OC Hypercar only in its race tune) and HYPERCAR UNLEASHED (the OC Hypercar in its Unleashed tune, Free Drive): paid
// speed never ranks against free cars (PROJECT_OC_MONETIZATION.md rule 3a). Best drift keeps the same split.

import { HYPERCAR_MYSTERY } from './mystery';
import type { Difficulty } from './settings';

export const MINUTE_S = 60;
export const DRIFT_MIN_DEG = 10;       // body slip that counts as a drift
export const DRIFT_MIN_MPH = 20;       // and the speed it must be held above
export const DRIFT_GAP_S = 1.5;        // out of the slide this long ends the chain
export type Board = 'open' | 'unleashed';
export type Kind = 'minute' | 'drift';      // the readout a run shows: a difficulty run's 60 s meter, or Free Drive's drift readout
export const BOARDS: Board[] = ['open', 'unleashed'];
export const BOARD_LABEL: Record<Board, string> = { open: 'Open', unleashed: HYPERCAR_MYSTERY ? 'Unleashed' : 'Hypercar Unleashed' };
export const round1 = (v: number) => Math.round(v * 10) / 10;

// The 60 s window is a fixed-size ring buffer (two typed arrays made once), so driving allocates nothing. Each slot is one
// physics step: its length in seconds and its speed. Steps shorter than QUANT_S are folded into the newest slot (the speed
// kept as the time-weighted mean), so even a very fast step rate stays far under CAP slots (60 s at 120 Hz is 7,200).
const CAP = 32768, MASK = CAP - 1, QUANT_S = 1 / 240;
export class MinuteMeter {
  private dts = new Float64Array(CAP); private vs = new Float64Array(CAP);
  private head = 0; private n = 0; private pushes = 0;   // the oldest slot, the slots in use, steps since the sums were rebuilt
  private sumT = 0; private sumD = 0;     // seconds in the window, and mph x seconds
  best = 0;                               // the best full 60 s average this run (mph)
  reset() { this.clear(); this.best = 0; }
  // a crash or a reset: the stretch starts over (the run's best so far stays)
  broken() { this.clear(); }
  private clear() { this.head = 0; this.n = 0; this.pushes = 0; this.sumT = 0; this.sumD = 0; }
  private drop() {   // the oldest slot leaves the window
    const i = this.head;
    this.sumT -= this.dts[i]; this.sumD -= this.vs[i] * this.dts[i]; this.head = (i + 1) & MASK; this.n--;
  }
  push(dt: number, mph: number) {
    if (!(dt > 0)) return;
    const tail = (this.head + this.n - 1) & MASK;
    if (this.n > 0 && this.dts[tail] + dt <= QUANT_S) {
      const t = this.dts[tail];
      this.vs[tail] = (this.vs[tail] * t + mph * dt) / (t + dt); this.dts[tail] = t + dt;
    } else {
      if (this.n === CAP) this.drop();
      const i = (this.head + this.n) & MASK; this.dts[i] = dt; this.vs[i] = mph; this.n++;
    }
    this.sumT += dt; this.sumD += mph * dt;
    while (this.n > 1 && this.sumT - this.dts[this.head] >= MINUTE_S) this.drop();
    if (this.sumT > MINUTE_S) {            // trim the oldest step so the window is exactly 60 s
      const ex = this.sumT - MINUTE_S;
      this.dts[this.head] -= ex; this.sumD -= this.vs[this.head] * ex; this.sumT = MINUTE_S;
    }
    if ((++this.pushes & 8191) === 0) {    // keep the running sums honest (rebuilt in place, no allocation)
      this.sumT = 0; this.sumD = 0;
      for (let k = 0; k < this.n; k++) { const i = (this.head + k) & MASK; this.sumT += this.dts[i]; this.sumD += this.vs[i] * this.dts[i]; }
    }
    if (this.full) this.best = Math.max(this.best, this.avg);
  }
  get t() { return Math.min(MINUTE_S, this.sumT); }
  get full() { return this.sumT >= MINUTE_S - 1e-6; }
  // the average over what is in the window (the full 60 s once there is that much)
  get avg() { return this.sumT > 0 ? this.sumD / this.sumT : 0; }
}

export class DriftTracker {
  active = false;       // a chain is running (sliding, or within the gap)
  points = 0;           // the running chain's points
  chainT = 0;           // seconds the chain has run (the gap included)
  best = 0;             // the best banked chain this run
  angle = 0;            // the slip angle now (degrees)
  private gap = 0;
  reset() { this.active = false; this.points = 0; this.chainT = 0; this.best = 0; this.angle = 0; this.gap = 0; }
  private bank() { this.best = Math.max(this.best, this.points); this.active = false; this.points = 0; this.chainT = 0; this.gap = 0; }
  // a crash: the chain is lost, not banked
  crash() { this.active = false; this.points = 0; this.chainT = 0; this.gap = 0; }
  step(dt: number, angleDeg: number, mph: number) {
    this.angle = angleDeg;
    const sliding = angleDeg >= DRIFT_MIN_DEG && mph >= DRIFT_MIN_MPH;
    if (sliding) {
      this.active = true; this.gap = 0; this.chainT += dt;
      this.points += angleDeg * mph * dt;
    } else if (this.active) {
      this.gap += dt; this.chainT += dt;
      if (this.gap > DRIFT_GAP_S) this.bank();
    }
  }
  // the end of the run: a chain still running is banked
  finish() { if (this.active) this.bank(); }
  // the best of the run so far, the running chain included
  get live() { return Math.max(this.best, this.points); }
}

// ---------------------------------------------------------------------------------------------- on this device
export interface BestEntry { v: number; when: number; car: string; wrap?: string; road: string; run: 'free' | 'survival' }
// the store: Fastest Minute lists per board and difficulty, and Free Drive's Best drift list per board
interface Store { v: 2; minute: Partial<Record<Board, Partial<Record<Difficulty, BestEntry[]>>>>; drift: Partial<Record<Board, BestEntry[]>> }
const KEY = 'tsu.bests.v2', OLD_KEY = 'tsu.bests.v1';
const KEEP = 10;

const clean = (l: unknown): BestEntry[] => (Array.isArray(l) ? l.filter((e) => e && typeof e.v === 'number' && Number.isFinite(e.v) && e.v > 0) : []);
// The first version kept boards by traffic mode: light, medium, extreme and zero (Drift Score). Zero traffic went with the
// move to three difficulties (owner, 2026-11-22), so: Light's Fastest Minutes are Easy's, Medium's and Extreme's stay, and
// the Zero traffic drift chains become Free Drive's Best drift. Nothing is dropped; the old key is removed once moved.
function migrate(old: Record<string, unknown>): Store {
  const out: Store = { v: 2, minute: {}, drift: {} };
  const to: Record<string, Difficulty | 'drift'> = { light: 'easy', medium: 'medium', extreme: 'extreme', zero: 'drift' };
  for (const board of ['open', 'unleashed'] as Board[]) {
    const b = old[board] as Record<string, unknown> | undefined;
    if (!b || typeof b !== 'object') continue;
    for (const [k, list] of Object.entries(b)) {
      const t = to[k]; if (!t) continue;
      if (t === 'drift') out.drift[board] = clean([...(out.drift[board] ?? []), ...clean(list)]).sort((a, c) => c.v - a.v || a.when - c.when).slice(0, KEEP);
      else (out.minute[board] ??= {})[t] = clean(list).slice(0, KEEP);
    }
  }
  return out;
}
function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const v = JSON.parse(raw); if (v && typeof v === 'object' && v.v === 2) return { v: 2, minute: v.minute && typeof v.minute === 'object' ? v.minute : {}, drift: v.drift && typeof v.drift === 'object' ? v.drift : {} }; }
    const old = localStorage.getItem(OLD_KEY);
    if (old) {
      const m = migrate(JSON.parse(old) || {});
      localStorage.setItem(KEY, JSON.stringify(m)); localStorage.removeItem(OLD_KEY);
      return m;
    }
  } catch { /* storage off or unreadable: start empty */ }
  return { v: 2, minute: {}, drift: {} };
}
const save = (st: Store) => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* the board is a convenience */ } };

export const bestsFor = (board: Board, diff: Difficulty): BestEntry[] => clean(load().minute[board]?.[diff]);
export const bestOf = (board: Board, diff: Difficulty): number => bestsFor(board, diff)[0]?.v ?? 0;
// Free Drive's Best drift (a personal best, kept as a short list so the card can show the last few)
export const driftBests = (board: Board): BestEntry[] => clean(load().drift[board]);
export const driftBest = (board: Board): number => driftBests(board)[0]?.v ?? 0;
export const migrateBests = migrate;

export interface Placed {
  rank: number;            // 1 is the best on this device; 0: not placed (no score, or it fell off the top ten)
  of: number;              // entries on the board now
  prev: number;            // the best before this run (0 if none)
  best: number;            // the best now
  gapUp: number | null;    // how far under the place above (null: this run is the best, or isn't placed)
  newBest: boolean;
  list: BestEntry[];
}
function place(prevList: BestEntry[], e: BestEntry): { placed: Placed; list: BestEntry[] } {
  const prev = prevList[0]?.v ?? 0;
  if (!(e.v > 0)) return { placed: { rank: 0, of: prevList.length, prev, best: prev, gapUp: null, newBest: false, list: prevList }, list: prevList };
  const all = [...prevList, e].sort((a, b) => b.v - a.v || a.when - b.when), list = all.slice(0, KEEP), out = all[KEEP];
  lost = out && out !== e ? { by: e.when, e: out } : null;
  const rank = list.indexOf(e) + 1;
  return { placed: { rank, of: list.length, prev, best: list[0].v, gapUp: rank > 1 ? round1(list[rank - 2].v - e.v) : null, newBest: e.v > prev, list }, list };
}
// add a run's score to a difficulty's board (a score of 0 is no score); ties go to whoever set it first. `held`: this run's own
// entry from when its page was hidden (Game.holdScores), by its time: it makes way first, so a run is on its board once
// (and with it comes back what it pushed off a full list: `lost`, kept only while this page lives)
let lost: { by: number; e: BestEntry } | null = null;
const others = (l: unknown, held: number) => { const o = clean(l).filter((e) => !held || e.when !== held); if (held && lost?.by === held) o.push(lost.e); if (held) lost = null; return o.sort((a, b) => b.v - a.v || a.when - b.when).slice(0, KEEP); };
export function recordBest(board: Board, diff: Difficulty, e: BestEntry, held = 0): Placed {
  const all = load(), r = place(others(all.minute[board]?.[diff], held), e);
  if (e.v > 0 || held) { (all.minute[board] ??= {})[diff] = r.list; save(all); }
  return r.placed;
}
// add a Free Drive run's best drift chain to the personal list
export function recordDrift(board: Board, e: BestEntry, held = 0): Placed {
  const all = load(), r = place(others(all.drift[board], held), e);
  if (e.v > 0 || held) { all.drift[board] = r.list; save(all); }
  return r.placed;
}

// the line the Share button copies (text and link): one line, nothing personal
export function shareLine(kind: Kind, value: number, label: string, carLabel: string, link: string): string {
  const what = kind === 'minute' ? `Fastest Minute ${value.toFixed(1)} mph` : `Best drift ${Math.round(value).toLocaleString('en-US')}`;
  return `OC Ultra: ${what} · ${label} · ${carLabel}. Beat it: ${link}`;
}

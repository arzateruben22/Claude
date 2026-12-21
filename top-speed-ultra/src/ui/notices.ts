// The one queue every pop-up notice goes through (owner, 2026-12-17: "make the pop ups more organized and aesthetic with
// the screen menu"; control/ui/popups-2026-12-21/INVENTORY.md). One notice shows at a time. The next is picked by
// priority, then first in, first out:
//   critical  safety and failures: Pursuit's heat and too-slow warnings, a roadblock, a route or venue that can't be reached
//   result    the outcome of something you did or bought: an unlock, a copy or share, a saved photo
//   reward    what driving earned: level, achievement, goal, near miss, a new best
//   tip       how-to lines and road info: the quick-menu hint, Rerouting, camera names
// The waiting line holds at most CAP; past it the lowest priority, newest first, is dropped. The same text again while
// it shows or waits collapses into it (a count, and a showing one stays up a little longer). While others wait, the one
// showing ends sooner (never under MIN_MS); one of a higher priority arriving ends it within PREEMPT_MS.
// Pushes in the same tick are gathered before the first is picked, so a burst comes out in priority order.
// No DOM here: Notices.tsx draws `current`; tests/notices.mjs runs this file under node.

export type Tone = 'good' | 'bad' | 'info';
export type Prio = 'critical' | 'result' | 'reward' | 'tip';
export const RANK: Record<Prio, number> = { critical: 3, result: 2, reward: 1, tip: 0 };
export const CAP = 5;
export const MIN_MS = 1200;
export const PREEMPT_MS = 600;

// the priority a notice gets when its caller names none: a warning or failure is critical, praise a reward, the rest a tip
export const prioOf = (tone: Tone, prio?: Prio): Prio => prio ?? (tone === 'bad' ? 'critical' : tone === 'good' ? 'reward' : 'tip');
// how long one stays up on its own: short lines 1.6 s (a critical 2.4 s), long ones (the venues' arrival lines) 4 s
export const durationOf = (text: string, prio: Prio) => (text.length > 60 ? 4000 : prio === 'critical' ? 2400 : 1600);
// how long when others wait: enough to read it once
const busyOf = (text: string, ms: number) => Math.max(MIN_MS, Math.min(ms, 900 + 30 * text.length));

export interface Notice {
  id: number; text: string; tone: Tone; prio: Prio;
  ms: number;          // its own time on screen
  count: number;       // how many times it was asked for (duplicates collapse)
  dismissible: boolean;
  at: number;          // when first asked for
  shownAt: number;     // when it came on screen (0 while waiting)
}
export interface NoticeOpts { prio?: Prio; ms?: number; dismissible?: boolean }
type Clock = { now: () => number; set: (fn: () => void, ms: number) => unknown; clear: (h: unknown) => void };
const realClock: Clock = { now: () => Date.now(), set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) };

export class NoticeQueue {
  current: Notice | null = null;
  waiting: Notice[] = [];
  // the order notices came on screen, newest last (the last 40; tests and the inventory read it)
  readonly log: { id: number; text: string; prio: Prio; at: number }[] = [];
  dropped = 0;
  private id = 0;
  private endsAt = 0;
  private timer: unknown = null;
  private pumpTimer: unknown = null;
  private subs = new Set<() => void>();
  private clock: Clock;
  constructor(clock: Clock = realClock) { this.clock = clock; }

  subscribe(fn: () => void) { this.subs.add(fn); return () => { this.subs.delete(fn); }; }
  private emit() { for (const fn of this.subs) fn(); }

  push(text: string, tone: Tone = 'info', opts: NoticeOpts = {}): number {
    const prio = prioOf(tone, opts.prio), now = this.clock.now();
    // the same line again: collapse into the one showing or waiting
    const cur = this.current;
    if (cur && cur.text === text) {
      cur.count++;
      if (RANK[prio] > RANK[cur.prio]) cur.prio = prio;
      this.arm(Math.max(this.endsAt, now + Math.min(cur.ms, 1500)));
      this.emit();
      return cur.id;
    }
    const same = this.waiting.find((n) => n.text === text);
    if (same) {
      same.count++;
      if (RANK[prio] > RANK[same.prio]) { same.prio = prio; this.sort(); }
      this.emit();
      return same.id;
    }
    const n: Notice = { id: ++this.id, text, tone, prio, ms: opts.ms ?? durationOf(text, prio), count: 1, dismissible: opts.dismissible ?? true, at: now, shownAt: 0 };
    this.waiting.push(n);
    this.sort();
    while (this.waiting.length > CAP) {
      // the lowest priority goes; of those, the newest
      let k = 0;
      for (let i = 1; i < this.waiting.length; i++) if (RANK[this.waiting[i].prio] <= RANK[this.waiting[k].prio]) k = i;
      this.waiting.splice(k, 1);
      this.dropped++;
    }
    this.schedulePump();
    return n.id;
  }

  // a tap, the close button or Escape (only a dismissible one, unless forced by its id)
  dismiss(id?: number) {
    const cur = this.current;
    if (!cur || (id !== undefined && cur.id !== id) || (!cur.dismissible && id === undefined)) return false;
    this.next();
    return true;
  }
  clear() {
    this.waiting.length = 0; this.current = null;
    if (this.timer !== null) this.clock.clear(this.timer);
    this.timer = null; this.emit();
  }

  // priority, then first in: a stable sort on rank only keeps arrival order within a priority
  private sort() { this.waiting.sort((a, b) => RANK[b.prio] - RANK[a.prio] || a.id - b.id); }
  private schedulePump() {
    if (this.pumpTimer !== null) return;
    this.pumpTimer = this.clock.set(() => { this.pumpTimer = null; this.pump(); }, 0);
  }
  private pump() {
    const now = this.clock.now(), cur = this.current, top = this.waiting[0];
    if (!cur) { this.next(); return; }
    if (!top) return;
    // others wait: end the one showing sooner; a higher priority ends it within PREEMPT_MS
    let end = Math.min(this.endsAt, cur.shownAt + busyOf(cur.text, cur.ms));
    if (RANK[top.prio] > RANK[cur.prio]) end = Math.min(end, Math.max(now + PREEMPT_MS, cur.shownAt + PREEMPT_MS));
    if (end < this.endsAt) this.arm(end);
    this.emit();
  }
  private next() {
    const n = this.waiting.shift() ?? null, now = this.clock.now();
    this.current = n;
    if (this.timer !== null) this.clock.clear(this.timer);
    this.timer = null;
    if (n) {
      n.shownAt = now;
      this.log.push({ id: n.id, text: n.text, prio: n.prio, at: now });
      if (this.log.length > 40) this.log.shift();
      this.arm(now + (this.waiting.length ? busyOf(n.text, n.ms) : n.ms));
      if (this.waiting.length) this.pump();
    }
    this.emit();
  }
  private arm(at: number) {
    this.endsAt = at;
    if (this.timer !== null) this.clock.clear(this.timer);
    this.timer = this.clock.set(() => { this.timer = null; this.next(); }, Math.max(0, at - this.clock.now()));
  }
}

// the eyebrow over each notice's text, by priority
export const LABEL: Record<Prio, string> = { critical: 'Alert', result: 'Done', reward: 'Reward', tip: 'Info' };
// "Heat 2 · Keep moving above 75 mph": the part before the first " · " is the title, the rest the detail
export function split(text: string): [string, string] {
  const i = text.indexOf(' · ');
  return i > 0 && i < 48 ? [text.slice(0, i), text.slice(i + 3)] : [text, ''];
}

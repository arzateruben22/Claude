// The one queue every pop-up notice goes through (owner, 2026-12-17: "make the pop ups more organized and aesthetic with
// the screen menu"; control/ui/popups-2026-12-21/INVENTORY.md). One notice shows at a time. The next is picked by
// priority, then first in, first out:
//   critical  safety and failures: Pursuit's heat and too-slow warnings, a roadblock, a route or venue that can't be reached
//   result    the outcome of something you did or bought: an unlock, a copy or share, a saved photo
//   reward    what driving earned: level, achievement, goal, near miss, a new best
//   tip       how-to lines and road info: the quick-menu hint, Rerouting, camera names
// The waiting line holds at most CAP; past it a tip or a reward goes (the lowest priority, newest first). Alerts and
// results are kept: past CAP an older alert of the same kind ("Heat 2" when "Heat 3" waits) goes, and only past HARD_CAP
// the oldest alert. The same text again while it shows or waits collapses into it (a count; a showing
// one stays up a little longer, but only while nothing waits, so a line repeated every half second can't hold the
// others back). While others wait, the one showing ends sooner (never under MIN_MS); one of a higher priority arriving
// ends it within PREEMPT_MS, and the one cut short goes back to the front of its priority to be shown again in full
// (once: a notice is cut short at most once, so a run of alerts can't keep one off screen for good).
// hold(true) (a store sheet or checkout over the menu) keeps everything waiting, the one showing included, until released.
// Pushes in the same tick are gathered before the first is picked, so a burst comes out in priority order.
// No DOM here: Notices.tsx draws `current`; tests/notices.mjs runs this file under node.

export type Tone = 'good' | 'bad' | 'info';
export type Prio = 'critical' | 'result' | 'reward' | 'tip';
export const RANK: Record<Prio, number> = { critical: 3, result: 2, reward: 1, tip: 0 };
export const CAP = 5;
export const HARD_CAP = 10;
export const QUIET_GAP_MS = 20000, QUIET_STALE_MS = 10000;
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
  cut: boolean;        // it was cut short by a higher priority once (it then shows again, and is not cut a second time)
  spot?: 'side';       // a phone's first-drive hint: beside the instruments, out of the windscreen (notices.css)
  icon?: string; color?: string;   // a power-up's first-time line (powerTips.ts): its icon and colour
  gone?: (shown: boolean) => void; // told once: true as it comes on screen, false if it is dropped before that
  pages?: number;      // in a drive: how many turns its words take in the card's one line (`pagesOf`)
}
export interface NoticeOpts { prio?: Prio; ms?: number; dismissible?: boolean; spot?: 'side'; icon?: string; color?: string; gone?: (shown: boolean) => void }
type Clock = { now: () => number; set: (fn: () => void, ms: number) => unknown; clear: (h: unknown) => void };
const realClock: Clock = { now: () => Date.now(), set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) };

export class NoticeQueue {
  current: Notice | null = null;
  waiting: Notice[] = [];
  // the order notices came on screen, newest last (the last 40; tests and the inventory read it)
  readonly log: { id: number; text: string; prio: Prio; at: number }[] = [];
  dropped = 0;
  quiet = false;                // a drive is on (App.tsx): rewards and tips are rationed (next())
  pagesOf: ((n: Notice) => number) | null = null;   // a drive's one line (HUD.tsx): how many turns a notice's words take there; each has the notice's own time
  private bar: 0 | 1 | 2 = 0;   // what else has that line: 1 the police radio (alerts still show), 2 the SWAT wall's count (nothing does)
  private lowWas = -1e12;       // lastLow before the one showing, for one that gives way unread
  private lastLow = -1e12;
  private id = 0;
  private endsAt = 0;
  private cutting = false;      // the one showing has been set to end early for a higher priority (pump)
  private held = false;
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
      // it stays up a little longer only while nothing waits: else a line pushed again every half second would push its
      // end past the cut-short pump() set, and hold everything waiting back (review 2026-12-21)
      if (!this.waiting.length) this.arm(Math.max(this.endsAt, now + Math.min(cur.ms, 1500)));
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
    const n: Notice = { id: ++this.id, text, tone, prio, ms: opts.ms ?? durationOf(text, prio), count: 1, dismissible: opts.dismissible ?? true, at: now, shownAt: 0, cut: false, spot: opts.spot, icon: opts.icon, color: opts.color, gone: opts.gone };
    this.waiting.push(n);
    this.sort();
    this.trim();
    this.schedulePump();
    return n.id;
  }
  private lose(n: Notice) { n.gone?.(false); n.gone = undefined; }
  // the cap: which one goes when too many wait
  private trim() {
    const w = this.waiting;
    while (w.length > CAP) {
      let k = -1;
      // a tip or a reward: the lowest priority, of those the newest
      for (let i = 0; i < w.length; i++) if (RANK[w[i].prio] <= RANK.reward && (k < 0 || RANK[w[i].prio] <= RANK[w[k].prio])) k = i;
      // else an alert that a newer alert of the same kind (its first word: "Heat", "Too") has made stale, the older one
      if (k < 0) {
        const kind = (x: Notice) => split(x.text)[0].split(/[\s:]/)[0].toLowerCase();
        for (let i = 0; i < w.length && k < 0; i++) if (w[i].prio === 'critical' && w.some((o, j) => j !== i && o.prio === 'critical' && o.id > w[i].id && kind(o) === kind(w[i]))) k = i;
      }
      // else past HARD_CAP: the oldest alert (an old warning is stale; an unlock is still true), or the oldest of all
      if (k < 0 && w.length > HARD_CAP) {
        for (let i = 0; i < w.length; i++) if (w[i].prio === 'critical' && (k < 0 || w[i].id < w[k].id)) k = i;
        if (k < 0) for (let i = 0; i < w.length; i++) if (k < 0 || w[i].id < w[k].id) k = i;
      }
      if (k < 0) break;
      this.lose(w.splice(k, 1)[0]);
      this.dropped++;
    }
  }
  // a store sheet or checkout over the menu: nothing shows under it (the one showing goes back to wait), all of it
  // shows when the sheet goes
  hold(on: boolean) {
    if (on === this.held) return;
    this.held = on;
    if (on) {
      const cur = this.current;
      if (this.timer !== null) this.clock.clear(this.timer);
      this.timer = null; this.current = null; this.cutting = false;
      if (cur) { cur.shownAt = 0; this.waiting.push(cur); this.sort(); }
      this.emit();
    } else this.schedulePump();
  }

  // a drive's one line is wanted by the SWAT wall's count (2) or the police radio (1): what may not show beside it goes back
  // to wait, unless it has been up long enough to be read, and has its whole time when the line is free again (0)
  yieldTo(bar: 0 | 1 | 2) {
    if (bar === this.bar) return;
    this.bar = bar;
    const cur = this.current;
    if (cur && !this.allowed(cur)) {
      const now = this.clock.now(), read = now - cur.shownAt >= 0.7 * (this.endsAt - cur.shownAt);
      if (this.timer !== null) this.clock.clear(this.timer);
      this.timer = null; this.current = null; this.cutting = false;
      if (!read) { if (RANK[cur.prio] <= RANK.reward) { this.lastLow = this.lowWas; cur.at = now; } cur.shownAt = 0; this.waiting.push(cur); this.sort(); }
      this.emit();
    }
    this.schedulePump();
  }
  private allowed(n: Notice) { return !this.bar || (this.bar === 1 && n.prio === 'critical'); }
  // which of its turns the one showing is at, from 0
  get page() {
    const n = this.current, k = n?.pages ?? 1;
    return n && k > 1 ? Math.min(k - 1, Math.floor(((this.clock.now() - n.shownAt) / Math.max(1, this.pageEnd - n.shownAt)) * k)) : 0;
  }
  private pageEnd = 0;

  // a tap, the close button or Escape (only a dismissible one, unless forced by its id)
  dismiss(id?: number) {
    const cur = this.current;
    if (!cur || (id !== undefined && cur.id !== id) || (!cur.dismissible && id === undefined)) return false;
    this.next(true);
    return true;
  }
  // leaving a drive: what the drive said (its alerts and tips) goes; with `keep`, those it names stay (an unlock or a
  // reward earned at the end of the run is still worth showing on the end card)
  clear(keep?: (n: Notice) => boolean) {
    const cur = this.current;
    const was = this.waiting; this.waiting = keep ? was.filter(keep) : [];
    for (const n of was) if (!this.waiting.includes(n)) this.lose(n);
    if (!keep) this.lastLow = -1e12;   // a full clear starts the drive's ration afresh
    if (cur && keep?.(cur)) { this.emit(); this.schedulePump(); return; }
    this.current = null; this.cutting = false;
    if (this.timer !== null) this.clock.clear(this.timer);
    this.timer = null; this.emit();
    if (this.waiting.length) this.schedulePump();
  }

  // priority, then first in: a stable sort on rank only keeps arrival order within a priority
  private sort() { this.waiting.sort((a, b) => RANK[b.prio] - RANK[a.prio] || a.id - b.id); }
  private schedulePump() {
    if (this.pumpTimer !== null) return;
    this.pumpTimer = this.clock.set(() => { this.pumpTimer = null; this.pump(); }, 0);
  }
  private pump() {
    if (this.held) return;
    const now = this.clock.now(), cur = this.current, top = this.waiting[0];
    if (!cur) { this.next(); return; }
    if (!top || !this.allowed(top)) return;
    // others wait: end the one showing sooner; a higher priority ends it within PREEMPT_MS (one already cut short once
    // is not cut again: it gets its full busy time)
    const busyEnd = cur.shownAt + this.busy(cur);
    let end = Math.min(this.endsAt, busyEnd);
    if (RANK[top.prio] > RANK[cur.prio] && !cur.cut) {
      const pre = Math.max(now + PREEMPT_MS, cur.shownAt + PREEMPT_MS);
      if (pre < end) { end = pre; this.cutting = true; }
    }
    if (end < this.endsAt) { this.arm(end); if (!this.cutting) this.pageEnd = end; }   // (cut short: it comes back whole, so its turns don't hurry)
    this.emit();
  }
  // `dismissed`: it went by a tap, the close or Escape (never shown again); else it timed out, and one cut short for a
  // higher priority goes back to wait
  private next(dismissed = false) {
    const old = this.current;
    if (old && this.cutting && !dismissed) {
      old.cut = true; old.shownAt = 0; this.waiting.push(old); this.sort(); this.trim();
    }
    this.cutting = false;
    if (this.held) { this.current = null; if (this.timer !== null) this.clock.clear(this.timer); this.timer = null; this.emit(); return; }
    const now = this.clock.now();
    // in a drive (quiet): a reward or a tip shows at most once every QUIET_GAP_MS, and one that has waited past
    // QUIET_STALE_MS is no longer news; the rest are dropped, not queued up behind each other (owner, 2026-12-21:
    // "those pop ups are way too common and way too distracting")
    const take = () => (this.waiting.length && this.allowed(this.waiting[0]) ? this.waiting.shift()! : null);
    let n = take();
    while (n && this.quiet && RANK[n.prio] <= RANK.reward && !n.spot && (now - this.lastLow < QUIET_GAP_MS || now - n.at > QUIET_STALE_MS)) { this.dropped++; this.lose(n); n = take(); }
    if (n && this.quiet && RANK[n.prio] <= RANK.reward) { this.lowWas = this.lastLow; this.lastLow = now; }
    this.current = n;
    if (this.timer !== null) this.clock.clear(this.timer);
    this.timer = null;
    if (n) {
      n.shownAt = now; n.gone?.(true); n.gone = undefined; n.pages = Math.max(1, this.pagesOf?.(n) ?? 1);
      this.log.push({ id: n.id, text: n.text, prio: n.prio, at: now });
      if (this.log.length > 40) this.log.shift();
      this.arm(now + (this.waiting.length ? this.busy(n) : this.full(n))); this.pageEnd = this.endsAt;
      if (this.waiting.length) this.pump();
    }
    this.emit();
  }
  // its time on screen: a line that takes turns has its time again for each (a long one, whose time is for all of it, at least
  // a short line's), and while others wait at least enough for each turn to be read
  private full(n: Notice) { const k = n.pages ?? 1; return k < 2 ? n.ms : n.text.length > 60 ? Math.max(n.ms, k * 1600) : k * Math.min(n.ms, 2400); }
  private busy(n: Notice) { const k = n.pages ?? 1; return k < 2 ? busyOf(n.text, n.ms) : Math.min(this.full(n), Math.max(k * MIN_MS, busyOf(n.text, n.ms))); }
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

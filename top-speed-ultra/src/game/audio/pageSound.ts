// Sound belongs to the page you are looking at (2026-12-28). Leave it (another app, another tab, the phone locked) and
// everything of ours is silent at once: the drive, the menu, the venues, the voices. Nothing starts while you are away.
// Back on the page, whatever was playing goes on from where it stopped, coming up over UP_S; what a pause had stopped
// stays stopped. A phone that will not start sound again by itself (an iPhone after a call, or on the way back: the
// context "interrupted" or "suspended") gets it at the next touch or key.
//
// Every AudioContext of the game ends in the gain speaker() gives it instead of its destination, and is started and
// stopped with wake() and rest() instead of resume() and suspend().
const UP_S = 0.6;
interface Kept { gate: GainNode; want: boolean; cut: boolean; up: number }
const kept = new Map<AudioContext, Kept>();
let left = false, was = false;

/** you are not on the page: nothing may sound */
export const pageAway = () => left || (typeof document !== 'undefined' && document.hidden);

function keep(ctx: AudioContext) {
  let k = kept.get(ctx);
  if (!k) {
    for (const c of kept.keys()) if (c.state === 'closed') kept.delete(c);
    listen();
    const gate = ctx.createGain(); gate.connect(ctx.destination);
    k = { gate, want: true, cut: false, up: 0 }; kept.set(ctx, k);
    if (pageAway()) hush(ctx, k);
  }
  return k;
}
function hush(ctx: AudioContext, k: Kept) {
  k.cut = true;
  // (the gain as well: an iPhone can refuse the suspend while it has the context interrupted)
  const g = k.gate.gain; g.cancelScheduledValues(0); g.setValueAtTime(0, ctx.currentTime);
  void ctx.suspend().catch(() => {});
}
/** where this context's sound goes, in place of its destination */
export const speaker = (ctx: AudioContext): AudioNode => keep(ctx).gate;
/** this context should sound: now, or when you are back. `short`: for one click or knock, which is over before a rise is (the car door was
 *  silent the first time it moved after you had been away): whole at once */
export function wake(ctx: AudioContext, short = false) {
  const k = keep(ctx); k.want = true;
  if (pageAway() || ctx.state === 'closed') return;
  if (k.cut || short) {
    // (the context's clock stands still until it runs, so the rise is heard whole even if a touch has to start it)
    const g = k.gate.gain, t = ctx.currentTime; k.cut = false;
    g.cancelScheduledValues(0); g.setValueAtTime(short ? 1 : 0, t); if (!short) g.linearRampToValueAtTime(1, t + UP_S); k.up = short ? 0 : t + UP_S;
  }
  void ctx.resume().catch(() => {});
}
/** s until it is as loud as before you left (0: it is) */
export const rising = (ctx: AudioContext) => Math.max(0, (kept.get(ctx)?.up ?? 0) - ctx.currentTime);
/** this context should not sound (a pause): coming back to the page leaves it so */
export function rest(ctx: AudioContext) { keep(ctx).want = false; if (ctx.state !== 'closed') void ctx.suspend().catch(() => {}); }

function sync() {
  const away = pageAway(); if (away === was) return; was = away;
  for (const [c, k] of kept) if (c.state !== 'closed') { if (away) hush(c, k); else if (k.want) wake(c); }
  if (away) try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); } catch { /* not in this view */ }
}
function touched() {
  left = false; sync();
  if (!pageAway()) for (const [c, k] of kept) if (k.want && c.state !== 'running' && c.state !== 'closed') wake(c);
}
let listening = false;
function listen() {
  if (listening || typeof document === 'undefined') return;
  listening = true; was = pageAway();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) left = false; sync(); });
  addEventListener('pagehide', () => { left = true; sync(); });
  addEventListener('pageshow', () => { left = false; sync(); });
  for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, touched, { capture: true, passive: true });
}

// Whether the menu may show the full model of a car (owner, 2026-12-21: "make sure they look HD on the main menu"; the
// decision: no low-detail model there, whatever the driving setting). A desktop always does. A phone does for as long as
// it holds it: the menu's own memory check.
//
// iOS tells a page nothing about its memory, and ends it without any event when it takes too much, so the check is what
// the page can know (the same idea as render/budget.ts's crash-loop breaker for High and Ultra):
//   - the device's own word where a browser gives one (navigator.deviceMemory: Android): under 3 GB, the simpler model;
//   - a mark saved just before a full model is built, and taken away once frames have run with it for HOLD_MS, or as a
//     drive starts, or the page is hidden or closed (a player leaving is not a crash). A page that finds its own mark at
//     boot died holding the model: the simpler one for the next REST_MS;
//   - a WebGL context lost, with the page on screen, within LOST_MS of building one: the simpler one from there on, for
//     REST_MS too (not for this visit alone: a phone that can't hold it would have its graphics reset on every visit).
// A phone that fails it keeps the simpler model, and its cards keep their sharp pictures (carPictures.ts): nothing goes
// soft, and no live car takes over from a picture that shows more than it would.
import type { DeviceClass } from './render/budget';

const KEY = 'tsu.fullModel';
const HOLD_MS = 6000, LOST_MS = 10000, FRESH_MS = 30 * 60 * 1000, REST_MS = 14 * 24 * 3600 * 1000;
interface Mark { trying?: number; died?: number; lost?: boolean }

let verdict: { ok: boolean; why: string } | null = null, builtAt = -1e9, hold = 0, waiting = false, listening = false;
const read = (): Mark => { try { return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Mark | null) ?? {}; } catch { return {}; } };
const write = (m: Mark | null) => { try { if (m) localStorage.setItem(KEY, JSON.stringify(m)); else localStorage.removeItem(KEY); } catch { /* storage off: no mark, no breaker */ } };
const settled = () => { if (typeof window !== 'undefined') window.clearTimeout(hold); hold = 0; waiting = false; if (read().trying) write(null); };

function check(): { ok: boolean; why: string } {
  const m = read(), now = Date.now();
  if (m.trying) {
    if (now - m.trying < FRESH_MS) { write({ died: now }); return { ok: false, why: 'the page closed while a full model was up' }; }
    write(null);
  } else if (m.died) {
    if (now - m.died < REST_MS) return { ok: false, why: m.lost ? 'the graphics memory was lost with a full model up, on an earlier visit' : 'the page closed while a full model was up, on an earlier visit' };
    write(null);
  }
  const gb = typeof navigator !== 'undefined' ? (navigator as { deviceMemory?: number }).deviceMemory : undefined;
  if (gb !== undefined && gb < 3) return { ok: false, why: `the device has ${gb} GB` };
  return { ok: true, why: 'nothing against it' };
}

/** may the menu show the full model on this device? (a phone's answer is worked out once a visit) */
export function fullModelOk(d: DeviceClass | undefined): boolean { return !d?.phone || (verdict ??= check()).ok; }
/** (tests) the answer and why */
export function fullModelWhy(d: DeviceClass | undefined) { return d?.phone ? { ...(verdict ??= check()) } : { ok: true, why: 'a desktop' }; }

/** a full model is about to be built on the menu: a phone's mark is saved first */
export function fullModelBuilding(d: DeviceClass | undefined) {
  if (!d?.phone) return;
  builtAt = performance.now(); waiting = true;
  if (typeof window !== 'undefined') window.clearTimeout(hold);
  write({ trying: Date.now() });
  if (!listening && typeof window !== 'undefined') {
    listening = true;
    window.addEventListener('pagehide', settled);
    document.addEventListener('visibilitychange', () => { if (document.hidden) settled(); });
  }
}
/** a frame of the menu with it up (every frame says so): its HOLD_MS begin */
export function fullModelUp() {
  if (!waiting) return;
  waiting = false; builtAt = performance.now(); hold = window.setTimeout(settled, HOLD_MS);
}
/** a drive starts: the menu's full model goes, and what happens from here on is not its doing */
export function fullModelOff() { if (waiting || hold) settled(); }
/** the WebGL context was lost: with a full model just built and the page on screen, it did not fit */
export function fullModelLost(d: DeviceClass | undefined) {
  if (!d?.phone || (typeof document !== 'undefined' && document.hidden)) return;
  if (!waiting && performance.now() - builtAt > LOST_MS) return;   // (from its first frame, not from the start of its build: a slow phone can take longer than that to build it)
  settled();
  write({ died: Date.now(), lost: true });
  verdict = { ok: false, why: 'the graphics memory was lost with a full model up' };
}

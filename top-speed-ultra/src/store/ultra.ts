// Ultra graphics, the paid add-on (owner, 2026-12-21: "Let's also charge ultra as an add on. Like only for that graphic
// mode"; "9.99 for the price"; and, of the Founder Edition, "that's a free add on"). The brief is
// owner-refs/briefs/ultra-graphics-addon-2026-12-21.md. Looks only: nothing here touches the car, the road or the score.
//
// THE ONE GATE. Every route to the Ultra picture asks this file, and nothing else decides it:
//   graphicsFor(settings)  the settings as they may be drawn. Not owned: Ultra (and the internal High preset, which is the
//     same graphics choice) becomes Retro Low. The player's own choice stays in what is saved, so a purchase applies at
//     once and a refund or a sign-out takes it back at once. App.tsx and Game.ts both pass every change through it, so it
//     covers Settings, a saved setting, the graphics check, a cloud save and coming back after a crash.
//   ultraAllowed()         the same answer for the walking pages (Lot 57, Vega & Vinnie's), their address included.
//
// Who may use it: whoever owns the `graphics-ultra` entitlement (entitlements.ts has()). Every build today is a test build,
// where it is open to everybody; a live store, or the iPhone app once Apple's purchases are connected, asks for it. The
// test switch (Settings > Testing, or ?ultra=locked) shows the locked state in a test build, and only there.
//
// THE FREE TRY: one a device, TRY_S seconds of driving in Free Drive. The seconds used are written down as they are driven
// (counted by the browser's own running clock, never the time of day), so a reload, a second tab or a changed clock can't
// give any back. FITNESS: ultraFit() says whether this device should be sold Ultra, from the game's own graphics check and
// its record of running out of memory; where it is likely to struggle, the free try has to run clean first.
import { CONFIG } from './config';
import { IOS_APP } from '../platform';
import { load, save, emit } from './bus';
import { has, ULTRA_ENTITLEMENT } from './entitlements';
import { iapConnected } from './iap';
import { ULTRA_SALE } from './catalog';
import { graphicsOf, graphicsPatch, loadBench, ownerAllowed, ownerTestBuild, type Settings } from '../game/settings';
import { deviceClass } from '../game/render/budget';

// ------------------------------------------------------------------------------------------- the gate
const LOCK_KEY = 'tsu.ultraLock';
const asked = (): string => { try { return new URLSearchParams(location.search).get('ultra') ?? ''; } catch { return ''; } };
/** a test build showing the locked state (never in a public or live build: there the lock is the real one) */
export const testLock = (): boolean => ownerAllowed() && (asked() === 'locked' || load<boolean>(LOCK_KEY, false) === true);
export function setTestLock(on: boolean) { if (!ownerAllowed()) return; save(LOCK_KEY, on); if (!on) stopTry(); emit(); }

/** does this build ask for the add-on at all? */
export const ultraGated = (): boolean => CONFIG.live || (IOS_APP && iapConnected() && !ownerTestBuild()) || testLock();      // (the owner's own copy keeps it)
export const ultraOwned = (): boolean => has(ULTRA_ENTITLEMENT);
/** may the Ultra picture be chosen (the free try apart)? */
export const ultraAllowed = (): boolean => !ultraGated() || ultraOwned();

/** the settings as they may be drawn: see the top of the file */
export function graphicsFor<T extends Settings>(s: T): T {
  const ultra = graphicsOf(s) === 'ultra';
  if (trying) return ultra ? s : { ...s, ...graphicsPatch('ultra'), qualityChosen: s.qualityChosen };
  return ultra && !ultraAllowed() ? { ...s, ...graphicsPatch('retro'), qualityChosen: s.qualityChosen } : s;
}

// ------------------------------------------------------------------------------------------- the free try
export const TRY_S = 180;
/** ran: to the end, cleanly. slow: to the end, with every effect stepped down and still short of 60. crashed: the phone ran
 *  out of graphics memory */
export type TryResult = 'ran' | 'slow' | 'crashed';
/** crashes: how sure it is that Ultra ran this device out of memory. A page that died with the mark up counts one, because a phone can
 *  also close a game the player swiped away; two of those, or one loss the game saw itself, and it is not sold here. crashAt: when */
interface Rec { v: 1; spent: number; result?: TryResult; told?: true; crashes?: number; crashAt?: string; at?: string }
const TRY_KEY = 'tsu.ultraTry';
// (a record from before 2026-12-22 said only that there was one)
const crashesOf = (r: Partial<Rec> & { crash?: unknown }) => { const n = Number(r.crashes); return Number.isFinite(n) && n > 0 ? Math.min(2, Math.floor(n)) : r.crash || r.result === 'crashed' ? 1 : 0; };
const read = (): Rec => {
  const r = load<Partial<Rec> | null>(TRY_KEY, null), n = Number(r?.spent);
  if (!r || typeof r !== 'object') return { v: 1, spent: 0 };
  // (a record that doesn't read as seconds counts as used: an edited one never gives time back)
  const spent = Number.isFinite(n) && n >= 0 ? Math.min(TRY_S, n) : TRY_S;
  return { v: 1, spent, ...(r.result === 'ran' || r.result === 'slow' || r.result === 'crashed' ? { result: r.result } : {}), ...(r.told ? { told: true } : {}), ...((n2) => (n2 ? { crashes: n2 } : {}))(crashesOf(r)), ...(r.crashAt ? { crashAt: String(r.crashAt) } : {}), ...(r.at ? { at: String(r.at) } : {}) };
};
const write = (p: Partial<Rec>) => { save(TRY_KEY, { ...read(), ...p }); return read(); };

let trying = false;
/** the free try is on the screen now */
export const tryRunning = (): boolean => trying;
export const tryLeft = (): number => { const r = read(); return r.result ? 0 : Math.max(0, TRY_S - r.spent); };
export const tryUsed = (): boolean => read().spent > 0 || !!read().result;
export const tryResult = (): TryResult | null => read().result ?? null;

/** may the free try start (or carry on)? Only for somebody who can't use Ultra already, with seconds left */
export const canTry = (): boolean => ULTRA_SALE && !ultraAllowed() && !trying && tryLeft() > 0;
/** start it, or carry on. False when there is none left, or this browser keeps nothing (it could never be counted) */
export function startTry(): boolean {
  if (!canTry()) return false;
  const r = read();
  write({ spent: r.spent + 0.001, at: r.at ?? new Date().toISOString() });
  if (read().spent <= r.spent) return false;
  trying = true;
  emit();
  return true;
}
/** put it away for now (the menu, Pursuit, Retro Low picked): the seconds left are kept */
export function stopTry() { if (!trying) return; trying = false; emit(); }
/** seconds just driven in Ultra. 'over' when that was the last of them. `heavy`: every effect is stepped down and it still
 *  misses 60 */
export function spendTry(seconds: number, heavy = false): 'on' | 'over' | null {
  if (!trying || !(seconds > 0)) return trying ? 'on' : null;
  if (ultraAllowed()) { stopTry(); return null; }          // (bought during the try)
  const r = read();
  if (!r.result && r.spent + seconds < TRY_S) { write({ spent: r.spent + seconds }); return 'on'; }
  write({ spent: TRY_S, result: r.result ?? (heavy ? 'slow' : 'ran'), ...(heavy || r.result ? {} : { crashes: 0 }) });   // (a clean run answers an earlier crash)
  trying = false;
  emit();
  return 'over';
}
/** Ultra ran this device out of graphics memory. `seen`: the game lost its picture and was there to see it. Without it, a page died
 *  with the mark up (render/budget.ts), which is likely memory but may be the player closing the game: the first of those costs no
 *  try and refuses no sale, and the second does. A free try that ends this way is over; the device is not offered the add-on
 *  until a later graphics check passes in Ultra */
export function noteCrash(seen = true) {
  const was = trying, r = read(), crashes = Math.min(2, (r.crashes ?? 0) + (seen ? 2 : 1));
  write({ crashes, crashAt: new Date().toISOString(), ...(crashes >= 2 && (was || (tryUsed() && !r.result)) ? { result: 'crashed' as const, spent: TRY_S } : {}) });
  trying = false;
  if (was) emit();
  return was;
}
/** the game closed in Ultra once, and nothing since says whether it was memory: a clean try or a passed graphics check would */
export const crashedOnce = (): boolean => read().crashes === 1 && ultraFit() === 'struggles';
/** the card at the end of the try is shown once, ever */
export function tellOnce(): boolean { if (read().told) return false; write({ told: true }); return true; }

// ------------------------------------------------------------------------------------------- can this device run it?
/** good: may be sold. unchecked: a phone nothing is known about. struggles: the game's own check or the try says so, and
 *  crashed: it ran out of memory. Only `good` is ever shown a price's Buy button */
export type Fit = 'good' | 'unchecked' | 'struggles' | 'crashed';
export function ultraFit(): Fit {
  const r = read(), b = loadBench(), measured = !!b && !b.skipped && !b.inconclusive;
  const passed = measured && graphicsOf(b) === 'ultra' && b.target === 60, since = passed && Date.parse(b.at) > Date.parse(r.crashAt ?? '');
  if ((r.crashes || r.result === 'crashed') && !since) return (r.crashes ?? 0) >= 2 ? 'crashed' : 'struggles';
  if (r.result === 'ran' || since) return 'good';
  if (r.result === 'slow') return 'struggles';
  if (measured) return passed ? 'good' : 'struggles';
  return deviceClass().phone ? 'unchecked' : 'good';
}

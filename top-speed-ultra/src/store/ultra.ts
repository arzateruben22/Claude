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
import { graphicsOf, graphicsPatch, loadBench, ownerAllowed, type Settings } from '../game/settings';
import { deviceClass } from '../game/render/budget';

// ------------------------------------------------------------------------------------------- the gate
const LOCK_KEY = 'tsu.ultraLock';
const asked = (): string => { try { return new URLSearchParams(location.search).get('ultra') ?? ''; } catch { return ''; } };
/** a test build showing the locked state (never in a public or live build: there the lock is the real one) */
export const testLock = (): boolean => ownerAllowed() && (asked() === 'locked' || load<boolean>(LOCK_KEY, false) === true);
export function setTestLock(on: boolean) { if (!ownerAllowed()) return; save(LOCK_KEY, on); if (!on) stopTry(); emit(); }

/** does this build ask for the add-on at all? */
export const ultraGated = (): boolean => CONFIG.live || (IOS_APP && iapConnected()) || testLock();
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
interface Rec { v: 1; spent: number; result?: TryResult; told?: true; crash?: true; at?: string }
const TRY_KEY = 'tsu.ultraTry';
const read = (): Rec => {
  const r = load<Partial<Rec> | null>(TRY_KEY, null), n = Number(r?.spent);
  if (!r || typeof r !== 'object') return { v: 1, spent: 0 };
  // (a record that doesn't read as seconds counts as used: an edited one never gives time back)
  const spent = Number.isFinite(n) && n >= 0 ? Math.min(TRY_S, n) : TRY_S;
  return { v: 1, spent, ...(r.result === 'ran' || r.result === 'slow' || r.result === 'crashed' ? { result: r.result } : {}), ...(r.told ? { told: true } : {}), ...(r.crash ? { crash: true } : {}), ...(r.at ? { at: String(r.at) } : {}) };
};
const write = (p: Partial<Rec>) => { save(TRY_KEY, { ...read(), ...p }); return read(); };

let trying = false;
/** the free try is on the screen now */
export const tryRunning = (): boolean => trying;
export const tryLeft = (): number => { const r = read(); return r.result ? 0 : Math.max(0, TRY_S - r.spent); };
export const tryUsed = (): boolean => read().spent > 0 || !!read().result;
export const tryResult = (): TryResult | null => read().result ?? null;

/** may the free try start (or carry on)? Only for somebody who can't use Ultra already, with seconds left */
export const canTry = (): boolean => !ultraAllowed() && !trying && tryLeft() > 0;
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
  write({ spent: TRY_S, result: r.result ?? (heavy ? 'slow' : 'ran') });
  trying = false;
  emit();
  return 'over';
}
/** Ultra ran this device out of graphics memory (Game's lost context, or the mark a killed page left): a try ends there, and
 *  the device is never offered the add-on */
export function noteCrash() {
  const was = trying;
  write({ crash: true, ...(was || (tryUsed() && !read().result) ? { result: 'crashed' as const, spent: TRY_S } : {}) });
  trying = false;
  if (was) emit();
  return was;
}
/** the card at the end of the try is shown once, ever */
export function tellOnce(): boolean { if (read().told) return false; write({ told: true }); return true; }

// ------------------------------------------------------------------------------------------- can this device run it?
/** good: may be sold. unchecked: a phone nothing is known about. struggles: the game's own check or the try says so, and
 *  crashed: it ran out of memory. Only `good` is ever shown a price's Buy button */
export type Fit = 'good' | 'unchecked' | 'struggles' | 'crashed';
export function ultraFit(): Fit {
  const r = read();
  if (r.crash || r.result === 'crashed') return 'crashed';
  if (r.result === 'ran') return 'good';
  if (r.result === 'slow') return 'struggles';
  const b = loadBench();
  if (b && !b.skipped && !b.inconclusive) return graphicsOf(b) === 'ultra' && b.target === 60 ? 'good' : 'struggles';
  return deviceClass().phone ? 'unchecked' : 'good';
}

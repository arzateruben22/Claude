// Turning the phone (owner, 2026-12-22: "vertical or sideways"): both ways of holding it stay, upright first.
//   - onTurn: one call per turn, for whatever a turn has to reset (Touch.tsx's thumbs, the quick menu).
//   - watchHeld: after a turn, lets go of a control whose finger the system dropped without telling the page.
//   - useScreenHold: Settings' Screen choice (ScreenSetting.tsx). A web page can hold the screen only where
//     screen.orientation.lock works: Chrome on Android, in full screen. No browser on an iPhone has it, so there the
//     setting's words say what to do instead (holdWords). In the iPhone app, Capacitor's ScreenOrientation plugin when it
//     is installed (ios-app/README.md step 11; not yet added, never run on a phone). The page is never rotated by CSS.
//   - useTurnTip: the one-time "Turn your phone for a wider view", through the notices queue.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { ScreenHold } from '../game/settings';
import type { NoticeQueue } from './notices';
import type { Input } from '../game/input';
import { IOS_APP } from '../platform';

const upright = () => innerWidth < innerHeight;

/** calls back when the phone turns: at orientationchange (iOS sends it before the new size) and when the new size lands */
export function onTurn(cb: () => void): () => void {
  let was = upright();
  const vv = typeof visualViewport === 'object' ? visualViewport : null;
  const size = () => { const now = upright(); if (now !== was) { was = now; cb(); } };
  addEventListener('orientationchange', cb); addEventListener('resize', size); vv?.addEventListener('resize', size);
  return () => { removeEventListener('orientationchange', cb); removeEventListener('resize', size); vv?.removeEventListener('resize', size); };
}

type Held = { el: HTMLElement | null; id: number | undefined; drop: () => void };
/** After a turn: each held control is let go if its pointer is gone (looked at a few times), or if a later touch event
 *  shows no finger that began on it. A touch's target stays where it began, so a real hold always passes. */
export function watchHeld(held: () => Held[]): () => void {
  // only the thumbs that were down when the phone turned: one that lands afterwards is a new press, and stays its own
  const at = held().map((h) => h.id), old = () => held().filter((h, i) => h.id !== undefined && h.id === at[i]);
  const look = () => { for (const h of old()) if (h.id !== undefined && h.el && !h.el.hasPointerCapture(h.id)) h.drop(); };
  const touches = (e: TouchEvent) => {
    let any = false;
    for (const h of old()) {
      if (h.id === undefined || !h.el) continue;
      if ([...e.touches].some((t) => t.target instanceof Node && h.el!.contains(t.target))) any = true; else h.drop();
    }
    if (!any) stop();
  };
  const timers = [350, 1000, 2500].map((ms) => setTimeout(look, ms));
  const on = ['touchstart', 'touchend', 'touchcancel'] as const;
  for (const k of on) addEventListener(k, touches);
  const stop = () => { timers.forEach(clearTimeout); for (const k of on) removeEventListener(k, touches); };
  return stop;
}

/** One control's thumb: `id` holds it now; `next` is a second press on the same control that was turned away (`want`). */
export type Owned = { el: HTMLElement | null; id: number | undefined; drop: () => void; take?: (id: number, x: number) => void };
/** The steering that froze (owner, 2026-12-25). A phone can take a finger away without telling the page (a banner, a
 *  swipe from the edge, a call): the control then thought its thumb was still there and turned every new one away, with
 *  the last steering or the gas left on. The browser's own list of fingers settles it: at every touch, a held control
 *  with no finger on it but the one just landing is let go, and that new finger takes it over at once. */
export function watchOwners(owned: () => Owned[]): { refused: (el: HTMLElement, id: number, x: number) => void; stop: () => void } {
  let next: { el: HTMLElement; id: number; x: number } | null = null;
  const touches = (e: TouchEvent) => {
    const fresh = e.type === 'touchstart' ? new Set([...e.changedTouches].map((t) => t.identifier)) : null, want = next;
    next = null;
    for (const h of owned()) {
      if (h.id === undefined || !h.el) continue;
      const on = [...e.touches].filter((t) => t.target instanceof Node && h.el!.contains(t.target));
      if (!on.length) { h.drop(); continue; }
      // (a first press is fresh too: only one that was turned away can take the control over)
      if (want?.el === h.el && fresh && on.every((t) => fresh.has(t.identifier))) { h.drop(); h.take?.(want.id, want.x); }
    }
  };
  const on = ['touchstart', 'touchend', 'touchcancel'] as const;
  for (const k of on) addEventListener(k, touches, { capture: true, passive: true });
  return { refused: (el, id, x) => { next = { el, id, x }; }, stop: () => { for (const k of on) removeEventListener(k, touches, { capture: true }); } };
}

// ------------------------------------------------------------------------------------------------- holding the screen
// 'held': the browser or the app took the lock. 'later': it can, once the game is in full screen, which needs a tap (the
// next drive's). 'no': it can't.
export type HoldState = 'held' | 'later' | 'no';
type Lockable = { lock?: (o: string) => Promise<void>; unlock?: () => void };
type Plugin = { lock(o: { orientation: string }): Promise<void>; unlock(): Promise<void> };
const plugin = () => (globalThis as unknown as { Capacitor?: { Plugins?: { ScreenOrientation?: Plugin } } }).Capacitor?.Plugins?.ScreenOrientation;

let state: HoldState = 'no', turnNo = 0, asked = false, ourFull = false;
const subs = new Set<() => void>();
const set = (s: HoldState) => { state = s; for (const f of subs) f(); };

async function hold(want: ScreenHold): Promise<void> {
  const n = ++turnNo, p = IOS_APP ? plugin() : undefined, so = (typeof screen === 'object' ? screen.orientation : undefined) as Lockable | undefined;
  if (want === 'auto') {
    if (asked) { asked = false; try { if (p) await p.unlock(); else so?.unlock?.(); } catch { /* it was not held */ } }
    if (ourFull && document.fullscreenElement) { ourFull = false; void document.exitFullscreen().catch(() => undefined); }
    if (n === turnNo) set('no');
    return;
  }
  const kind = want === 'vertical' ? 'portrait' : 'landscape';
  const done = (s: HoldState) => { if (n === turnNo) set(s); };
  if (!p && typeof so?.lock !== 'function') return done('no');
  asked = true;
  const lock = () => (p ? p.lock({ orientation: kind }) : so!.lock!(kind));
  try { await lock(); return done('held'); } catch (e) {
    // refused outright (a desktop), or only until the page is in full screen (Chrome on Android)
    if (p || (e as Error)?.name === 'NotSupportedError' || !document.fullscreenEnabled || document.fullscreenElement) return done('no');
  }
  if (n !== turnNo) return;
  if (!(navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive) return done('later');
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    ourFull = true;
    await lock(); done('held');
  } catch {
    if (ourFull && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    ourFull = false; done('no');
  }
}

/** App.tsx: applies the choice when it is made, at the start, and at each drive (a tap the browser accepts for full screen) */
export function useScreenHold(want: ScreenHold, playing: boolean): void {
  const last = useRef<ScreenHold>('auto');
  useEffect(() => {
    if (last.current === want && (!playing || want === 'auto')) return;
    last.current = want;
    void hold(want);
  }, [want, playing]);
  useEffect(() => {
    // the player left full screen: the browser let the lock go with it
    const f = () => { if (!document.fullscreenElement && ourFull) { ourFull = false; if (state === 'held') set('later'); } };
    document.addEventListener('fullscreenchange', f);
    return () => document.removeEventListener('fullscreenchange', f);
  }, []);
}

/** the line under the setting: what this choice does on this device, as it stands now */
export function holdWords(want: ScreenHold, s: HoldState, ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints): string {
  const pad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1), ios = pad || /iPhone|iPod/.test(ua), it = pad ? 'iPad' : 'phone';
  if (want === 'auto') return `The game turns when you turn your ${it}.${ios ? ' If it doesn\'t, turn off the Portrait lock in Control Center.' : ''}`;
  const up = want === 'vertical';
  if (s === 'held') return `The screen stays ${up ? 'upright' : 'sideways'}${ourFull ? ' while the game is in full screen' : ''}.`;
  if (s === 'later') return `Your browser can hold the screen only in full screen. The game goes full screen when you start a drive.`;
  const who = IOS_APP ? 'This app' : ios && /Version\/[\d.]+.*Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPT\/|GSA|DuckDuckGo/.test(ua) ? 'Safari' : 'This browser';
  if (ios) return up ? `${who} can't hold the screen for you. Use the Portrait lock in Control Center.${pad ? '' : ' Here, Vertical only turns off the tip to turn your phone.'}`
    : `${who} can't turn the screen for you. Turn off the Portrait lock in Control Center, then hold your ${it} sideways.`;
  return up ? 'This browser can\'t hold the screen for you. Turn off Auto-rotate in your phone\'s settings.'
    : 'This browser can\'t turn the screen for you. Turn on Auto-rotate in your phone\'s settings, then hold it sideways.';
}

export function useHoldWords(want: ScreenHold): string {
  const s = useSyncExternalStore((f) => { subs.add(f); const off = onTurn(f); return () => { subs.delete(f); off(); }; },
    // (the app's plugin answers yes before the screen has turned, or when it can't: believe the screen itself)
    () => (state === 'held' && upright() !== (want === 'vertical') ? 'no' : state));
  return holdWords(want, s);
}

// ------------------------------------------------------------------------------------------------- the one-time tip
export const HINT_TURN = 'tsu.hint.turn';
export const TURN_TIP = 'Turn your phone for a wider view.';
const TIP_MS = 5000, FIRST_S = 12, CALM_S = 3, GAP_MS = 8000;
// anything that has the player's attention or the tip's place: a card, a prompt, a plate, another hint
const BUSY = '.overlay, .venue-prompt, .venue-park, .radio-card, .hb-hint, .bench-card, .loadbar, [role="dialog"], [role="alertdialog"], .activity-guide, .activity-result, :is(.hud-drift, .hud-rear, .hud-wrong, .hud-heat):not([hidden]), .hud-plate :is(.hud-nav, .hud-next, .hud-thr):not([hidden])';
const seen = () => { try { return localStorage.getItem(HINT_TURN) === '1'; } catch { return true; } };   // storage off: no tip

/** Free Drive on an upright phone, `on` while it may show: after FIRST_S of driving and CALM_S with straight steering, no
 *  brake and nothing else up. Marked seen as it shows; it goes by itself, at a tap, or when the phone turns. */
export function useTurnTip(queue: NoticeQueue, input: () => Input | null, on: boolean): void {
  useEffect(() => {
    if (!on || Math.min(screen.width, screen.height) >= 600 || seen()) return;
    let t = 0, calm = 0;
    const iv = setInterval(() => {
      t++;
      const i = input(), last = queue.log[queue.log.length - 1];
      const quiet = !!i && i.touch.active && !document.hidden && !i.touch.brake && !i.touch.handbrake && Math.abs(i.touch.steer) < 0.15
        && !queue.current && !queue.waiting.length && (!last || Date.now() - last.at > GAP_MS) && !document.querySelector(BUSY);
      calm = quiet ? calm + 1 : 0;
      if (t < FIRST_S || calm < CALM_S) return;
      clearInterval(iv);
      if (seen()) return;
      try { localStorage.setItem(HINT_TURN, '1'); } catch { return; }
      queue.push(TURN_TIP, 'info', { prio: 'tip', ms: TIP_MS, spot: 'side' });
    }, 1000);
    return () => clearInterval(iv);
  }, [on, queue]);
  // it said its piece: gone as the phone turns, or as the drive stops being the calm one it was for
  useEffect(() => {
    if (on) return;
    queue.waiting = queue.waiting.filter((n) => n.text !== TURN_TIP);
    if (queue.current?.text === TURN_TIP) queue.dismiss(queue.current.id);
  }, [on, queue]);
}

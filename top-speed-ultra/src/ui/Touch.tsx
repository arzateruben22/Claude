// On-screen controls for phones and tablets: drag the left pad to steer, hold GAS or BRAKE on the right.
// (Pause and View live in the top bar; on a phone Go to is in Pause's hold quick menu, App.tsx.)
//
// The handbrake lives on BRAKE (owner, 2026-11-24: "get rid of the drift button all entirely but find a way to
// incorporate it on the brake button but make the brake emblem that emblem"; the gesture he chose: "I like the flick but
// maybe a slide up option and it drifts as long as you hold it"). There is no separate HANDBRAKE button:
//   - press BRAKE: the brake, as before;
//   - slide the thumb UP from BRAKE past PULL_PX (a quick flick counts: the lift's own position is read too): the brake
//     lets go and the handbrake is pulled, and it stays pulled, drifting, for as long as the finger is held anywhere above
//     that line (sideways doesn't matter);
//   - slide back down onto BRAKE (under RELEASE_PX): braking again; lift: everything lets go.
// Input.touch.handbrake carries it (game/input.ts keeps a touch pull for TOUCH_HB_HOLD after the lift, so a flick lasts
// long enough for the rear to step out). BRAKE's icon is the owner's emblem (control/ui-refs/2026-11-24-brake-emblem.png):
// a red (P) inside two red arcs on a dark lens in a knurled chrome ring (Ultra; a flat version in Retro), with a short red
// arc on the ring that lights while the handbrake is pulled and drains over that hold. A one-time hint, "Slide up to
// drift", shows over BRAKE the first time it is pressed on this device. Keyboard Space stays the handbrake (input.ts).

import { useEffect, useRef } from 'react';
import { TOUCH_HB_HOLD, type Input } from '../game/input';
import { Ico } from './Icons';
import { onTurn, watchHeld, watchOwners, type Owned } from './turn';

export const PULL_PX = 28;      // how far up from where the thumb came down on BRAKE it must slide to pull the handbrake
export const RELEASE_PX = 20;   // back under this and it is the brake again (a thumb resting on the line doesn't flutter)
/** px of thumb for full lock */
const LOCK_PX = 70;
export const HINT_HB_SLIDE = 'tsu.hint.hbslide';

// the owner's emblem: the ring's short red arc (lit while pulled), the dark lens, the red (P) inside its two arcs
export function BrakeEmblem() {
  return (
    <span className="bk-emb" aria-hidden="true">
      <svg viewBox="0 0 40 40" width="40" height="40">
        <defs>
          <radialGradient id="bk-lens-g" cx="50%" cy="30%" r="70%"><stop offset="0" stopColor="#2a2d33" /><stop offset="0.55" stopColor="#101114" /><stop offset="1" stopColor="#040405" /></radialGradient>
        </defs>
        <circle className="bk-lens" cx="20" cy="20" r="14.2" />
        <circle className="bk-edge" cx="20" cy="20" r="14.6" />
        <circle className="bk-arc" cx="20" cy="20" r="17.6" pathLength={100} />
        <g className="bk-p">
          <circle cx="20" cy="20" r="7" />
          <path d="M17.7 24.2V15.8h2.9a2.45 2.45 0 0 1 0 4.9h-2.9" />
          <path d="M12.6 14.4A9.6 9.6 0 0 0 12.6 25.6M27.4 14.4A9.6 9.6 0 0 1 27.4 25.6" />
        </g>
      </svg>
    </span>
  );
}

export function Touch({ input, manual, onShift, onHint }: { input: Input; manual: boolean; onShift: (d: 1 | -1) => void; onHint: (text: string) => void }) {
  const knob = useRef<HTMLDivElement>(null);
  const start = useRef<{ id: number; x: number } | null>(null);
  const brake = useRef<HTMLDivElement>(null);
  const gasId = useRef<number | null>(null);
  const pad = useRef<HTMLDivElement>(null), gas = useRef<HTMLDivElement>(null);
  const owners = useRef<ReturnType<typeof watchOwners> | null>(null);
  const refused = (e: React.PointerEvent) => owners.current?.refused(e.currentTarget as HTMLElement, e.pointerId, e.clientX);
  // the thumb that came down on BRAKE: where, and whether it is above the line (the handbrake) now
  const slideRef = useRef<{ id: number; y: number; on: boolean } | null>(null);
  input.touch.active = true;
  useEffect(() => () => {
    // A pause can unmount the controls before the browser sends pointerup.
    start.current = null; slideRef.current = null; gasId.current = null;
    input.touch.gas = input.touch.brake = input.touch.handbrake = input.touch.splash = false;
    input.touch.steer = 0;
  }, [input]);
  // the one-time hint: the first time BRAKE is pressed on this device (when the drive is surely on screen and the thumb is
  // there); marked seen as it shows (the message line: App.tsx onHint)
  const firstBrake = () => {
    let seen = true;
    try { seen = localStorage.getItem(HINT_HB_SLIDE) === '1'; if (!seen) localStorage.setItem(HINT_HB_SLIDE, '1'); } catch { /* a convenience */ }
    if (seen) return;
    onHint('Brake: slide up to drift');     // (in the message line, like every word of a drive)
  };
  // (2027-01-01: "it can kind of get stuck or stop steering") a thumb past full lock takes the middle along with it, so the wheel comes back
  // the moment the thumb does, not only once it is all the way back inside the pad's reach
  const steerMove = (e: React.PointerEvent) => {
    const s = start.current; if (!s || e.pointerId !== s.id) return;
    if (Number.isNaN(s.x)) s.x = e.clientX;
    const d = e.clientX - s.x; if (Math.abs(d) > LOCK_PX) s.x = e.clientX - Math.sign(d) * LOCK_PX;
    steer(Math.max(-1, Math.min(1, d / LOCK_PX)));
  };
  const steer = (v: number) => { input.touch.steer = v; if (knob.current) knob.current.style.transform = `translateX(${(v * 52).toFixed(1)}px)`; };
  // An extra touch on the same control must neither take it over nor lift
  // the original thumb. Keep ownership separate for steering and each pedal.
  const steerUp = (e: React.PointerEvent) => {
    if (start.current?.id !== e.pointerId) return;
    start.current = null;
    steer(0);
  };
  const pedal = (which: 'gas' | 'brake', on: boolean) => (e: React.PointerEvent) => {
    e.preventDefault();
    if (which === 'gas') {
      if (on && gasId.current !== null) { refused(e); return; }
      if (!on && gasId.current !== e.pointerId) return;
      gasId.current = on ? e.pointerId : null;
      input.touch.gasFinger = on;
      if (!on) input.setSplash(false);
    }
    input.touch[which] = on;
    (e.currentTarget as HTMLElement).classList.toggle('down', on);
    if (on) try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* fine */ }
  };

  // Cops & Robbers: a thumb slid from GAS up onto the SPLASH button splashes, still on the gas (TagHud.tsx has the button)
  const gasMove = (e: React.PointerEvent) => {
    if (gasId.current !== e.pointerId) return;
    // (let go by a moment without the game's window, a banner say, with the thumb still down: it moves, so it is still there)
    if (!input.touch.gas) input.touch.gas = input.touch.gasFinger = true;
    if (!input.splashLive) return;
    const b = document.querySelector('[data-splash]')?.getBoundingClientRect();
    const on = !!b && e.clientX >= b.left - 8 && e.clientX <= b.right + 8 && e.clientY <= b.bottom + 4;
    if (on !== input.touch.splash) input.setSplash(on);
  };
  // the handbrake on or off (the brake the other way while the thumb is down)
  const pull = (on: boolean, held = true) => {
    if (input.touch.handbrake === on) return;
    input.touch.handbrake = on;
    input.touch.brake = !on && held;
    brake.current?.classList.toggle('pulled', on);
    brake.current?.classList.toggle('down', !on && held);
    if (on) { try { navigator.vibrate?.(16); } catch { /* no haptics here */ } }
  };
  const brakeDown = (e: React.PointerEvent) => {
    if (slideRef.current) { refused(e); return; }
    pedal('brake', true)(e);
    slideRef.current = { id: e.pointerId, y: e.clientY, on: false };
    firstBrake();
  };
  const brakeMove = (e: React.PointerEvent) => {
    const d = slideRef.current;
    if (!d || e.pointerId !== d.id) return;
    if (Number.isNaN(d.y)) d.y = e.clientY + (d.on ? PULL_PX : 0);   // the phone turned under this thumb: it starts again from here
    const up = d.y - e.clientY;
    if (!d.on && !input.touch.brake) input.touch.brake = true;      // (as GAS: let go without its thumb)
    if (!d.on && up >= PULL_PX) { d.on = true; pull(true); }
    else if (d.on && up < RELEASE_PX) { d.on = false; pull(false); }
  };
  const brakeUp = (e: React.PointerEvent) => {
    const d = slideRef.current;
    if (d?.id !== e.pointerId) return;
    // A quick flick can lift past the line before the next move arrives.
    if (!d.on && e.type === 'pointerup' && d.y - e.clientY >= PULL_PX) input.flickHandbrake();
    slideRef.current = null;
    pull(false, false);
    pedal('brake', false)(e);
    brake.current?.classList.remove('pulled');
  };

  // The phone turned mid-drive: the page's coordinates turned with it, so where a thumb came down means nothing now.
  // Steering goes straight and takes its middle from the thumb's next move; BRAKE's slide starts again from there too,
  // the brake or the handbrake as it was. A held GAS or BRAKE stays held (the pointer is captured, so its lift still
  // arrives), and one the system dropped without a word is let go (watchHeld).
  useEffect(() => {
    const el = (e: HTMLElement | null, id: number) => { try { e?.setPointerCapture(id); } catch { /* fine */ } };
    const held = (): Owned[] => [
        { el: pad.current, id: start.current?.id, drop: () => { start.current = null; steer(0); },
        take: (id, x) => { start.current = { id, x }; el(pad.current, id); } },
        { el: gas.current, id: gasId.current ?? undefined, drop: () => { gasId.current = null; input.touch.gas = input.touch.gasFinger = false; input.setSplash(false); gas.current?.classList.remove('down'); },
        take: (id) => { gasId.current = id; input.touch.gas = input.touch.gasFinger = true; gas.current?.classList.add('down'); el(gas.current, id); } },
        { el: brake.current, id: slideRef.current?.id, drop: () => { slideRef.current = null; input.touch.brake = input.touch.handbrake = false; brake.current?.classList.remove('down', 'pulled'); },
        // (where it landed is not known here: the slide starts from its next move, as after a turn)
        take: (id) => { slideRef.current = { id, y: NaN, on: false }; input.touch.brake = true; brake.current?.classList.add('down'); el(brake.current, id); } },
    ];
    // a finger the phone took away at any time, not only in a turn: the next touch frees its control (watchOwners)
    const w = owners.current = watchOwners(held);
    let stop = () => {};
    const off = onTurn(() => {
      if (start.current) { start.current.x = NaN; steer(0); }
      if (slideRef.current) slideRef.current.y = NaN;
      stop();
      stop = watchHeld(held);
    });
    return () => { off(); stop(); owners.current = null; w.stop(); };
  }, [input]);

  // An iPhone takes a thumb that rests on a control for a long press on text: its magnifier comes up and the thumb is taken from the game, so
  // the steering went straight and stayed there until the thumb was lifted (the owner's recording, 2026-12-31). Only a touchstart that is turned
  // down stops it; React's own listeners can't (they are passive). The pointer events go on as before.
  useEffect(() => {
    const els = [pad.current, gas.current, brake.current], no = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    for (const el of els) for (const k of ['touchstart', 'touchmove'] as const) el?.addEventListener(k, no, { passive: false });
    return () => { for (const el of els) for (const k of ['touchstart', 'touchmove'] as const) el?.removeEventListener(k, no); };
  }, []);

  return (
    <div className="touch">
      <div className="touch-steer" ref={pad}
        onPointerDown={(e) => { e.preventDefault(); if (start.current) { refused(e); return; } start.current = { id: e.pointerId, x: e.clientX }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ } }}
        onPointerMove={steerMove}
        onPointerUp={steerUp} onPointerCancel={steerUp} onLostPointerCapture={steerUp}
        aria-label="Steering: drag left or right">
        <span className="touch-reach" aria-hidden="true" />
        <span className="touch-hint">◀ steer ▶</span>
        <span className="touch-rod" aria-hidden="true" />
        <div className="touch-knob" ref={knob} />
      </div>
      <div className="touch-pedals">
        {manual && <div className="touch-shift"><button type="button" className="tbtn" onClick={() => onShift(-1)}>−</button><button type="button" className="tbtn" onClick={() => onShift(1)}>+</button></div>}
        <div className="brake-wrap">
          <div className="pedal brake" ref={brake} onPointerDown={brakeDown} onPointerMove={brakeMove} onPointerUp={brakeUp} onPointerCancel={brakeUp} onLostPointerCapture={brakeUp} role="button"
            style={{ '--hb-hold': `${Math.round(TOUCH_HB_HOLD * 1000)}ms` } as React.CSSProperties}
            onContextMenu={(e) => e.preventDefault()}
            aria-label="Brake. Slide up from it and hold for the handbrake, to drift"><BrakeEmblem /><span>BRAKE</span></div>
        </div>
        <div className="pedal gas" ref={gas} onPointerDown={pedal('gas', true)} onPointerMove={gasMove} onPointerUp={pedal('gas', false)} onPointerCancel={pedal('gas', false)} onLostPointerCapture={pedal('gas', false)} role="button" aria-label="Accelerate"><Ico name="speed" /><span>GAS</span></div>
      </div>
    </div>
  );
}

// The Race page's picture (owner's look B, 2026-12-21; it plays since 2026-12-23; a film since 2026-12-28, Film.tsx, and this is
// what stands in until its first shot is there, all there is with reduced motion, and what stays if it can't be had): the player's own car, from behind, in its
// own paint, driving down a wet neon street. Nothing is drawn on the graphics chip: the street is four seconds of Lincoln
// Avenue taken in the game (tools/menu-street.mjs loop), an animated picture and not a film, so no autoplay rule or Low Power
// Mode stops it; under it is a still of its first frame, which is what shows until it is decoded, and all there is with
// reduced motion. The car is a cut-out in white paint with a mask of where the paint is, and the paint's colour multiplied
// over it by CSS, so a repaint shows at once. Its ride, the rain and the glows are CSS (transform and opacity only).
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Game } from '../../game/Game';
import { figures, paintForEdition, type CarDef } from '../../game/cars';
import { wornLook } from '../garage/colors';
import type { Settings } from '../../game/settings';
import { FOUNDERS } from '../../game/progress';
import street from './art/street.webp';
import streetLoop from './art/street-loop.webp';
import { RIDES, RIDE_AS } from './art/rides';
import { bodyRow } from '../../ultra/atelier';
import { Film, coatOf, type FilmState } from './Film';

const RAIN = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240"><g stroke="#cfe6ff" stroke-width="1" stroke-linecap="round">${
  [[14, 20, 26], [38, 130, 18], [61, 60, 30], [83, 196, 22], [104, 12, 20], [121, 104, 28], [146, 168, 20], [163, 44, 24], [186, 118, 30], [29, 208, 16], [94, 148, 16], [176, 220, 14]]
    .map(([x, y, l], i) => `<path opacity="${(0.35 + (i % 4) * 0.12).toFixed(2)}" d="M${x} ${y}l-${(l * 0.1).toFixed(1)} ${l}"/>`).join('')}</g></svg>`)}")`;

/** true while the picture can be seen: Home is up with nothing over it (`on`), it isn't scrolled away, the page isn't hidden, and motion is welcome */
function useSeen(box: { current: HTMLElement | null }, on: boolean) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = box.current; if (!el || !on) { setSeen(false); return; }
    const calm = matchMedia('(prefers-reduced-motion: reduce)'); let near = false;
    const say = () => setSeen(near && !document.hidden && !calm.matches);
    const io = new IntersectionObserver((e) => { near = e[e.length - 1].isIntersecting; say(); });
    io.observe(el); document.addEventListener('visibilitychange', say); calm.addEventListener?.('change', say);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', say); calm.removeEventListener?.('change', say); };
  }, [box, on]);
  return seen;
}

/** the street driving by: laid over the still once its first frames are decoded, and gone (nothing kept or decoded) when it can't be seen */
function StreetLoop() {
  const img = useRef<HTMLImageElement>(null), [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true; const el = img.current!;
    el.decode().then(() => { if (live) setReady(true); }, () => {});    // (a browser that can't: the still stays)
    return () => { live = false; };
  }, []);
  return <img ref={img} className="nx-plate nx-loop" data-ready={ready || undefined} src={streetLoop} alt="" width={1080} height={970} decoding="async" />;
}

const WAIT_MS = 2500;
export function StreetHero({ game, car, paints, on = true }: { game: Game | null; car: CarDef; paints: Settings['paints']; on?: boolean }) {
  const box = useRef<HTMLDivElement>(null), seen = useSeen(box, on);
  const body = game?.bodyOn(car.id) || car.id, ride = RIDES[RIDE_AS[body] ?? body] ?? RIDES['rossini-gt'];   // (a fitted body, the OC Vespera, is its own picture)
  const worn = wornLook(car.id), hex = worn?.hex ?? paintForEdition(car, paints, game?.hypercarEdition ?? null);
  // the film (Film.tsx): today's street drives by under it only if the film is late (WAIT_MS) or can't be had, and not at all once it plays
  const shape = RIDE_AS[body] ?? body, [film, setFilm] = useState<FilmState>('loading'), [late, setLate] = useState(false), playing = film === 'playing';
  useEffect(() => { setLate(false); if (!seen) return; const t = window.setTimeout(() => setLate(true), WAIT_MS); return () => clearTimeout(t); }, [seen, shape]);
  // (once it runs it runs on through a change of car, as it always has, until a film plays or Home is unseen)
  const ran = useRef(false), loop = seen && !playing && (ran.current || film !== 'loading' || late); ran.current = loop;
  return (
    <div className="nx-street" ref={box} data-live={seen || undefined} aria-hidden="true" data-car={car.id} style={{ '--rain': RAIN } as CSSProperties}>
      <div className="nx-scene">
      <img className="nx-plate" src={street} alt="" width={1080} height={970} decoding="async" />
      {loop && <StreetLoop />}
      <i className="nx-glow a" /><i className="nx-glow b" />
      <div className="nx-ride" data-float={bodyRow(body)?.hover ? true : undefined} style={{ '--ar': ride.w / ride.h, '--w': ride.w / RIDES['rossini-gt'].w, '--paint': '#' + hex.toString(16).padStart(6, '0'), '--mask': ride.paint ? `url(${ride.paint})` : undefined } as CSSProperties}>
        <i className="nx-shade" />
        <img className="nx-mirror" src={ride.pic} alt="" />
        <span className="nx-body"><img src={ride.pic} alt="" width={ride.w} height={ride.h} />{ride.paint && <i className="nx-paint" />}</span>
        <i className="nx-tail" />
      </div>
      </div>
      <Film car={shape} coat={coatOf(hex, worn?.finish)} wide={car.name.length > 10} live={seen} onState={setFilm} />
      <i className="nx-rain far" /><i className="nx-rain" />
    </div>
  );
}

/** the car's three numbers, one line */
export function CarFigures({ car }: { car: CarDef }) {
  const f = figures(car);
  return <p className="nx-figs"><b>{f.hp.toLocaleString('en-US')}</b> hp · 0-60 in <b>{f.zeroSixty.toFixed(1)}</b> s · <b>{f.topMph}</b> mph</p>;
}

/** Founders' Road's two rings, over the card that says the numbers (progress.tsx HypercarProgress keeps the words) */
export function RoadRings({ game }: { game: Game }) {
  const f = game.progress.founders();
  const ring = (r: number, k: number, id: string) => { const len = 2 * Math.PI * r; return <>
    <circle cx="38" cy="38" r={r} stroke="rgba(255,255,255,0.12)" />
    {k > 0 && <circle cx="38" cy="38" r={r} stroke={`url(#${id})`} strokeLinecap="round" strokeDasharray={`${Math.max(0.5, Math.min(1, k) * len).toFixed(1)} ${len.toFixed(1)}`} transform="rotate(-90 38 38)" />}
  </>; };
  return <svg className="nx-rings" viewBox="0 0 76 76" fill="none" strokeWidth="8" aria-hidden="true" data-miles={FOUNDERS.miles}>{ring(30, f.milesFrac, 'nx-r1')}{ring(19, f.chaseFrac, 'nx-r2')}</svg>;
}

// The Race page's picture (owner's look B, 2026-12-21): the player's own car, from behind, in its own paint, on a wet neon
// street. It is a still, not a live scene: one picture of Lincoln Avenue taken in the game (tools/menu-street.mjs), one
// cut-out of each car in white paint with a mask of where the paint is, and the paint's colour multiplied over it by CSS.
// So a repaint shows at once and nothing is drawn on the graphics chip. The rain and the signs' glow are CSS (transform
// and opacity only), and stand still with reduced motion.
import type { CSSProperties } from 'react';
import type { Game } from '../../game/Game';
import { figures, paintForEdition, type CarDef } from '../../game/cars';
import { equippedPaint } from '../../store/locker';
import type { Settings } from '../../game/settings';
import { FOUNDERS } from '../../game/progress';
import street from './art/street.webp';
import { RIDES, RIDE_AS } from './art/rides';
import { bodyRow } from '../../ultra/atelier';

const RAIN = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240"><g stroke="#cfe6ff" stroke-width="1" stroke-linecap="round">${
  [[14, 20, 26], [38, 130, 18], [61, 60, 30], [83, 196, 22], [104, 12, 20], [121, 104, 28], [146, 168, 20], [163, 44, 24], [186, 118, 30], [29, 208, 16], [94, 148, 16], [176, 220, 14]]
    .map(([x, y, l], i) => `<path opacity="${(0.35 + (i % 4) * 0.12).toFixed(2)}" d="M${x} ${y}l-${(l * 0.1).toFixed(1)} ${l}"/>`).join('')}</g></svg>`)}")`;

export function StreetHero({ game, car, paints }: { game: Game | null; car: CarDef; paints: Settings['paints'] }) {
  const body = game?.bodyOn(car.id) || car.id, ride = RIDES[RIDE_AS[body] ?? body] ?? RIDES['rossini-gt'];   // (a fitted body, the OC Vespera, is its own picture)
  const worn = equippedPaint(car.id), hex = worn?.hex ?? paintForEdition(car, paints, game?.hypercarEdition ?? null);
  return (
    <div className="nx-street" aria-hidden="true" data-car={car.id} style={{ '--rain': RAIN } as CSSProperties}>
      <div className="nx-scene">
      <img className="nx-plate" src={street} alt="" width={1080} height={970} decoding="async" />
      <i className="nx-glow a" /><i className="nx-glow b" />
      <div className="nx-ride" data-float={bodyRow(body)?.hover ? true : undefined} style={{ '--ar': ride.w / ride.h, '--w': ride.w / RIDES['rossini-gt'].w, '--paint': '#' + hex.toString(16).padStart(6, '0'), '--mask': ride.paint ? `url(${ride.paint})` : undefined } as CSSProperties}>
        <i className="nx-shade" />
        <img className="nx-mirror" src={ride.pic} alt="" />
        <span className="nx-body"><img src={ride.pic} alt="" width={ride.w} height={ride.h} />{ride.paint && <i className="nx-paint" />}</span>
      </div>
      </div>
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

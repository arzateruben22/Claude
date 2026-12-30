// The mystery car's picture (game/mystery.ts): a black car from behind, on a turntable in a dark hall, one long light over it and
// its rear lights lit (tools/mystery-reveal.py). It is one picture, so nothing of the car can be uncovered.
import { useEffect, useRef } from 'react';
import { tireFire } from './mysteryFire';
import shape from './menu/art/mystery.webp';
import halo from './menu/art/mystery-halo.webp';
import vespera from './menu/art/mystery-vespera.webp';
import './mystery.css';

/** which black shape: the hypercar's is its showing; the OC Halo's and the OC Vespera's are only their headlights, lit, in the dark (tools/mystery-lights.py) */
export type Shape = 'hyper' | 'halo' | 'vespera';
const SHAPES: Record<Shape, string> = { hyper: shape, halo, vespera };

/** `fire`: a burst of flame off its tires after seven seconds, then every ten (the big pictures of the hypercar; not the garage's little row) */
export function MysteryCar({ className = '', of = 'hyper', fire = false }: { className?: string; of?: Shape; fire?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), burn = fire && of === 'hyper';
  useEffect(() => (burn && ref.current ? tireFire(ref.current) : undefined), [burn]);
  return <span className={'myst ' + className} aria-hidden="true"><img src={SHAPES[of]} alt="" draggable={false} />{burn && <canvas ref={ref} />}</span>;
}

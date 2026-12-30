// The mystery car's picture (game/mystery.ts): the shape of a car with nothing on it, black against a glow. The
// black is in the picture itself, so nothing of the car can be uncovered.
import shape from './menu/art/mystery.webp';
import halo from './menu/art/mystery-halo.webp';
import vespera from './menu/art/mystery-vespera.webp';
import './mystery.css';

/** which black shape: the hypercar's has the aurora; the OC Halo's and the OC Vespera's are only their headlights, lit, in the dark (tools/mystery-lights.py) */
export type Shape = 'hyper' | 'halo' | 'vespera';
const SHAPES: Record<Shape, string> = { hyper: shape, halo, vespera };

export const MysteryCar = ({ className = '', of = 'hyper' }: { className?: string; of?: Shape }) => (
  <span className={'myst ' + className} aria-hidden="true"><img src={SHAPES[of]} alt="" draggable={false} /></span>);

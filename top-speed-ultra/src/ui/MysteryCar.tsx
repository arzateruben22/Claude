// The mystery car's picture (game/mystery.ts): the shape of a car with nothing on it, black against a glow. The
// black is in the picture itself, so nothing of the car can be uncovered.
import shape from './menu/art/mystery.webp';
import './mystery.css';

export const MysteryCar = ({ className = '' }: { className?: string }) => (
  <span className={'myst ' + className} aria-hidden="true"><img src={shape} alt="" draggable={false} /></span>);

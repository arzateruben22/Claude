import type { CastId } from '../onfoot/cast';

// Recurring cast, each with a signature ride. Never clone the selected driver.
const cast = [
  { id: 'leila-farahani', car: 'coupe', paint: 0xa81d40 },
  { id: 'danny-tran', car: 'sedan', paint: 0x2d82a5 },
  { id: 'jas-cruz', car: 'suv', paint: 0xc9b48b },
] as const;
export const guests = (driver: CastId | null) => cast.filter(c => c.id !== driver).slice(0,2);
export const POSE = 4.8;
const linear = (x:number) => Math.min(1,Math.max(0,x));
const ease = (x:number) => { const t=linear(x); return t*t*(3-2*t); };

export function crewShot(seconds:number, reduced:boolean, aspect:number) {
  const t = reduced ? POSE : Math.min(seconds,POSE);
  const open = ease((t-.6)/.9) - ease((t-2.3)/1.0);
  const move = linear((t-1.55)/2.15);
  const pose = ease((t-1.55)/3.25);
  // One close tracking shot across the headlamps to the inner door, then
  // a wide cut to the lineup so nobody appears on camera out of thin air.
  const intro = t<1.55, detail=ease(t/1.55);
  const fov = 35 + Math.max(0,1-aspect)*36;
  const halfWidth = 4.9 - 2.65*pose;
  const distance = Math.max(5.55,halfWidth/(aspect*Math.tan(fov*Math.PI/360)));
  return {
    lamps: .15 + .85*ease(t/.65) - .55*ease((t-1.55)/1.9),
    open, move, reveal:t>=1.55, posed:t>=POSE, fov,
    eye: intro ? [-2.77+detail*1.23,.64+detail*.48,6.2-detail*1.3] as const
      : [-1.2*(1-pose), .64+pose*.56, 1.2+pose*2.8+distance] as const,
    aim: intro ? [-3.1+detail*1.04,.72+detail*.13,1.95-detail*1.5] as const
      : [0,1.1,1.2+pose*2.8] as const,
  };
}

// The two guests step out beside their cars before converging behind the
// driver. The camera cuts from the door detail to the trio as they step out.
export function blocking(side:number, progress:number) {
  return {
    x: side*(2-.96*progress),
    z: side ? 1.45+progress*2.55 : 2.74+progress*1.54,
    yaw: -side*(progress<1 ? .36 : .19),
  };
}

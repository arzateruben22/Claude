import { STREETS_CLOSED } from '../../streets-open';

// Distances are on the district grid, before the floating-origin transform.
// The short buffer protects the full footprint of the outermost buildings.
export const harborRange=(x:number,z:number)=>STREETS_CLOSED?Infinity:Math.max(Math.abs(x+7879.2),Math.abs(z+8413.75));
export const inHarbor=(x:number,z:number)=>harborRange(x,z)<=183;

// The original district uses a night film even on a clear evening. Ease
// that art treatment away before entering the surveyed block. Actual
// surface water always wins. This never changes grip or the weather.
export function pavingWet(x:number,z:number,dusk:number,water:number) {
  const distance=harborRange(x,z);
  const film=.85*dusk;
  if(distance>=295 || water>=film) return Math.max(water,film);
  if(distance<=183) return water;
  const t=(distance-183)/112;
  return Math.max(water,film*t*t*(3-2*t));
}

// The next block is visible from the junction. Keep its mapped low roofs
// instead of adding the old fictitious tower storeys and cross-road gates.
// The surveyed replacements themselves stop at the original lot boundary.
export const harborApproach=(x:number,z:number)=>harborRange(x,z)<=360;

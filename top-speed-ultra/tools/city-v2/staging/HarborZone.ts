import { STREETS_CLOSED } from '../../streets-open';

// Distances are on the district grid, before the floating-origin transform.
// The short buffer protects the full footprint of the outermost buildings.
export const harborRange=(x:number,z:number)=>STREETS_CLOSED?Infinity:Math.max(Math.abs(x+7879.2),Math.abs(z+8413.75));
export const inHarbor=(x:number,z:number)=>harborRange(x,z)<=183;

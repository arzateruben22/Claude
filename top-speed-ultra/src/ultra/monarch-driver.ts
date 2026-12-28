// Somebody at the OC Monarch's wheel, seen through its smoked glass: the Halo's own figure (halo-driver.ts), sat RAISE higher with
// this roof over it. Loaded on its own, after the car.
import { seatDriver as sit } from './halo-driver';
import { canY, RAISE } from './monarch-body';
export function seatDriver(o: Parameters<typeof sit>[0]) { const d = sit({ ...o, over: (x, z) => canY(x, z) - RAISE }); d.group.position.y = RAISE; return d; }

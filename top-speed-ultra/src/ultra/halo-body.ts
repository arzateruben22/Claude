// The OC Halo's body (owner-refs/oc-ultra-master-2026-12-16/.../vehicles/hover/art/OC_Halo.png and Halo_Coast_Drive.png;
// owner-refs/briefs/prize-cars-2026-12-21.md build 2), in the donor's frame: x right, y up, the nose at -z.
//
// THE DONOR IS THE VELA E. Measured (preview/car.ts buildCar, the painted shell; preview/car-shape.ts; game/cars.ts):
//   car            length z            half-width  roof   seat offset        how a player gets it
//   Rossini GT     -2.298 .. 2.300     0.982       1.316  none               the first car, a petrol V8
//   Folata         -2.116 .. 2.100     0.936       1.306  none               50 miles, 38 cm shorter
//   Tempesta       -2.420 .. 2.360     1.011       1.307  none               cases; the OC Vespera's donor already
//   Vela E         -2.356 .. 2.400     0.990       1.313  none               300 miles; ELECTRIC, the longest wheelbase (2.80 m)
//   OC Hypercar    -2.392 .. 2.290     1.034       1.121  0.10, -0.15, -0.10 paid; roof 19 cm too low for this canopy
//   Rovente        -2.429 .. 2.290     1.034       1.121  0.125, -0.15, -0.1 paid
// The Halo is a long quiet coupe with no engine to hear and a tall glass canopy: the Vela E is the one electric car, the
// longest of the earnable ones, its seat and eye are the shared ones (preview/spec.ts EYE), and a player earns it by
// driving. Its row in cars.ts, its physics and its collision box (2.30 by 0.99 m half) are untouched.
import { EYE, WHEEL_AT, WHEEL_TILT } from '../preview/spec';

export const HALO = 'oc_halo';
export const DONOR = 'vela-e' as const;
/** the driver's seat, eye and yoke: the Vela E's own, which are the shared driver's (metres, the car's frame) */
export const SEAT = { eye: EYE, x: EYE.x, hip: [EYE.x, 0.45, 0.16] as const, yoke: WHEEL_AT, tilt: WHEEL_TILT };
/** How it stands. The body is drawn where it FLOATS: at y 0 the keel is `keel` above the road and the skids' soles `sole`,
 *  so the eye is the donor's while driving. `parked` is the body group's y once it has settled: soles on the ground
 *  (2 mm clear), the keel 37 mm up. `bob` is the soft bob's largest swing either way (none with reduced motion) */
export const HOVER = { keel: 0.185, sole: 0.15, float: 0, parked: -0.148, bob: 0.012, settle: 1.0, lift: 1.2 } as const;
/** The room, for the cockpit and the cabin seen through the glass alike. The canopy is one arc of glass: its height over
 *  the middle is canY(0, z), its foot runs at `belt`. The windscreen's foot, its header, the driver's door glass's ends;
 *  the dash's top and face, the one line of light from door to door, and the clear pane that carries the digits */
export const ROOM = {
  belt: 0.85, halfW: 0.8, floor: 0.3, roof: 1.335, screenFoot: -1.22, header: -0.3, doorGlass: [-0.86, 0.5],
  dash: { top: 0.852, faceZ: -0.62, halfW: 0.7, lineY: 0.806 }, pane: { at: [-0.37, 0.925, -0.73], w: 0.27, h: 0.085, tilt: -0.22 },
} as const;

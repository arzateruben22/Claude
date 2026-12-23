// Local accents for the cantina exterior. Join the district's existing lights,
// weather and materials while its tile is resident. The tile owns its material.
import type * as THREE from 'three';
import { TRAFFIC_SPECS } from '../preview/traffic';
import { Batch } from './anaheim/StreetMesh';
import { CLAUDINA } from './anaheim/Claudina';
import { BAR_POLES, BAR_ROWS, COURT_CARS, barX } from './anaheim/VenueLots';
import type { District } from './anaheim/District';
import { courtMarks } from './venueCourt';

const accents = new WeakMap<District, { trim: THREE.Mesh; tile: THREE.Mesh }>();

export function courtTrim() {
  const b = new Batch();
  b.venue(() => {
    for (const [x, z] of BAR_POLES) b.lamps.push({ x, z });
    courtMarks((colour, lit, a, c, d, e) => {
      const vertex = ([x,y,z]: number[]) => [x, y || -0.019, z];
      b.quad(lit ? -colour : colour, ...vertex(a), ...vertex(c), ...vertex(d), ...vertex(e));
      // The backplate should catch light too. Use a softer wash than the
      // white P and edge strips: brighter, the teal washes out and the P with it.
      if (!lit && a[1] > 0) b.uplight(54, 72);
    });
    // Carry the three accessible spaces and the reflective stripes around
    // the corner. Their stall centres come from the same plan as the cars.
    for (const bay of [5, 6, 7]) {
      const x = barX(bay), z = BAR_ROWS[3];
      if (bay === 6) b.quad(0x356aa5, x-1.26,-.031,z-2.65, x-1.26,-.031,z+2.65, x+1.26,-.031,z+2.65, x+1.26,-.031,z-2.65);
      for (let i = 0; i < 5; i++) {
        const v = z + 1.85 - i * .86;
        b.quad(0xe9eff0, x+.85,-.018,v, x+.85,-.018,v+.1, x+1.22,-.018,v-.32, x+1.22,-.018,v-.42);
      }
    }
    // The street models already have tyres, glass and paint. Add inset
    // bright rims, pillars and lamp lenses using their measured body lines.
    for (const car of COURT_CARS.stoppage) {
      const { len, wid, wb, belt, roof, ws0, bl1 } = TRAFFIC_SPECS[car.kind];
      const c = Math.cos(car.face), s = Math.sin(car.face), w = wid / 2;
      const p = (u:number, y:number, v:number) => [car.x+c*u+s*v, y-.034, car.z-s*u+c*v];
      for (const side of [-1,1]) {
        const edge = side*(w-.067), peak = side*(w-.219);
        b.quad(0x19242b, ...p(edge,belt,.12), ...p(edge,belt,.24), ...p(peak,roof,.24), ...p(peak,roof,.12));
        b.quad(0xb6c9d1, ...p(edge,belt,ws0), ...p(edge,belt,bl1), ...p(edge,belt+.031,bl1-.02), ...p(edge,belt+.031,ws0+.02));
        b.uplight(5, 36);
        for (const axle of [-wb/2, wb/2]) {
          const rim = (d:number,y:number) => p(side*(w+.025),y,axle+d);
          b.patch(0xadbac6,[0,1,2,0,2,3,0,3,4,0,4,5],
            [...rim(-.19,.32), ...rim(-.095,.16), ...rim(.095,.16), ...rim(.19,.32), ...rim(.095,.48), ...rim(-.095,.48)],
            [.71,.46,.55,.81,1.16,1.32]);
        }
        const lens = (l:number,y:number) => p(side*l*w,y,-len/2+.08*(y-.19)/(belt-.19)-.009);
        b.quad(0xd6e4eb, ...lens(.52,belt-.19), ...lens(.91,belt-.17), ...lens(.9,belt-.064), ...lens(.46,belt-.09));
        b.uplight(23,58);
      }
      const plate = (u:number, y:number) => p(u,y,len/2-.08*(y-.19)/(belt-.19)+.009);
      b.quad(0xe6dac2, ...plate(-.19,.39), ...plate(.19,.39), ...plate(.19,.57), ...plate(-.19,.57));
    }
  });
  return b;
}

export function syncCourt(city: District, enabled: boolean) {
  const active = accents.get(city);
  if (!enabled || !city.junctions.has(CLAUDINA)) {
    active?.trim.removeFromParent();
    return;
  }
  // A trim born on a Retro tile inherits its temporary toon material.
  // Follow the tile through restyles and reacquire it if the source streamed out.
  const tile = active?.tile.parent === city.group ? active.tile :
    city.group.children.find(o => o !== active?.trim && (o as THREE.Mesh).geometry?.hasAttribute('streetLamp')) as THREE.Mesh | undefined;
  if (!tile || Array.isArray(tile.material)) return;
  if (active) {
    active.tile = tile;
    if (active.trim.material !== tile.material) active.trim.material = tile.material;
    return;
  }
  const trim = courtTrim().mesh(tile.material);
  trim.name = 'Claudina Court trim';
  const release = () => trim.removeFromParent();
  city.group.addEventListener('removed', release);
  trim.addEventListener('removed', () => {
    city.group.removeEventListener('removed', release);
    accents.delete(city);
    trim.geometry.dispose();
  });
  accents.set(city, { trim, tile });
  city.group.add(trim);
}

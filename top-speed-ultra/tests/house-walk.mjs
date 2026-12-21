// CPU walkability regression. No browser, rendered game or on-foot build needed.
// tests/house-journey.mjs covers the rendered arrival, editor and drive back.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles: [js]} = await build({
  bundle: true, write: false, platform: 'node', format: 'cjs',
  define: { 'import.meta.env': '{}' }, loader: {'.webp':'dataurl', '.glb':'dataurl'},
  stdin: { resolveDir: process.cwd(), contents: `
    export { buildHouse, HouseGrid, loc, frame, whereIs } from './src/onfoot/venues/house/build';
    export { L, HALF_W, DEPTH, DUPONT_X, FORECOURT } from './src/onfoot/venues/house/def';
    export { ORIGIN } from './src/onfoot/lot57/coords';
    export { Kit } from './src/onfoot/lot57/geom';
    export { buildLot } from './src/onfoot/lot57/lot';
    export { buildVenue } from './src/onfoot/lot57/venue';
    export { buildStreets } from './src/onfoot/lot57/data';
    export { ColliderSet, box } from './src/onfoot/lot57/collide';
    export { Player } from './src/onfoot/lot57/player';
    export { driverDoor } from './src/onfoot/engine/lot-arrival';
    export { COURT_CARS } from './src/game/anaheim/VenueLots';` },
});
const mod = {};
// Only the sign needs a canvas. Pass a local stand-in to its module; no browser APIs are installed globally.
const canvas = { getContext: () => ({ fillRect(){}, strokeRect(){}, fillText(){}, scale(){} }) };
new Function('module', 'document', js.text)(mod, { createElement: () => canvas });
const { buildHouse, HouseGrid, loc, frame, whereIs, L, HALF_W, DEPTH, DUPONT_X, FORECOURT, ORIGIN,
  Kit, buildLot, buildVenue, buildStreets, ColliderSet, box, Player, driverDoor, COURT_CARS } = mod.exports;
const kit = new Kit();
const streets = buildStreets(kit, {}, (x, z) => {
  const [a, b] = frame(x,z);
  return Math.abs(a) < HALF_W + 1 && b > -43 && b < DEPTH + 1;
});
const phases = [];
const house = await buildHouse(kit, {}, {}, async part => phases.push(part));
assert.deepEqual(phases, ['garage','forecourt','studio','furniture']);
const lot = buildLot(kit, {});
const venue = buildVenue(kit, {fire:{map:{}}});
const grid = new HouseGrid(-392, -104, 304, 192);
grid.fillPoly(grid.region, streets.blockRing);
for (const ring of house.region) grid.fillPoly(grid.region, ring);
grid.rect(grid.region, 61, -10, 77, -6);
grid.rect(grid.region, 73, -28, 77, 12);
const region = grid.region.slice();
const parked = COURT_CARS.lot57.map(car => box(car.x - ORIGIN.x, car.z - ORIGIN.z, 2.1, 5, car.face, 'car', true, false));
let legs = 0, maxStep = 0;
function tour({stall, spawn, door}, curb) {
  const set = new ColliderSet();
  set.add(...streets.colliders, ...house.colliders, ...venue.colliders, ...lot.colliders, ...parked,
    box(stall.x, stall.z - .15, 2.05, 4.7, stall.face, 'car', true, false));
  set.rebuild();
  grid.region.set(region);
  if (curb) grid.rect(grid.region, 61, door.z - 4, 77, door.z + 4);
  grid.computeFree(set);
  const p = new Player(set, grid, () => false);
  assert(p.place(spawn.x, spawn.z));
  assert(Math.hypot(p.x - spawn.x, p.z - spawn.z) <= .6, 'Blocked car door');
  for (const [room, [x,z]] of [
    ['garage', loc(1.2,4.55)], ['studio', loc(13.8,1.95)], ['terrace', loc(16,8)],
    ['forecourt', [door.x,door.z]],
  ]) {
    assert(p.goTo(x,z,null), 'No path to '+room);
    for (let tick=0; p.path && tick < 10000; tick++) {
      const before = p.y;
      p.step({x:0, y:0, run:false});
      maxStep = Math.max(maxStep, Math.abs(p.y-before));
    }
    assert(!p.gaveUp && !p.rescues && !p.path, 'Could not finish '+room+' walk');
    assert.equal(whereIs(p.x,p.z),room);
    assert(Math.hypot(p.x-x,p.z-z) < .8, 'Stopped short of '+room);
    assert(Math.abs(p.y - (['terrace','studio'].includes(room) ? L.floorY : 0)) < .05);
    legs++;
  }
}

// The original lot needs no extra region opened on the road.
tour({stall:lot.mine, door:lot.door, spawn:lot.door},false);
for (const dx of [-4.3,-2.15,0,2.15,4.3]) for(let dz=-16; dz<=16; dz+=4) for(const face of [0,Math.PI]) {
  tour(driverDoor({x:DUPONT_X+dx, z:FORECOURT.z+dz, face}, [ORIGIN.x, ORIGIN.z]),true);
}
assert(maxStep < .03, 'Vertical discontinuity on stair');
assert.equal(legs,364);
console.log('PASS 364 walking legs across 90 curb poses and the original lot. Worst vertical step',maxStep.toFixed(4),'m');

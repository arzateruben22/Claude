// CPU walkability regression. No browser, rendered game or on-foot build needed.
// tests/house-journey.mjs covers the rendered arrival, editor and drive back.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles: [js]} = await build({
  bundle: true, write: false, platform: 'node', format: 'cjs',
  define: { 'import.meta.env': '{}' }, loader: {'.webp':'dataurl', '.glb':'dataurl', '.css':'text'},
  stdin: { resolveDir: process.cwd(), contents: `
    export { buildHouse, HouseGrid, loc, frame, whereIs } from './src/onfoot/venues/house/build';
    export { L, HALF_W, DEPTH, DUPONT_X, FORECOURT, SHOP_SIGN, STUDIO_POST, postLetters } from './src/onfoot/venues/house/def';
    export { ORIGIN, PLAN, offerStudio } from './src/onfoot/lot57/coords';
    export { Embed } from './src/onfoot/embed';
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
let legend;
const canvas = { getContext: () => ({ fillRect(){}, strokeRect(){}, fillText(name){legend=name;}, scale(){} }) };
const pending = [];
new Function('module', 'document', 'requestAnimationFrame', js.text)(mod, { createElement: () => canvas }, cb => pending.push(cb));
const { Embed, PLAN, offerStudio } = mod.exports;
// A slow GPU can defer every paint. Use a separate loader with deterministic
// scheduler hooks and verify each completed or aborted slice retires its peer.
{
  const frames=new Map(), tasks=new Map(), child={};
  let token=0;
  const enqueue=(list,cb)=>{ list.set(++token,cb); return token; };
  const run=list=>{ assert.equal(list.size,1); const [[id,cb]]=list; list.delete(id); cb(); };
  new Function('module','document','requestAnimationFrame','cancelAnimationFrame','setTimeout','clearTimeout',js.text)(
    child,{createElement:()=>canvas,hidden:false},cb=>enqueue(frames,cb),id=>frames.delete(id),
    (cb,ms)=>{assert.equal(ms,50);return enqueue(tasks,cb);},id=>tasks.delete(id));
  const host=new child.exports.Embed();
  host.crossing={held:true,presented:false};
  const slow=host.buildFrame();
  run(tasks); await slow; assert.equal(frames.size,0);
  const painted=host.buildFrame();
  run(frames); await painted; assert.equal(tasks.size,0);
  host.crossing.presented=true;
  const visible=host.buildFrame();
  assert.equal(tasks.size,0); run(frames); await visible;
  host.crossing.presented=false;
  const dropped=assert.rejects(host.buildFrame(), /disposed while loading/);
  host.stop(); run(tasks); await dropped; assert.equal(frames.size,0);
}

// Stop the first staged visit while it is yielding. Only the second visit
// may advance, and each visit releases its own scene exactly once.
const first = new Embed(), second = new Embed(), releases = [];
first.cleanup = () => releases.push('first');
second.cleanup = () => releases.push('second');
const cancelled = assert.rejects(first.buildFrame(), /disposed while loading/);
first.stop();
const active = second.buildFrame();
for (const cb of pending.splice(0)) cb();
await Promise.all([cancelled, active]);
first.stop();
assert.deepEqual(releases, ['first']);
assert.equal(second.dead, false);
second.retireScene();
second.stop();
assert.deepEqual(releases, ['first','second']);
let probes = 0;
for (const {x0,x1,z0,z1} of [PLAN.lawn, PLAN.trucks]) {
  for(let x=x0+.5;x<x1;x++) for(let z=z0+.5;z<z1;z++) {
    assert.equal(offerStudio(x,z), false, 'Studio offered inside fence at '+[x,z]);
    probes++;
  }
}
assert.equal(offerStudio(PLAN.eastFence.x + 1,-8), true);
assert.equal(offerStudio(40,25), true);
console.log('PASS staged cancellation and re-park,',probes,'lawn and food truck positions');
const { buildHouse, HouseGrid, loc, frame, whereIs, L, HALF_W, DEPTH, DUPONT_X, FORECOURT, SHOP_SIGN, STUDIO_POST, postLetters, ORIGIN,
  Kit, buildLot, buildVenue, buildStreets, ColliderSet, box, Player, driverDoor, COURT_CARS } = mod.exports;
const kit = new Kit();
// (The Schefller's shell copies two of the walk's materials; the walls and colliders tested here need none of the paint)
const plain = { clone: () => ({}) };
const streets = buildStreets(kit, { bldGlass: plain, paint: plain }, (x, z) => {
  const [a, b] = frame(x,z);
  return Math.abs(a) < HALF_W + 1 && b > -43 && b < DEPTH + 1;
});
const phases = [];
const house = await buildHouse(kit, {}, {}, async part => phases.push(part));
assert.deepEqual(phases, ['garage','forecourt','studio','furniture']);
assert.equal(legend, 'OC TIRES');
assert.equal(SHOP_SIGN, legend);
assert(house.sign.material.emissiveMap && house.sign.material.emissiveMap === house.sign.material.map);
assert.equal(STUDIO_POST.text, 'P STUDIO');
const paint = kit.get('house-paint', {}), xPost = DUPONT_X + 7.2 - ORIGIN.x, zPost = FORECOURT.z - 4.8 - ORIGIN.z;
const facing = new Set();
let strokes = 0;
postLetters((l, r, y, hi, z) => {
  // Locate each glyph's lower left corner in the emissive street-light
  // channel with the correct outward-facing normal for that approach.
  const side = Math.sign(z - ORIGIN.z - zPost);
  let match = false;
  for (let i = 0; i < paint.pos.length; i += 3) {
    if (Math.abs(paint.pos[i] - (l - ORIGIN.x)) > .001 || Math.abs(paint.pos[i+1] - y) > .001 ||
        Math.abs(paint.pos[i+2] - (z - ORIGIN.z)) > .001) continue;
    if (paint.nor[i+2] === side && paint.self[i+1] > 1) match = true;
  }
  assert(match, 'Missing or unlit P STUDIO stroke');
  strokes++;
  facing.add(side);
});
assert.equal(strokes, 2 * (6 + 5 + 5 + 9 + 8 + 5 + 8)); // P S T U D I O, both ways
assert.equal(facing.size, 2);
assert(house.colliders.some(c => c.k === 'circ' && c.tag === 'pole' && Math.hypot(c.ax-xPost,c.az-zPost) < .001));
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

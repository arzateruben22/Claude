// Exercise the same baked map and city objects as the browser, without WebGL.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const result = await build({
  stdin: { contents: "export * from './src/game/anaheim/District'; export * from './src/game/settings'; export * from './src/game/anaheim/Signals'", resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
  plugins: [{ name: 'raw', setup(b) {
    b.onLoad({filter:/drive\.json$/}, async ({path}) => ({ contents: await readFile(path,'utf8'), loader:'text' }));
  } }],
});
const { District, CITY_STARTS, ANAHEIM_EXITS, canDrive, approaches } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
const city = new District();
const {graph} = city;
function check(at,ramp) {
  const {path,s,lane} = city.start(at,ramp);
  const p = path.at(s,path.laneCenter(lane));
  assert([p.x,p.z,p.h,s].every(Number.isFinite), 'bad pose');
  assert.ok(graph.near(p.x,p.z).length);
  assert.ok(!/Disney|Magic Way|Angels|Ducks/i.test(path.label));
  city.stream(p.x,p.z,30);
  assert.equal(city.group.children.length,25);
  assert.ok(city.group.children.every(mesh => mesh.geometry.attributes.position.count > 0));
  console.log(at.label || ramp, path.label, p.x.toFixed(1),p.z.toFixed(1), 'heading',p.h.toFixed(2));
  return p;
}
for (const [id,[x,z]] of Object.entries(ANAHEIM_EXITS)) {
  const p = check({ x:x/10,z:z/10,h:0 },+id);
  assert.ok(Math.hypot(p.x-x/10,p.z-z/10)<20, id);
}
for (const start of CITY_STARTS) {
  const p = check(start);
  assert.ok(Math.hypot(p.x-start.x,p.z-start.z)<15, start.label);
}
assert.deepEqual(graph.data.names.filter(s => /Disney|Magic Way|Angels|Ducks/i.test(s)),[]);
for (let t = 0; t < 72; t+=0.5) assert(!(canDrive(0,t) && canDrive(Math.PI/2,t)));
assert(canDrive(0,0) && canDrive(Math.PI/2,18));
let km = 0, signals = 0;
for (const road of graph.links) {
  const p = road.path();
  assert.ok(p.len > 0 && Number.isFinite(p.len));
  km += p.len/1000;
  signals += approaches(graph,road).length;
  assert.ok(graph.near(p.xs[0],p.zs[0]).includes(road));
}
assert(signals > 100);
console.log(signals,'signal approaches');
console.log(km.toFixed(2), 'km', graph.links.length, 'links,', Object.keys(ANAHEIM_EXITS).length, 'ramps,', graph.data.buildings.length,'footprints');
city.dispose();

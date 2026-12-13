// Run at the game root. The road and deck triangles come from Roads.buildChunk.
// No WebGL or texture generation is needed for vertical ray intersections.
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const dir = process.argv[2] || 'tests/out/second';
mkdirSync(dir, {recursive: true});
const outfile = resolve(dir, 'crossings.mjs');
await build({stdin: { contents: `
  export { Network } from './src/game/world/Network';
  export { Roads } from './src/game/world/Roads';
  export { mats } from './src/game/road/props';
  export * as THREE from 'three';
`, resolveDir: process.cwd()}, bundle: true, platform: 'node', format: 'esm', outfile});
const { Network, Roads, mats, THREE: T } = await import(pathToFileURL(outfile));
const net = await Network.load();
const m = Object.fromEntries('asphalt shoulder under paint wall jersey cushion'.split(' ').map(k => [k, new T.MeshBasicMaterial({side:T.DoubleSide})]));
mats.concrete = () => m.under;
const roads = Object.assign(Object.create(Roads.prototype), {net, m, group:new T.Group(), signsBy:new Map()});
const samples = [[86,367,57],[151,274,10],[207,240,1],[221,534,218],[233,298,14],[282,235,504],[298,431,70],
  [558,379,69],[608,279,12],[703,366,1],[705,544,240],[751,365,9],[784,382,29],[794,87,407],
  [801,311,12],[860,280,5],[1021,360,137]];
const r = new T.Raycaster(), down = new T.Vector3(0, -1, 0), origin = new T.Vector3();
const f = n => +n.toFixed(3), result = [];
for (const [id, upper, lower] of samples) {
  const p = net.paths[id], chunks = [], meshes = [];
  for (let k=0; k*160 < p.end; k++) {
    if ([upper,lower].every(s => s < k*160-25 || s > (k+1)*160+25)) continue;
    const b = roads.buildChunk({path:p, k});
    chunks.push(b);
    b.group.position.set(b.ox,0,b.oz);
    b.group.updateMatrixWorld(true);
    meshes.push(...b.group.children.filter(o => [m.asphalt,m.under,m.shoulder,m.wall,m.jersey].includes(o.material)));
  }
  const row = {id, label:p.label, end:f(p.end), overlaps:0, surface:null, soffit:null, center:null};
  for (let s = Math.max(0,lower-20); s <= Math.min(lower+20, p.end); s+=0.25) {
    for (let lane=0; lane<p.lanes; lane++) for (const off of [-1.7,-0.9,0,0.9,1.7]) {
      const d = p.laneCenter(lane)+off, a = p.at(s,d), pr = p.project(a.x,a.z,upper), u = p.at(pr.s, pr.d);
      if (Math.abs(upper-pr.s)>24 || pr.s<0 || pr.s>p.end || Math.hypot(a.x-u.x,a.z-u.z)>0.1 || u.y-a.y<0.1) continue;
      r.set(origin.set(a.x, u.y+2, a.z), down);
      const hits = r.intersectObjects(meshes,false);
      const low = hits.find(h => h.object.material===m.asphalt && Math.abs(h.point.y-a.y)<0.03);
      if (!low) continue;
      const high = hits.find(h => h.object.material===m.asphalt && Math.abs(h.point.y-u.y)<0.03);
      const record = h => ({gap:f(h.point.y-low.point.y), upper:f(pr.s), lower:s, d:f(d), du:f(pr.d),
        part:Object.keys(m).find(k=>m[k]===h.object.material)});
      if (high && pr.d > p.edgeL && pr.d < p.edgeR) {
        row.overlaps++;
        const z = record(high);
        if (!row.surface || z.gap<row.surface.gap) row.surface=z;
        if (off===0 && (!row.center || Math.abs(z.du)<Math.abs(row.center.du))) row.center=z;
      }
      for (const h of hits) {
        if (h.point.y < low.point.y+0.05 || h.point.y > u.y+0.03) continue;
        const z = record(h);
        if (!row.soffit || z.gap < row.soffit.gap) row.soffit=z;
      }
    }
  }
  for (const b of chunks) roads.drop(b);
  result.push(row);
  console.log(id, row.end, row.overlaps, row.center && [row.center.upper,row.center.lower,row.center.gap], row.surface?.gap, row.soffit?.gap, row.soffit?.part);
}
writeFileSync(resolve(dir,'clearance.json'), JSON.stringify(result,null,2));

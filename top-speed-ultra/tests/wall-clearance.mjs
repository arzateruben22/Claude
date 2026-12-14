// node tests/wall-clearance.mjs. The main lane survey checks neighbouring
// paths. Here both the upper wall and the lane beneath it belong to one ramp.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const module = await build({
  stdin: { contents: `
    export { Network, CLEAR } from './src/game/world/Network';
    export { Roads } from './src/game/world/Roads';
    export { mats } from './src/game/road/props';
    export * as T from 'three';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false,
});
const { Network, CLEAR, Roads, mats, T } = await import('data:text/javascript;base64,' +
  Buffer.from(module.outputFiles[0].contents).toString('base64'));
const net = await Network.load();
const m = Object.fromEntries('asphalt pcc shoulder under paint wall jersey cushion'.split(' ')
  .map(k => [k, new T.MeshBasicMaterial()]));
mats.concrete = () => m.under;
const roads = Object.assign(Object.create(Roads.prototype), { net, m, q: {}, group: new T.Group(), signsBy: new Map() });
// Upper and lower stations from control/gfx/completion-2026-12-12/backs/clearance.mjs.
const loops = [
  [86,367,57], [151,274,10], [207,240,1], [221,534,218], [233,298,14],
  [282,235,504], [298,431,70], [558,379,69], [608,279,12], [703,366,1],
  [705,544,240], [751,365,9], [784,382,29], [794,87,407], [801,311,12],
  [860,280,5], [1021,360,137],
];

function triangles(path, s, materials) {
  const out = [];
  for (let k = Math.max(0, Math.floor((s - 30) / 160)); k * 160 <= s + 30 && k * 160 < path.end; k++) {
    const chunk = roads.buildChunk({ path, k });
    chunk.group.position.set(chunk.ox, 0, chunk.oz);
    chunk.group.updateMatrixWorld(true);
    for (const mesh of chunk.group.children) {
      if (!materials.includes(mesh.material)) continue;
      const { index, attributes: { position } } = mesh.geometry;
      const point = i => new T.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      for (let i = 0; i < (index ?? position).count; i += 3) {
        const pts = [point(i), point(i+1), point(i+2)];
        const box = new T.Box3().setFromPoints(pts), centre = box.getCenter(new T.Vector3());
        if (Math.abs(path.project(centre.x, centre.z, s).s - s) <= 30) out.push({ pts, box });
      }
    }
    roads.drop(chunk);
  }
  return out;
}

// Clip the upper triangle against a vertical prism through the lower one.
// A 25 cm ray grid missed the slanted back, only 7 cm across, on ramp 1021.
const area = (a,b,p) => (b.x-a.x)*(p.z-a.z) - (b.z-a.z)*(p.x-a.x);
function clip(poly, a, b, winding) {
  if (!poly.length) return poly;
  const out = [];
  let prev = poly.at(-1), u = area(a,b,prev)*winding;
  for (const v of poly) {
    const w = area(a,b,v)*winding;
    if ((u < 0) !== (w < 0)) out.push(prev.clone().lerp(v, u/(u-w)));
    if (w >= 0) out.push(v);
    prev = v; u = w;
  }
  return out;
}

let count = 0, minimum = Infinity;
for (const [id, upper, lower] of loops) {
  const path = net.paths[id];
  const below = triangles(path, lower, [m.asphalt, m.pcc]);
  const above = triangles(path, upper, [m.asphalt, m.pcc, m.shoulder, m.under, m.wall, m.jersey]);
  let gap = Infinity;
  for (const { pts: [a,b,c], box: l } of below) {
    const A = area(a,b,c);
    if (Math.abs(A) < 1e-8) continue;
    for (const { pts, box: h } of above) {
      if (h.max.x < l.min.x || h.min.x > l.max.x || h.max.z < l.min.z || h.min.z > l.max.z) continue;
      const poly = clip(clip(clip(pts,a,b,A),b,c,A),c,a,A);
      if (!poly.length) continue;
      count++;
      // The gap to the plane of the lower triangle is linear. The minimum
      // is at a clipped vertex, including when the upper face is vertical.
      for (const v of poly) {
        const y = (a.y*area(b,c,v) + b.y*area(c,a,v) + c.y*area(a,b,v))/A;
        gap = Math.min(gap, v.y-y);
      }
    }
  }
  assert(Number.isFinite(gap) && gap >= CLEAR, `ramp ${id} has ${gap} m headroom`);
  minimum = Math.min(minimum, gap);
  if (gap < 4.8 || id === 1021) console.log('Ramp', id, gap.toFixed(4), 'm');
}
console.log('PASS', loops.length, 'loops,', count, 'overlapping triangle pairs, minimum', minimum.toFixed(4), 'm');

// The max-graphics pass 2: what a probe face draws. For each of the scene's top-level children (and the road group's
// own children by name), the triangles and draw calls one whole probe cycle takes with only that child shown, and the
// meshes that are never frustum-culled. Ultra on a phone-sized page at DPR 1 (the counts do not depend on the size).
//   node probe-diag.mjs <game.html> [quality]
import { open, close, start, pose, frames } from '../../freeway-pass4/scripts/lib.mjs';
const [game, quality = 'ultra'] = process.argv.slice(2);
const { page, errors } = await open({ dpr: 1, settings: { quality, style: 'standard', adaptive: false, owner: true, packTest: true }, game });
await start(page, 'rossini-gt');
await pose(page, { label: 'I-405 North', s: 11508, lane: 3, v: 31, cam: 'chase', density: 'moderate', snap: true });
const r = await page.evaluate(() => {
  const g = window.__game, sc = g.scene, out = { parts: [], unculled: [] };
  const cycle = () => { g.probeFlush(); const s = g.probe.stats; return [s.calls.slice(0, 6).reduce((a, b) => a + b, 0), s.tris.slice(0, 6).reduce((a, b) => a + b, 0)]; };
  out.all = cycle();
  const kids = sc.children.filter((c) => c.visible);
  const one = (list, name) => { for (const k of list) { const all = k.parent.children.filter((c) => c.visible); for (const c of all) c.visible = c === k; const [calls, tris] = cycle(); for (const c of all) c.visible = true; if (tris > 2000) out.parts.push([name + (k.name || k.type), calls, tris]); } };
  if (!window.__diagParts) return (() => { out.far = {}; for (const far of [200, 300, 420, 700]) { const a = g.probeArgs(); a.far = far; g.probe.flush(g.renderer, sc, g.car.root.position, g.phys.psi, a); const s = g.probe.stats; out.far[far] = { calls: s.calls.join(' '), tris: s.tris.join(' '), hidden: a.hide.length }; } g.probeFlush(); out.parts = []; return out; })();
  one(kids, '');
  for (const grp of [g.roads.group, g.terrain.group, g.traffic.group]) {
    const others = kids.filter((c) => c !== grp); for (const c of others) c.visible = false;
    const by = {};
    for (const k of grp.children.filter((c) => c.visible)) { const all = grp.children.filter((c) => c.visible); for (const c of all) c.visible = c === k; const [calls, tris] = cycle(); for (const c of all) c.visible = true; const n = (k.name || k.type).replace(/[-_:]?\d[\d.,:-]*/g, '#'); (by[n] ??= [0, 0, 0])[0]++; by[n][1] += calls; by[n][2] += tris; }
    for (const c of others) c.visible = true;
    out.parts.push([`  in ${grp.name || 'group'}:`, JSON.stringify(by)]);
  }
  sc.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isLine) && !o.frustumCulled) { const gm = o.geometry, n = (gm.index ? gm.index.count : gm.attributes.position?.count ?? 0) / 3 * (o.isInstancedMesh ? o.count : 1); if (n > 500) out.unculled.push([o.name || o.type, o.parent?.name || '', Math.round(n)]); } });
  // the cycle by how far the world is drawn, without the traffic
  out.far = {};
  for (const far of [120, 200, 300, 420, 700]) {
    const a = g.probeArgs(); a.far = far; 
    g.probe.flush(g.renderer, sc, g.car.root.position, g.phys.psi, a);
    const s = g.probe.stats; out.far[far] = { calls: s.calls.join(' '), tris: s.tris.join(' ') };
    const others = kids.filter((c) => c !== g.terrain.group); for (const c of others) c.visible = false;
    g.probe.flush(g.renderer, sc, g.car.root.position, g.phys.psi, a);
    for (const c of others) c.visible = true;
    out.far[far].terrain = g.probe.stats.tris.slice(0, 6).reduce((x, y) => x + y, 0);
  }
  g.probeFlush();
  return out;
});
console.log(JSON.stringify(r.all), JSON.stringify(r.parts)); console.log(JSON.stringify(r.far, null, 1));
if (errors.length) console.log('PAGE ERRORS', errors.slice(0, 3));
await close();

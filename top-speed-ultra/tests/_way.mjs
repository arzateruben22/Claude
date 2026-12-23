// scratch: the body's cut at the doorway (CPU): time, triangles, vertices added
import M from './_door-geom.mjs'; const T = M.THREE;
for (const car of ['rossini-gt', 'rossini-scarlatta', 'oc-hyper', 'rossini-corsa', 'rossini-brio', 'vela-e']) {
  const k = new M.Kit(), g = new T.Group(), mats = new Proxy({}, { get: () => new T.MeshBasicMaterial() });
  M.bodyFor(car).buildBody(k, { q: 'low', glass: true, mirrors: false }); k.build(mats, g);
  const b = g.children.map((m) => [m.name, m.geometry.index?.count, m.geometry.attributes.position.count]);
  const t0 = performance.now(); const d = M.buildCarDoor(car, 'butterfly', mats, 'phone', null, g); const ms = performance.now() - t0;
  const cut = g.children.map((m, i) => m.geometry.userData.doorway ? `${m.name} tris ${b[i][1] / 3}->${m.geometry.userData.doorway.open.count / 3} verts ${b[i][2]}->${m.geometry.attributes.position.count}` : '').filter(Boolean);
  d.set(1); const n = g.children.filter((m) => m.geometry.userData.doorway && m.geometry.index === m.geometry.userData.doorway.open).length; d.set(0);
  console.log(car, ms.toFixed(1) + ' ms', cut.join('; '), 'open', n, 'back', g.children.every((m, i) => (m.geometry.index?.count) === b[i][1]));
}

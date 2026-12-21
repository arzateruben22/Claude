// In Retro, paint, glass-backed opaque windows, vinyl, cloth and ceiling
// differ only in PBR properties that the toon shader doesn't read. Keep their
// baked vertex lighting and draw them together. Lamps share a second material.
// Every part is already in world-local coordinates. The original geometries
// stay on a ray-only layer for taps, and for HD/Ultra's materials and shadows.
import * as THREE from 'three';

export const ROOM_TAPS = 30;

export function batchRetroRoom(world: THREE.Group) {
  const meshes = world.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh);
  const solid = batch(meshes.filter(m => /^(wall-|cut-|bar-vinyl$|unit-ceiling$|host-windows$|pool-[12]-table$)/.test(m.name)), 'retro-room');
  const bulbs = batch(meshes.filter(m => /^(venue-lamps|pool-[12]-light)$/.test(m.name)), 'retro-lamps');
  return { update: solid.update, dispose() { solid.dispose(); bulbs.dispose(); } };
}

function batch(sources: THREE.Mesh[], name: string) {
  const g = new THREE.BufferGeometry();
  const vertices = sources.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
  // Packed kit colours and light are half floats. Read via the accessors so
  // both they and the pool tables' full precision values survive unchanged.
  for (const key of ['position', 'normal', 'color', 'glow']) {
    const attr = new THREE.BufferAttribute(new Float32Array(3 * vertices), 3);
    let next = 0;
    for (const m of sources) {
      const a = m.geometry.attributes[key];
      for (let i = 0; i < a.count; i++) attr.setXYZ(next++, a.getX(i), a.getY(i), a.getZ(i));
    }
    g.setAttribute(key, attr);
  }
  const Index = vertices < 65536 ? Uint16Array : Uint32Array;
  let base = 0, total = 0;
  const parts = sources.map(mesh => {
    const { attributes, drawRange, index } = mesh.geometry;
    const n = Math.min(drawRange.count, (index?.count ?? attributes.position.count) - drawRange.start);
    const ids = new Index(n);
    for (let i = 0; i < n; i++) ids[i] = base + (index ? index.getX(drawRange.start + i) : drawRange.start + i);
    base += attributes.position.count;
    total += n;
    const mask = mesh.layers.mask;
    mesh.layers.set(ROOM_TAPS);
    return { mesh, mask, ids, visible: false };
  });
  const index = new THREE.BufferAttribute(new Index(total), 1).setUsage(THREE.DynamicDrawUsage);
  g.setIndex(index);
  const joined = new THREE.Mesh(g, sources[0].material);
  joined.name = name;
  sources[0].parent!.add(joined);
  // Cutaway changes only the submitted triangles. No allocation, mesh rebuild
  // or index upload as the overhead camera moves within the same quadrant.
  function update() {
    let dirty = false;
    for (const p of parts) if (p.visible !== p.mesh.visible) dirty = true;
    if (!dirty) return;
    let count = 0;
    for (const p of parts) {
      p.visible = p.mesh.visible;
      if (p.visible) { index.array.set(p.ids, count); count += p.ids.length; }
    }
    g.setDrawRange(0, count);
    index.needsUpdate = true;
  }
  update();
  return { update, dispose() {
    for (const p of parts) p.mesh.layers.mask = p.mask;
    joined.removeFromParent();
    g.dispose();
  } };
}

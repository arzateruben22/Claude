// Low and HD submit the whole district as one opaque mesh. Keep its single
// draw but group the indices into cells. The cell bounds include every corner,
// so even a long bridge crossing the view is retained. The complete set stays
// in the index buffer for the shadow map and reflection cameras.
import * as THREE from 'three';
import { packVenueBatch } from '../../engine/venue-batches';

export function cullFarStreets(group: THREE.Group, eye: THREE.Camera) {
  const mesh = group.getObjectByName('far-simple') as THREE.Mesh | undefined;
  if (!mesh) {
    // (2026-12-28, memory) Ultra's full set too shares its corners, as Low's and HD's one mesh and the venue's own batches do: some 5 MB less
    for (const o of group.children) { const m = o as THREE.Mesh; if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !m.geometry.index) packVenueBatch(m.geometry, false); }
    return;
  }
  const g = mesh.geometry;
  packVenueBatch(g, false);
  const index = g.index;
  if (!index) return;
  const cells = new Map<number, { box: THREE.Box3; corners: number[]; visible: boolean }>();
  const pos = g.attributes.position;
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone();
  for (let i = 0; i < index.count; i += 3) {
    const ia = index.getX(i), ib = index.getX(i + 1), ic = index.getX(i + 2);
    a.fromBufferAttribute(pos, ia); b.fromBufferAttribute(pos, ib); c.fromBufferAttribute(pos, ic);
    const key = Math.floor((a.x + b.x + c.x) / (3 * 64)) * 4096 + Math.floor((a.z + b.z + c.z) / (3 * 64));
    let cell = cells.get(key);
    if (!cell) { cell = { box: new THREE.Box3(), corners: [], visible: true }; cells.set(key, cell); }
    cell.corners.push(ia, ib, ic);
    cell.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
  }
  const blocks = [...cells.values()].map(({ box, corners, visible }) => ({
    box: box.expandByScalar(0.05), corners: new Uint32Array(corners), visible,
  }));
  const view = new THREE.Frustum(), projection = new THREE.Matrix4();
  index.setUsage(THREE.DynamicDrawUsage);
  let count = index.count;
  mesh.onBeforeRender = (_r, _s, camera) => {
    if (camera !== eye) return;
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld));
    let changed = false;
    for (const block of blocks) {
      const visible = view.intersectsBox(block.box);
      if (visible !== block.visible) { block.visible = visible; changed = true; }
    }
    if (changed) {
      let start = 0, end = index.count;
      for (const block of blocks) {
        if (block.visible) { index.array.set(block.corners, start); start += block.corners.length; }
        else { end -= block.corners.length; index.array.set(block.corners, end); }
      }
      index.needsUpdate = true;
      count = start;
    }
    mesh.userData.eyeCorners = count;
    g.setDrawRange(0, count);
  };
  mesh.onAfterRender = (_r, _s, camera) => { if (camera === eye) g.setDrawRange(0, Infinity); };
}

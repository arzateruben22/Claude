// A venue Kit emits separate vertices per triangle, including six for each tabletop
// quad. Share exact matches after the light bake. Keep every triangle in its original
// place in the index so Low detail ranges, shadow ranges and ray hits still agree.
import * as THREE from 'three';
import { finish, type Steps } from './slices';

export const packVenueBatch = (g: THREE.BufferGeometry, halfNormals: boolean) => finish(packVenueSteps(g, halfNormals));
export function* packVenueSteps(g: THREE.BufferGeometry, halfNormals: boolean): Steps {
  const attrs = Object.entries(g.attributes);
  const n = g.attributes.position.count;
  const half = (key: string) => key === 'glow' || key === 'color' || (halfNormals && key === 'normal');
  const stride = attrs.reduce((b, [key, a]) => b + a.itemSize * (half(key) ? 2 : 4), 0);
  const index = n < 65536 ? new Uint16Array(n) : new Uint32Array(n);
  // The temporary table maps a position to the latest matching corner. A
  // collision costs a missed reuse, never a changed colour, normal, UV or light.
  const pos = g.attributes.position.array;
  const bits = new Uint32Array(pos.buffer, pos.byteOffset, pos.length);
  const table = new Uint32Array(1 << Math.min(16, Math.ceil(Math.log2(n))));
  const mask = table.length - 1;
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (i % 8192 === 8191) yield;
    const p = i * 3;
    const h = Math.imul(bits[p], 73856093) ^ Math.imul(bits[p + 1], 19349663) ^ Math.imul(bits[p + 2], 83492791);
    const bucket = (h ^ (h >>> 16)) & mask;
    const j = table[bucket] - 1;
    table[bucket] = i + 1;
    let same = j >= 0;
    for (let k = 0; same && k < attrs.length; k++) {
      const { array, itemSize } = attrs[k][1];
      for (let c = 0; c < itemSize; c++) {
        if (!Object.is(array[itemSize * i + c], array[itemSize * j + c])) { same = false; break; }
      }
    }
    index[i] = same ? index[j] : count++;
  }

  yield;
  const share = (n - count) * stride > index.byteLength;
  if (share) g.setIndex(new THREE.BufferAttribute(index, 1));
  for (const [key, { array, itemSize }] of attrs) {
    const packed = half(key);
    if (!packed && !share) continue;
    const length = (share ? count : n) * itemSize;
    const attr = packed ? new THREE.Float16BufferAttribute(length, itemSize) : new THREE.Float32BufferAttribute(length, itemSize);
    let out = 0, next = 0;
    for (let i = 0; i < n; i++) {
      if (i % 16384 === 16383) yield;
      if (share && index[i] !== next) continue;
      next++;
      for (let c = 0; c < itemSize; c++) {
        const x = array[i * itemSize + c];
        attr.array[out++] = packed ? THREE.DataUtils.toHalfFloat(x) : x;
      }
    }
    g.setAttribute(key, attr);
  }
}

// A car batch spans the whole lot. Three culls the batch as a single sphere,
// sending every car, including every wheel, through the vertex shader even
// when just one car is in view. Partition the existing buffers in place BEFORE
// WebGLObjects uploads them. Only the main camera draws the visible prefix.
// Mirrors, reflection probes, shadow passes and collision queries keep the
// complete set. No extra GPU buffers, separate draw calls or per-frame arrays.
export function venueInstances(scene: THREE.Scene, eye: THREE.Camera, visit: (group: (g: THREE.Object3D) => void) => void) {
  const view = new THREE.Frustum(), projection = new THREE.Matrix4();
  const matrix = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const swap = (attribute: THREE.InstancedBufferAttribute, a: number, b: number) => {
    const { array, itemSize: size } = attribute;
    for (let j = 0; j < size; j++) {
      const temp = array[size * a + j];
      array[size * a + j] = array[size * b + j];
      array[size * b + j] = temp;
    }
  };
  const ranges = new WeakMap<THREE.InstancedMesh, { all: number; visible: number }>();
  const pack = (group: THREE.Object3D) => {
    for (const child of group.children) {
      const m = child as THREE.InstancedMesh;
      if (!m.isInstancedMesh || !m.visible || Array.isArray(m.material) || m.material.transparent) continue;
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      let r = ranges.get(m);
      if (!r) {
        const range = { all: m.count, visible: 0 };
        ranges.set(m, range); r = range;
        m.onBeforeRender = (_renderer, _scene, cam) => { if (cam === eye) m.count = range.visible; };
        m.onAfterRender = (_renderer, _scene, cam) => { if (cam === eye) m.count = range.all; };
      }
      r.all = m.count;
      let visible = 0, changed = false;
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, matrix);
        sphere.copy(m.geometry.boundingSphere!).applyMatrix4(matrix).applyMatrix4(m.matrixWorld);
        if (!view.intersectsSphere(sphere)) continue;
        if (visible !== i) {
          swap(m.instanceMatrix, i, visible);
          if (m.instanceColor) swap(m.instanceColor, i, visible);
          changed = true;
        }
        visible++;
      }
      if (changed) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
      r.visible = visible;
    }
  };
  scene.onBeforeRender = (_renderer, _scene, cam) => {
    if (cam !== eye) return;
    view.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    visit(pack);
  };
  // The bar's independent pass breakdown needs the main pass count. The list
  // of parked colours, physics and clock checks still see all occupied stalls.
  return (m: THREE.InstancedMesh) => ranges.get(m)?.visible ?? m.count;
}

// Each large taproom batch spans many pieces of furniture or foliage. Bound
// runs of 32 triangles at build time. Trim only whole runs outside the view at
// either end of a draw, preserving one call, winding, lighting and draw order.
// Shadow cameras (especially the yard's small spot cones) use their OWN view.
export function trimVenueBatch(m: THREE.Mesh, shadowEnd?: () => number) {
  const g = m.geometry, pos = g.attributes.position, idx = g.index;
  const count = idx?.count ?? pos.count, step = 32 * 3;
  if (!shadowEnd && count < 4 * step) return;
  const boxes: THREE.Box3[] = [], v = new THREE.Vector3();
  for (let i = 0; i < count; i += step) {
    const box = new THREE.Box3();
    for (let j = i; j < Math.min(i + step, count); j++) box.expandByPoint(v.fromBufferAttribute(pos, idx ? idx.getX(j) : j));
    boxes.push(box.expandByScalar(0.01));
  }
  const projection = new THREE.Matrix4(), view = new THREE.Frustum();
  let start = 0, length = 0;
  function clip(camera: THREE.Camera, end = count) {
    start = g.drawRange.start; length = g.drawRange.count;
    const stop = Math.min(start + length, count, end);
    view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(m.matrixWorld));
    let a = Math.floor(start / step), b = Math.ceil(stop / step);
    while (a < b && !view.intersectsBox(boxes[a])) a++;
    while (b > a && !view.intersectsBox(boxes[b - 1])) b--;
    const first = Math.max(start, a * step);
    g.setDrawRange(first, Math.max(0, Math.min(stop, b * step) - first));
  }
  const restore = () => g.setDrawRange(start, length);
  m.onBeforeRender = (_r, _s, camera) => clip(camera);
  // WebGLShadowMap in r160 passes the object before the two cameras.
  m.onBeforeShadow = ((_r: unknown, _o: unknown, _c: unknown, shadowCamera: THREE.Camera) => clip(shadowCamera, shadowEnd?.())) as unknown as THREE.Mesh['onBeforeShadow'];
  m.onAfterRender = m.onAfterShadow = restore;
}

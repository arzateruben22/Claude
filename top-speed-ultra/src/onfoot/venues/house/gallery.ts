import * as THREE from 'three';
import { HouseBook, type Layout, type RoomId } from '../../../game/house';
import { ART, svgUrl } from '../../../ui/house/art';
import { U, V, L } from './def';
import { loc, whereIs } from './build';
import type { Kit } from '../../lot57/geom';
import type { Mats } from '../../lot57/mats';

// Visitors can follow the same targets by tapping a world point or the contextual Studio action.
export const DEST = {
  studio: loc(13.8, 1.95), garage: loc(1.2, 4.55), terrace: loc(16, 8), crossing: [75, -8] as [number, number],
};
export function roomAt(x: number, z: number): RoomId | null {
  const r = whereIs(x, z);
  return r === 'forecourt' || r === 'stair' ? null : r;
}

// Sightlines from the sofa, the service counter and the open balcony door respectively.
// Facing the player, a print is inset in a brass-edged, dark timber frame.
const frames: {room:RoomId; a:number; b:number; y:number; size:number; normal:number}[] = [
  { room: 'studio', a: 19.89, b: 2.3, y: L.floorY + 1.61, size: 1.35, normal: Math.atan2(-U[0], -U[1]) },
  { room: 'garage', a: -5.95, b: 2.52, y: 2.28, size: 1.72, normal: Math.atan2(U[0], U[1]) },
  { room: 'terrace', a: 16, b: 11.77, y: L.floorY + 1.39, size: 1.6, normal: Math.atan2(-V[0], -V[1]) },
];
export function buildFrames(kit: Kit, mats: Mats) {
  const b = kit.get('house-wood', mats.wood, { uv: 2, cast: true });
  for (const f of frames) {
    const [x, z] = loc(f.a, f.b);
    for (const [offset, width, c] of [[0, 0.21, 0x5a331d], [0.03, 0.16, 0xe8bd6f], [0.05, 0.126, 0x182633]]) {
      b.box(x + offset * Math.sin(f.normal), f.y, z + offset * Math.cos(f.normal), f.size + width, f.size + width, 0.04, c, f.normal);
    }
  }
}

// A display copy reuses the player's body, paint, glass and wheel buffers. No second
// car build or JSON clone of the driving model's materials. The real car never moves.
function showroom(source: THREE.Group) {
  const display = new THREE.Group();
  display.name = 'studio-display';
  source.updateWorldMatrix(true, true);
  const inverse = source.matrixWorld.clone().invert();
  source.traverseVisible(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = new THREE.Mesh(o.geometry, o.material);
    m.matrix.multiplyMatrices(inverse, o.matrixWorld);
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    display.add(m);
  });
  const [x, z] = loc(-3, 4.5);
  display.position.set(x, 0.22, z);
  display.rotation.y = Math.atan2(V[0], V[1]);
  return display;
}

export function installGallery(world: THREE.Group, source: THREE.Group, activeMiles = 0) {
  const book = new HouseBook(activeMiles);
  const display = showroom(source);
  world.add(display);
  const art: Layout = {};
  let desired: Layout = {};
  const surfaces = frames.map(f => {
    const [x,z] = loc(f.a, f.b);
    const mat = new THREE.MeshBasicMaterial({toneMapped:false});
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(f.size, f.size), mat);
    picture.name = 'studio-print-' + f.room;
    picture.position.set(x + 0.076 * Math.sin(f.normal), f.y, z + 0.076 * Math.cos(f.normal));
    picture.rotation.y = f.normal;
    picture.visible = false;
    world.add(picture);
    return { room: f.room, picture };
  });
  const refresh = () => {
    const next = book.view().placed;
    const pending: Promise<void>[] = [];
    for (const {room, picture} of surfaces) {
      const id = next[room];
      if (id === desired[room]) continue;
      delete art[room];
      const m = picture.material;
      picture.visible = false;
      m.map?.dispose();
      m.map = null;
      if (!id || !ART[id]) continue;
      pending.push(new Promise<void>(resolve => {
        const image = new Image();
        image.onerror = () => resolve();
        image.onload = () => {
          try {
            if (desired[room] !== id || m.map) return;
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 240;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.drawImage(image, 0, 0, 240, 240);
            m.map = new THREE.CanvasTexture(canvas);
            m.map.colorSpace = THREE.SRGBColorSpace;
            m.needsUpdate = true;
            picture.visible = true;
            art[room] = id;
          } finally { resolve(); }
        };
        image.src = svgUrl(ART[id]);
      }));
    }
    desired = next;
    return Promise.all(pending);
  };
  // Finish painting the saved prints before compiling the loaded room.
  // Otherwise Three links the untextured variant and stalls on the first view.
  const ready = refresh();
  const maps = () => surfaces.map(({ picture }) => picture.material.map);
  const off = book.subscribe(refresh);
  return { book, display, art, ready, maps, dispose() { off(); desired = {}; } };
}

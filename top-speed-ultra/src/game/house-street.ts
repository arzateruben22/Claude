// The paused street exterior adapted to the shared studio and shop. Use
// the city's existing material, clipping, tile culling and disposal path.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { District } from './anaheim/District';
import { Batch } from './anaheim/StreetMesh';
import { key, TILE } from './anaheim/StreetGraph';
import { ANGLE, DEPTH, HALF_W, HOUSE_BLD, HOUSE_DEF, L, SHOP_SIGN, V, FORECOURT, toGame, DUPONT_X } from '../onfoot/venues/house/def';
import { LANE_W } from './world/Path';

/** the street tile the house is drawn with (StreetMesh's tile key of the footprint's centre) */
const HOUSE_TILE = key(HOUSE_DEF.anchor[0], HOUSE_DEF.anchor[1]);

const stucco = 0xd8c6a2, base = 0x8c7c62, trim = 0x2e4a3c, coping = 0xf0e6cc, shutter = 0x8c9298, slat = 0x6e747a;
const steel = 0x3b4045, siding = 0xe9dfc9, roof = 0x4a4440, door = 0x3a5a76, glass = 0x34474f, warm = -0xffd39a;
const concrete = 0xa39d92, apron = 0x8f8a80, joint = 0x7c776e, paint = 0xe8e4d8, rubber = 0x1e1e20, rubber2 = 0x2a2a2d;

/** a point of the frame at height y */
const at = (a: number, b: number, y: number): [number, number, number] => { const [x, z] = toGame(a, b); return [x, y, z]; };

function kit(b: Batch) {
  /** a box: u from a0 to a1, v from b0 to b1, y from y0 to y1 */
  const box = (a0: number, a1: number, b0: number, b1: number, y0: number, y1: number, c: number) => {
    const [x, z] = toGame((a0 + a1) / 2, (b0 + b1) / 2);
    b.box(x, (y0 + y1) / 2, z, a1 - a0, y1 - y0, b1 - b0, ANGLE, c);
  };
  /** a wall face in the plane v = bb, facing the forecourt */
  const face = (a0: number, a1: number, bb: number, y0: number, y1: number, c: number) =>
    b.quad(c, ...at(a0, bb, y0), ...at(a1, bb, y0), ...at(a1, bb, y1), ...at(a0, bb, y1));
  /** flat ground */
  const flat = (a0: number, a1: number, b0: number, b1: number, y: number, c: number) =>
    b.quad(c, ...at(a0, b0, y), ...at(a1, b0, y), ...at(a1, b1, y), ...at(a0, b1, y));
  /** a tyre lying flat: an octagon from two turned boxes, the tread band darker */
  const tyre = (a: number, bb: number, y: number, k: number) => {
    const [x, z] = toGame(a, bb);
    b.box(x, y + 0.11, z, 0.62, 0.22, 0.62, ANGLE + k, k % 2 ? rubber : rubber2);
    b.box(x, y + 0.11, z, 0.62, 0.22, 0.62, ANGLE + k + Math.PI / 4, rubber);
  };
  return { box, face, flat, tyre };
}

/** the kerb of South Dupont Drive's east leg, as the frame's v at a given u */
const kerbV = (a: number) => { const kerbX = DUPONT_X + LANE_W + 0.6; const [x0] = toGame(a, 0); return (kerbX - x0) / V[0]; };

// Little enamel signs. Stroke runs are quads in the one street batch,
// so there is no atlas allocation or texture upload at the doorstep.
const lettering: Record<string, string> = {
  O:'75557', C:'74447', T:'72222', Y:'55222', R:'65755',
  E:'74747', S:'74717', U:'55557', D:'65556', I:'72227', P:'75744',
};
function letters(text: string, scale: number, draw: (l:number,r:number,lo:number,hi:number)=>void) {
  const origin=(text.length*4-1)/2;
  for (let i=0;i<text.length;i++) {
    const glyph=lettering[text[i]];
    if (!glyph) continue;
    for (let y=0;y<5;y++) {
      const mask=Number(glyph[y]);
      for (let j=0;j<3;) {
        if (!(mask & (4>>j))) { j++; continue; }
        const left=j++;
        while (j<3 && (mask & (4>>j))) j++;
        draw((4*i+left-origin)*scale,(4*i+j-origin)*scale,(1.5-y)*scale,(2.5-y)*scale);
      }
    }
  }
}

function house(b: Batch) {
  const { box, face, flat, tyre } = kit(b);
  const H = L.floorY, front = 5.2, bayTop = L.bay.h;
  // ---------------------------------------------------------------- the forecourt
  const { a0: fa0, a1: fa1 } = L.forecourt;
  b.quad(concrete, ...at(fa0, kerbV(fa0), 0.004), ...at(fa1, kerbV(fa1), 0.004), ...at(fa1, 0, 0.004), ...at(fa0, 0, 0.004));
  // The same paved apron and display stall seen on foot. Drivers park at
  // the curb. There are no synthetic links or automatic pull-ins here.
  const startV = kerbV(L.car.a);
  const ha = L.apron.half, ca = L.car.a;
  flat(ca - ha, ca + ha, startV, L.apron.end + 3, 0.012, apron);
  for (let v = startV + 6; v < L.apron.end; v += 6) flat(ca - ha, ca + ha, v - 0.04, v + 0.04, 0.016, joint);
  for (const s of [-1.35, 1.35]) flat(ca + s - 0.06, ca + s + 0.06, L.car.b - 2.9, L.car.b + 2.7, 0.018, paint);
  flat(ca - 1.41, ca + 1.41, L.car.b + 2.64, L.car.b + 2.76, 0.018, paint);
  // Bollards by the shop.
  for (const s of [-ha + 0.3, ha - 0.3]) for (const v of [-11, -7, -3.4]) box(ca + s - 0.09, ca + s + 0.09, v - 0.09, v + 0.09, 0, 0.95, 0xd9b43a);
  // ---------------------------------------------------------------- the shop: the whole footprint, one storey
  box(-HALF_W, HALF_W, 0, DEPTH, 0, H, stucco);
  face(-HALF_W, HALF_W, -0.02, 0, 0.6, base);
  // the parapet round the roof and its coping, the raised false front over the bays
  for (const [a0, a1, b0, b1] of [[-HALF_W, HALF_W, DEPTH - 0.25, DEPTH], [-HALF_W, -HALF_W + 0.25, 0, DEPTH], [HALF_W - 0.25, HALF_W, 0, DEPTH],
    [-HALF_W, L.studio.a0, 0, 0.25], [L.studio.a1, HALF_W, 0, 0.25]] as const) box(a0, a1, b0, b1, H, H + 0.5, stucco);
  box(-HALF_W - 0.05, HALF_W + 0.05, -0.08, 0.05, H + 0.45, H + 0.6, coping);
  box(-15.5, 0.5, -0.1, 0.3, H, front, stucco);
  box(-15.6, 0.6, -0.16, 0.36, front, front + 0.16, coping);
  // The shop board on its dark green frame.
  box(L.sign.a - L.sign.w / 2 - 0.12, L.sign.a + L.sign.w / 2 + 0.12, -0.2, -0.1, L.sign.y - L.sign.h / 2 - 0.1, L.sign.y + L.sign.h / 2 + 0.1, trim);
  const sign=L.sign;
  face(sign.a-sign.w/2,sign.a+sign.w/2,-0.22,sign.y-sign.h/2,sign.y+sign.h/2,0xf1e6cc);
  letters(SHOP_SIGN,0.18,(l,r,lo,hi)=>face(sign.a-r,sign.a-l,-0.24,sign.y+lo,sign.y+hi,0xa8352a));
  // A two-sided roadside marker faces the two approaches to the crossing.
  const x=DUPONT_X+7.2,z=FORECOURT.z-4.8;
  b.box(x,1.38,z,0.12,2.76,0.12,0,steel);
  b.box(x,2.93,z,3.64,0.98,0.12,0,trim);
  b.box(x,3.47,z,3.66,0.08,0.16,0,-0x93e0d5);
  for (const k of [-1,1]) {
    const a=z+k*0.08;
    letters('P STUDIO',0.1,(l,r,lo,hi)=>b.quad(-0xf7ebbc,
      x+k*l,2.92+lo,a, x+k*r,2.92+lo,a, x+k*r,2.92+hi,a, x+k*l,2.92+hi,a));
  }
  // The walker's crosswalk on Dupont. Keep these bars just above the lane stripes.
  for (let i=-5;i<=5;i++) {
    const cx=DUPONT_X+i, cz=FORECOURT.z;
    b.quad(0xe4ddc9,cx-0.25,0.021,cz-1.75,cx-0.25,0.021,cz+1.75,cx+0.25,0.021,cz+1.75,cx+0.25,0.021,cz-1.75);
  }
  // a rooftop condenser and a vent stack, so the roofline isn't bare from the freeway
  box(-12, -9.6, 18, 20, H, H + 1.2, 0x9aa1a3); box(4, 4.6, 26, 26.6, H, H + 1.6, steel);
  // Both roll-up housings. The service bay stays open day and night.
  for (const bay of [L.bay, L.bay2]) {
    if (bay === L.bay2) {
      face(bay.a0, bay.a1, -0.04, 0, bayTop, shutter);
      for (let y = 0.3; y < bayTop; y += 0.38) face(bay.a0, bay.a1, -0.05, y, y + 0.05, slat);
    }
    box(bay.a0 - 0.2, bay.a1 + 0.2, -0.45, 0, bayTop, bayTop + 0.4, trim);
    for (const a of [bay.a0 - 0.12, bay.a1 + 0.12]) box(a - 0.06, a + 0.06, -0.12, 0, 0, bayTop, trim);
  }
  // the shop window and the side door, its lamp (lit after dark: a pool on the forecourt) and the dark neon spot
  face(0.2, 3.8, -0.04, 0.9, 2.6, glass); box(0.1, 3.9, -0.2, 0, 0.8, 0.9, trim);
  face(L.door.a0, L.door.a1, -0.04, 0, L.door.h, door);
  face(L.door.a0 + 0.25, L.door.a1 - 0.25, -0.05, 1.35, 1.95, warm);
  box(L.door.a0 - 0.08, L.door.a1 + 0.08, -0.1, 0, L.door.h, L.door.h + 0.1, trim);
  { const [x, z] = toGame((L.door.a0 + L.door.a1) / 2, -0.25); b.box(x, 2.55, z, 0.3, 0.14, 0.24, ANGLE, -0xfff0d0); b.lamps.push({ x, z }); }
  box(L.neon.a0, L.neon.a1, -0.14, -0.04, L.neon.y - 0.25, L.neon.y + 0.25, 0x2b2826);
  for (let i = 0; i < 5; i++) box(L.neon.a0 + 0.25 + i * 0.47, L.neon.a0 + 0.55 + i * 0.47, -0.17, -0.13, L.neon.y - 0.16, L.neon.y + 0.16, 0x5b3030);
  // tyre stacks, the air pump, the mailbox at the stair's foot
  for (const o of HOUSE_DEF.objects) {
    const [a, v] = o.at;
    if (o.type === 'tyres') for (let k = 0; k < Number(o.opts?.n ?? 4); k++) tyre(a, v, k * 0.22, k);
    else if (o.type === 'air') { box(a - 0.2, a + 0.2, v - 0.15, v + 0.15, 0, 1.3, 0xa8352a); box(a - 0.14, a + 0.14, v - 0.18, v - 0.14, 0.85, 1.15, 0xf0e6cc); }
    else if (o.type === 'mailbox') { box(a - 0.04, a + 0.04, v - 0.04, v + 0.04, 0, 1.0, steel); box(a - 0.24, a + 0.24, v - 0.16, v + 0.16, 1.0, 1.32, trim); }
  }
  // ---------------------------------------------------------------- the stair, the landing, the studio
  const st = L.stair, ld = L.landing, n = 21, run = (st.a1 - st.a0) / n, rise = H / n;
  for (let i = 0; i < n; i++) box(st.a0 + i * run, st.a0 + (i + 1) * run + 0.02, st.b0, st.b1, (i + 1) * rise - 0.05, (i + 1) * rise, steel);
  for (const v of [st.b0, st.b1 - 0.06]) b.quad(steel, ...at(st.a0, v, 0), ...at(st.a1, v, H - 0.3), ...at(st.a1, v, H), ...at(st.a0, v, 0.3));
  b.quad(steel, ...at(st.a0, st.b0 - 0.02, 0.95), ...at(st.a1, st.b0 - 0.02, H + 0.95), ...at(st.a1, st.b0 - 0.02, H + 1.0), ...at(st.a0, st.b0 - 0.02, 1.0));
  box(ld.a0, ld.a1, ld.b0, ld.b1, H - 0.15, H, steel);
  for (const [a, v] of [[ld.a0, ld.b0], [ld.a1, ld.b0], [st.a0 + 0.05, st.b0]] as const) box(a - 0.05, a + 0.05, v - 0.05, v + 0.05, 0, H, steel);
  box(ld.a0, ld.a1, ld.b0 - 0.03, ld.b0 + 0.03, H + 0.95, H + 1.0, steel);
  box(ld.a1 - 0.03, ld.a1 + 0.03, ld.b0, 0.4, H + 0.95, H + 1.0, steel);
  for (let a = ld.a0 + 0.5; a < ld.a1; a += 0.5) box(a - 0.015, a + 0.015, ld.b0 - 0.015, ld.b0 + 0.015, H, H + 0.97, steel);
  const sd = L.studio, top = L.top - 0.3;
  box(sd.a0, sd.a1, sd.b0, sd.b1, H, top, siding);
  box(sd.a0 - 0.3, sd.a1 + 0.3, sd.b0 - 0.35, sd.b1 + 0.3, top, L.top, roof);
  for (let a = sd.a0 + 0.5; a < sd.a1; a += 0.5) face(a - 0.02, a + 0.02, sd.b0 - 0.01, H, top, 0xd2c6ae);
  face(L.studioDoor.a0, L.studioDoor.a1, sd.b0 - 0.03, H, H + 2.1, door);
  face(L.westWindow.a0, L.westWindow.a1, sd.b0 - 0.03, H + L.westWindow.y0, H + L.westWindow.y1, warm);
  for (const w of [L.westWindow]) face(w.a0 - 0.08, w.a1 + 0.08, sd.b0 - 0.02, H + w.y0 - 0.1, H + w.y0, trim);
  b.quad(warm, ...at(L.eastWindow.a0, sd.b1 + 0.03, H + L.eastWindow.y0), ...at(L.eastWindow.a1, sd.b1 + 0.03, H + L.eastWindow.y0),
    ...at(L.eastWindow.a1, sd.b1 + 0.03, H + L.eastWindow.y1), ...at(L.eastWindow.a0, sd.b1 + 0.03, H + L.eastWindow.y1));
  { const [x, z] = toGame(16.2, -0.4); b.box(x, H + 2.3, z, 0.22, 0.12, 0.2, ANGLE, -0xfff0d0); }
  // the forecourt's one lamp pole, by the second bay
  { const [x, z] = toGame(-11, -14); b.box(x, 3.1, z, 0.16, 6.2, 0.16, ANGLE, 0x777e80); b.box(x, 6.2, z, 0.5, 0.12, 0.3, ANGLE, -0xffe4b0); b.lamps.push({ x, z }); }
}

function openBay(b: Batch) {
  const { box, face } = kit(b), bay = L.bay;
  face(bay.a0, bay.a1, -0.08, 0, bay.h, 0x3b352e);
  face(bay.a0, bay.a1, -0.09, 2.9, bay.h, 0x6a645a);
  face(bay.a0, bay.a1, -0.09, 0, 0.12, 0x56514a);
  for (const a of [bay.a0 + 0.9, bay.a1 - 0.9]) face(a - 0.12, a + 0.12, -0.1, 0, 2.2, 0xc9a227);
  face(bay.a0 + 0.6, bay.a1 - 0.6, -0.1, 1.05, 1.25, 0x8a7a40);
  box(bay.a0 - 0.1, bay.a1 + 0.1, -0.5, -0.1, bay.h - 0.2, bay.h + 0.05, 0x707880);
  face(bay.a0+0.4,bay.a1-0.4,-0.12,2.69,2.82,-0xe2eaff);
  const t = L.terrace;
  for (const a of [t.a0,t.a1]) box(a-0.04,a+0.04,t.b0,t.b1,L.floorY+0.94,L.floorY+1,trim);
  box(t.a0,t.a1,t.b1-0.04,t.b1+0.04,L.floorY+0.94,L.floorY+1,trim);
  for (const a of [t.a0,t.a1]) box(a-0.06,a+0.06,t.b1-0.06,t.b1+0.06,L.floorY,L.floorY+1,trim);
}

// Verge planting predates the crossing. Keep the surface and kerb, clear
// only the raised hedge and palm in the shop's 18 m approach. Compact the
// three existing index ranges in order so dropping fine trim still works.
function clearCrossing(g: THREE.BufferGeometry) {
  const p=g.getAttribute('position'), index=g.index!;
  const beyond=(v:number)=>Math.abs(p.getZ(v)-FORECOURT.z)>9;
  const trimStart=index.count-g.userData.trimCount;
  let next=0, far=0, trim=0;
  for(let i=0;i<index.count;i+=3) {
    const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
    if(!beyond(a) && !beyond(b) && !beyond(c)) {
      const east=(p.getX(a)+p.getX(b)+p.getX(c))/3-DUPONT_X;
      if(east>3 && east<12 && Math.max(p.getY(a),p.getY(b),p.getY(c))>0.17) continue;
    }
    if(i<g.userData.farCount) far+=3;
    if(i>=trimStart) trim+=3;
    index.setX(next++,a); index.setX(next++,b); index.setX(next++,c);
  }
  g.setIndex(new THREE.BufferAttribute(index.array.subarray(0,next),1));
  g.userData.trimCount=trim;
  g.userData.farCount=far;
  if (g.drawRange.count!==Infinity) g.drawRange.count=far;
}

const sites = new WeakMap<District, { tile?: THREE.Mesh }>();

// Install before the district streams its first (possibly preview) tile.
// There is one indexed opaque batch for the entire block. Replace the raw
// warehouse and prepend the handmade house before its first GPU upload.
// StreetMesh.tile finishes each batch with the ground grid, whose last
// corner is the tile's south-east corner. Test this contract on reload.
export function streamDistrict(city: District, x: number, z: number, budget: number) {
  let site = sites.get(city);
  if (!site) {
    site = {};
    sites.set(city, site);
    const lots = city.graph.lots.get(HOUSE_TILE);
    const i = lots?.findIndex(row => row[0]===HOUSE_BLD[0] && row[1]===HOUSE_BLD[1]) ?? -1;
    if (lots && i >= 0) lots.splice(i,1);
  }
  city.stream(x,z,budget);
  if (site.tile?.parent === city.group) return;
  site.tile = undefined;
  if (!city.junctions.has(HOUSE_TILE)) return;
  for (const child of city.group.children) {
    if (!(child instanceof THREE.Mesh) || !child.userData.gates) continue;
    const tile: THREE.Mesh = child, old = tile.geometry;
    const p = old.getAttribute('position'), last = p.count-1;
    if (key(p.getX(last)-TILE/2,p.getZ(last)-TILE/2)!==HOUSE_TILE) continue;
    const b = new Batch();
    b.venue(()=>{ house(b); openBay(b); });
    const studio = b.mesh(child.material).geometry;
    clearCrossing(old);
    const combined = mergeGeometries([studio,old]);
    combined.userData = { ...old.userData, farCount:old.userData.farCount+studio.index!.count };
    combined.drawRange.count = old.drawRange.count+studio.index!.count;
    tile.geometry = combined;
    tile.userData.studio = true;
    old.dispose(); studio.dispose();
    site.tile = tile;
    break;
  }
}

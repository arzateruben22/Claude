// The same trim on the showroom model, the player's car and the parked car at either venue.
// Only the showroom can supply a try-on. An unowned ID in an equipment slot has no effect.
import * as THREE from 'three';
import type { PaintFinish } from '../preview/car';
import { shapeFor, type CarId } from '../preview/car-shape';
import { canvas, canvasTex, once } from '../preview/car-tex';
import { drawOcMark } from '../preview/oc-mark';
import { ultraSnapshot, refreshUltra, onUltra } from './bridge';
import { ITEMS, type Item } from './rules';

const wrap: PaintFinish = { metalness: 0.52, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.052, flake: true };
const chrome: PaintFinish = { metalness: 0.94, roughness: 0.125, clearcoat: 0.84, clearcoatRoughness: 0.04, flake: false };

// Curated text, even when restored from local storage. The preference is local. It never grants the plate.
export const TAGS = ['OC 22', 'OC 55', 'OC 57', 'OC 91', 'OC 241', 'OC 405', 'TIDE', 'SUNSET', 'ULTRA', 'CRUISE'];
const TAG_KEY = 'oc.ultra.plate';
export function plateText() {
  try { const v = localStorage.getItem(TAG_KEY); if (v && TAGS.includes(v)) return v; } catch { /* private mode */ }
  return TAGS[0];
}
export function selectTag(v: string) {
  if (!TAGS.includes(v)) return;
  try { localStorage.setItem(TAG_KEY, v); } catch { return; }
  refreshUltra();
}
export function previewsFinish(i: Item) {
  return (i.slot === 'paint' && i.id !== 'aurora_wrap') || ['coastal_plate_frame', 'custom_plate', 'pacific_tide_underglow', 'prism_garage_lighting'].includes(i.id);
}
// The garage stage of the car you drive shows its equipped lighting: Prism has no other renderer (it lights the
// showroom), and the underglow is on the car itself. Its paint, plate and body stay whatever the garage shows, so a
// paint pick or a Founders finish on that stage is never covered by an equipped wrap.
export const OWN_STAGE_SLOTS: readonly string[] = ['garage', 'light'];
// `useEquipped`: every equipped slot (the car you drive and park), none (product cards, paint picks and stills), or
// only the listed slots (OWN_STAGE_SLOTS).
export function carFinish(preview?: string, useEquipped: boolean | readonly string[] = true) {
  const s = ultraSnapshot();
  const test = preview && ITEMS.find(i => i.id === preview && previewsFinish(i));
  function pick(slot: string) {
    if (test && test.slot === slot) return test;
    if (!useEquipped || (useEquipped !== true && !useEquipped.includes(slot))) return undefined;
    const id = s.equipped?.[slot];
    return id && s.owned.includes(id) ? ITEMS.find(i => i.id === id && i.slot === slot && previewsFinish(i)) : undefined;
  }
  const p = pick('paint'), frame = pick('plate');
  const paint = p && { id: p.id, hex: parseInt(p.hex.slice(1), 16), finish: p.id === 'midnight_chrome' ? chrome : wrap };
  const tag = frame?.id === 'custom_plate' ? plateText() : frame ? 'coastal' : '';
  const tide = !!pick('light'), prism = !!pick('garage'), rear = !!test && test.slot === 'plate';
  return { paint, tag, tide, prism, rear, key: [p?.id, tag, +tide, +prism, +rear].join('/') };
}
export type CarFinish = ReturnType<typeof carFinish>;

// Reward progress, case opens and purchase receipts also trigger onUltra. Only refit the car for equipment changes.
export function watchFinish(refit: () => void) {
  let key = carFinish().key;
  return onUltra(() => {
    const next = carFinish().key;
    if (next !== key) { key = next; refit(); }
  });
}

// Bounded, shared maps like the stock OC plate. Never tint a material shared by another car.
function plateMaterial(tag: string) {
  return once('ultra.plate.' + tag, () => {
    const [c, g] = canvas(256, 64);
    const coast = tag === 'coastal';
    const trim = g.createLinearGradient(0, 0, 132, 64);
    trim.addColorStop(0, coast ? '#2dd3ea' : '#232a38');
    trim.addColorStop(0.55, coast ? '#ffdaa0' : '#617797');
    trim.addColorStop(1, coast ? '#49d9cc' : '#182239');
    g.fillStyle = trim;
    g.beginPath(); g.roundRect(0, 0, 256, 64, 8); g.fill();
    g.fillStyle = coast ? '#092035' : '#d4ebff';
    g.beginPath(); g.roundRect(5, 5, 246, 54, 5); g.fill();
    if (coast) drawOcMark(g, 64, 12, 128, 40, '#e5f6ff');
    else {
      g.fillStyle = '#0c2151'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 47px sans-serif'; g.fillText(tag, 128, 34, 198);
    }
    for (const x of [14, 242]) { g.beginPath(); g.arc(x, 32, 3, 0, Math.PI * 2); g.fillStyle = '#8397ac'; g.fill(); }
    const map = canvasTex(c);
    return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.22, alphaTest: 0.45, metalness: 0.24, roughness: 0.38 });
  });
}

/** a fitted body's own plate recess (height, z, tilt) in place of the donor's */
export function setPlate(mesh: THREE.Object3D, at?: [number, number, number]) { if (at) { mesh.position.set(0, at[0], at[1]); mesh.rotation.x = at[2]; } }
export function fitPlate(g: THREE.Group, car: CarId, tag: string) {
  if (tag !== 'coastal' && !TAGS.includes(tag)) tag = '';
  if ((g.userData.ultraTag ?? '') === tag) return;
  g.userData.ultraTag = tag;
  // (its own child, and only on a car built with one: the door frame of every car has a part of that name too, car-doors.ts,
  // so a plate changed on a car that already had its doors went on the door frame and the one at the back stayed)
  const stock = g.userData.materials?.plate ? g.children.find((n) => n.name === 'plate') as THREE.Mesh | undefined : undefined;
  if (stock) { // The OC Hypercar has its own recessed mounting and reversing lamps.
    stock.material = tag ? plateMaterial(tag) : g.userData.materials.plate;
    return;
  }
  const old = g.getObjectByName('ultra-plate') as THREE.Mesh | undefined;
  if (old) {
    if (tag) old.material = plateMaterial(tag);
    else { g.remove(old); old.geometry.dispose(); }
    return;
  }
  if (!tag) return;
  const body = shapeFor(car);
  // The Tempesta's centre exhaust runs above its plate. The GT's twin tips and the Folata's centre tip sit below it.
  const y = ({ gt: 0.67, brio: 0.59, corsa: 0.49, vela: 0.50, rovente: 0.49, hyper: 0.59 })[body.tailStyle];
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.09), plateMaterial(tag));
  mesh.name = 'ultra-plate';
  mesh.position.set(0, y, body.ZR + (body.rearMesh ? -0.022 : 0.006));
  setPlate(mesh, g.userData.plateAt);
  g.add(mesh);
}

// A static cyan pool attached only to a stationary display car. No beam, shadows, animation or road light.
export function parkedTrim(g: THREE.Group, car: CarId, finish: CarFinish) {
  fitPlate(g, car, finish.tag);
  if (!finish.tide) return;
  const glow = once('ultra.tide', () => {
    const [c, ctx] = canvas(128, 128);
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, '#4fffff'); grad.addColorStop(0.43, '#25e2fd');
    grad.addColorStop(0.68, '#12abf6a8'); grad.addColorStop(1, '#0060ff00');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 128, 128);
    return new THREE.MeshBasicMaterial({ map: canvasTex(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.94, 5.9), glow);
  pool.name = 'pacific-tide'; pool.position.y = 0.022; pool.rotation.x = -Math.PI / 2; pool.renderOrder = 2;
  g.add(pool);
}

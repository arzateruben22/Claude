// The Schefller's rooftop deck (phase 3): one Level for the building (../levels.ts) and everything the page needs with
// it: the drawing, the water, the big screen's simulated match, the seats and the bar. The page makes it with
// `makeRoof(...)` and hands it to the building (../index.ts), which gives the lift its R and the stairs their last
// flight. Whoever has no Rooftop Key (src/ultra/rules.ts ROOFTOP_KEY) stays inside its glass doors: `open()` says why.
// Nothing is built until `prepare()` runs, and `release()` gives all of it back.
import * as THREE from 'three';
import { Batch, Kit, type Emitter } from '../../lot57/geom';
import type { Mats, Quality } from '../../lot57/mats';
import * as Props from '../../../game/road/props';
import { packVenueBatch, trimVenueBatch } from '../../engine/venue-batches';
import { Broadcast } from '../../engine/sim/broadcast';
import { Tv, absMinute } from '../../engine/sim/tv';
import type { Schedule } from '../../engine/schedule';
import { LevelGrid, ROOF_Y, wallSet, type Level, type Pause } from '../levels';
import { DECK, floorAt, PALMS, paintRegion, ROOF_BAR, roofColliders, roofSeats, SCREEN, wade } from './plan';
import { buildRoof } from './build';
import { slabs } from './stone';
import { RoofBar, type BarDeps } from './bar';
import { makeWater, type Water } from './water';

export interface RoofDeps {
  scene: THREE.Scene; mats: Mats; quality: () => Quality;
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight | null;
  /** the page's clock: day 0 (Sunday) to 6, hour 0 to 24 */
  clock: () => { day: number; hour: number };
  /** why a visitor may not come up, or null (roofKey in ./key.ts) */
  key: () => string | null;
  /** the bar's own (absent in Node: nobody behind it) */
  bar?: BarDeps;
  /** link a thing's programs before it is first drawn, so the doors don't open on a held frame */
  warm?: (list: THREE.Object3D[]) => Generator<Pause>;
}
export type Roof = ReturnType<typeof makeRoof>;
/** the outside's own meshes, which the deck replaces while you are on it: its roof block would stand in the lift's door
 *  (all but the corner sign, part of the walls' mesh, which stands over the deck: ../index.ts bladeOnly) */
export const HIDDEN_ON_ROOF = /^(hq-|ultra-)?schefller-/;
/** what is drawn in plain colour, with no texture on any preset */
const UNMAPPED = new Set(['roof-paint', 'roof-plants']);
/** the same fictional leagues, week and matches as Vega & Vinnie's screens (its noise seed), whatever its hours */
const LEAGUES_ON: Schedule = { capacity: 0, hours: [[9, 24], [11, 24], [11, 24], [11, 24], [11, 24], [11, 26], [9, 26]], bands: [], events: [], weather: { rain: 1, fog: 1 }, noiseSeed: 2 };

export function makeRoof(d: RoofDeps) {
  const group = new THREE.Group(); group.name = 'roof'; group.position.y = ROOF_Y; group.visible = false;
  const seats = roofSeats(), set = wallSet(roofColliders()), grid = new LevelGrid(DECK, (x, z) => ROOF_Y + floorAt(x, z));
  paintRegion((x0, z0, x1, z1, v = 1) => grid.rect(grid.region, x0, z0, x1, z1, v)); grid.computeFree(set);
  let water: Water | null = null, tv: Tv | null = null, screen: Broadcast | null = null, panel: THREE.Mesh | null = null, built: Quality | null = null, job: Iterator<Pause> | null = null, channel = 0;
  const bar = d.bar ? new RoofBar(d.bar, group) : null;
  const own: { dispose(): void }[] = [];

  function* work(q: Quality): Generator<Pause> {
    const low = q === 'low', kit = new Kit();
    const stone = slabs(low); own.push(stone);
    yield* buildRoof(kit, d.mats, stone, (uv) => new Batch(uv), low);
    for (const e of kit.entries) {
      if (e.batch.empty) continue;
      if (e.glow) yield* bakeSlowly(e.batch, kit.emitters);
      yield;
      const m = e.batch.mesh(e.mat, e.name, { cast: e.cast, receive: e.receive });
      yield;
      // (paint and planting are plain colours: with no picture to place, their uvs would only be memory, a sixth of the deck)
      if (UNMAPPED.has(e.name)) m.geometry.deleteAttribute('uv');
      packVenueBatch(m.geometry, true); trimVenueBatch(m);
      if (e.order !== undefined) m.renderOrder = e.order;
      group.add(m); own.push(m.geometry);
      // the arrays the triangles were gathered in are not needed again
      e.batch.pos = []; e.batch.nor = []; e.batch.col = []; e.batch.uv = []; e.batch.glow = null;
      yield;
    }
    water = makeWater(low, ROOF_Y); group.add(water.group); yield;
    const trunk = new THREE.InstancedMesh(Props.palmTrunk(), Props.mats.bark(), PALMS.length), crown = new THREE.InstancedMesh(Props.palmCrown(low ? 0 : 1), Props.mats.frond(), PALMS.length);
    PALMS.forEach((p, i) => {
      const lean = new THREE.Matrix4().makeTranslation(p.x, 0.4, p.z).multiply(new THREE.Matrix4().makeRotationZ(Math.sin(i * 2.4) * 0.05));
      trunk.setMatrixAt(i, lean.clone().multiply(new THREE.Matrix4().makeScale(0.75, p.h, 0.75))); crown.setMatrixAt(i, lean.multiply(new THREE.Matrix4().makeTranslation(0, p.h, 0)).multiply(new THREE.Matrix4().makeRotationY(i * 1.7)).multiply(new THREE.Matrix4().makeScale(0.95, 0.95, 0.95)));
    });
    for (const [m, n] of [[trunk, 'roof-palm-trunks'], [crown, 'roof-palm-crowns']] as const) { m.name = n; m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); own.push(m); }
    yield;
    tv = new Tv(LEAGUES_ON.noiseSeed, LEAGUES_ON); yield;
    screen = new Broadcast(tv, { title: 'The Schefller', line: 'Fictional leagues · simulated matches' }); screen.setQuality(low ? 'low' : 'hd'); yield;
    const b = new Batch(1); b.panel(SCREEN.x, SCREEN.foot + SCREEN.h / 2, SCREEN.z - 0.01, SCREEN.w, SCREEN.h, 0, -1, { u0: 0, v0: 0, u1: 1, v1: 1 });
    panel = b.mesh(new THREE.MeshBasicMaterial({ map: screen.texture, toneMapped: false }), 'roof-screen', { receive: false }); channel = 0;
    group.add(panel); own.push(panel.geometry, panel.material as THREE.Material); yield;
    if (bar) { bar.build(); yield; }
    // (one a frame; and a cup, which every drink shares its materials with)
    if (d.warm) yield* d.warm([...(bar ? [...d.bar!.make('yuzu').children] : []), ...group.children.flatMap((o) => (o.children.length && !(o as THREE.Mesh).isMesh && o !== bar?.person?.group ? [...o.children] : [o]))]);
    built = q;
  }
  const drop = () => {
    bar?.dispose(); group.clear(); for (const o of own) o.dispose(); own.length = 0;
    water?.dispose(); screen?.texture.dispose(); if (screen) screen.canvas.width = screen.canvas.height = 0;
    water = null; screen = null; tv = null; panel = null; built = null; job = null;
  };

  const level: Level = {
    id: 'R', name: 'The rooftop', sign: 'R', y: ROOF_Y, bounds: DECK, set, grid,
    camera: { head: Infinity, indoors: false }, crowd: 'far', minimap: null, draw: 'roof',
    open: () => d.key(),
    ready: () => built !== null,
    enter() { group.visible = built !== null; if (!group.parent) d.scene.add(group); },
    leave() { group.visible = false; bar?.cancel(); },
    prepare() { const q = d.quality(); if (built === q) return null; if (built) drop(); return (job ??= work(q)); },
    release() { drop(); group.removeFromParent(); },
  };

  return {
    level, group, seats, bar, counter: ROOF_BAR, hides: HIDDEN_ON_ROOF, wade,
    /** draw it or not, this frame */
    show(on: boolean) { on &&= built !== null; group.visible = on; if (on && !group.parent) d.scene.add(group); return on; },
    /** each frame you can see the deck: the light on the water, the waves, the match on the screen */
    update(now: number) {
      if (!group.visible || !water) return;
      const fog = d.scene.fog as THREE.Fog | null;
      water.light(d.sun, d.hemi, fog?.color ?? HAZE); water.tick(now);
      if (!screen || !tv || !panel) return;
      const c = d.clock(), t = absMinute(isoWeek(new Date()), c.day, c.hour);
      if (!screen.update(t, now)) return;
      const ch = tv.inPlay(1, t) ? 1 : tv.inPlay(2, t) ? 2 : 3;
      if (ch !== channel) { channel = ch; const { u0, u1, v0, v1 } = screen.uv(ch), uv = panel.geometry.attributes.uv; [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]].forEach(([a, b], i) => uv.setXY(i, a, b)); uv.needsUpdate = true; }
      // bright enough to read by day, and a light of its own at night (without blooming over the deck)
      (panel.material as THREE.MeshBasicMaterial).color.setScalar(1.5 - 0.55 * Math.min(1, water.night.value));
    },
    /** for tests: what the screen has shown (every frame carries SIMULATED) and what is held */
    stats: () => ({ built, screen: screen ? { ...screen.stats } : null, channel, held: own.length }),
    dispose() { drop(); group.removeFromParent(); },
  };
}
/** the lamps' light on a batch (geom.ts bake), some 900 corners at a time, so no slice holds a frame up */
function* bakeSlowly(b: Batch, lamps: Emitter[], n = 900): Generator<void> {
  b.bake([]);                                                            // (what glows by itself)
  for (let i = 0; i < b.pos.length; i += n * 3) {
    const part = new Batch(b.uvScale); part.pos = b.pos.slice(i, i + n * 3); part.nor = b.nor.slice(i, i + n * 3); part.glow = b.glow!.subarray(i, i + n * 3);
    part.bake(lamps); yield;
  }
}
/** the ISO week of a date, as Vega & Vinnie's counts it (venues/sportsbar/life.ts): both show the same week's matches */
function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
}
const HAZE = new THREE.Color(0.7, 0.8, 0.9);

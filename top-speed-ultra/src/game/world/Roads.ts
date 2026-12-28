// Streams the real freeways in 160 m chunks: every carriageway and ramp within the draw distance, nearest first.
// Where two roads overlap (a ramp leaving, a freeway ending in another) the better-ranked one is drawn and the
// other leaves a hole, so nothing flickers. Barriers run wherever a road's edge isn't opening onto another road.
// Elevated sections get a deck underside and columns down to the ground. Street overpasses come from the data.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { freewayReturn } from './FreewayReturn';
import { stadiumX, stadiumZ } from '../anaheim/FreewayBowl';
import { returnGeometry } from './ReturnMesh';
import { Path, STEP, LANE_W, ORIGIN } from './Path';
import { Network, Overpass, Sign, Hit, DIR_WORD, ROUTE_LABEL, GANTRY_AHEAD, GANTRY_MIN_S, rank, onTop, GIVE_WAY, LEVEL, CLEAR, CLEAR_TOP, DECK_MIN, SIDE_CLEAR } from './Network';
import * as P from '../road/props';
import * as T from '../textures';
import { surface, WALL_WRAP, wornPaint, GLINT } from '../road/surfaces';
import { fbm2, rng, clamp, smoothstep } from '../util';
import type { QualityPreset } from '../settings';

export const CHUNK = 160;
const DASH = 3.66, GAP = 10.97, PERIOD = DASH + GAP;
const TOLL = new Set(['SR-73', 'SR-133', 'SR-241', 'SR-261']);

interface Desc { seen?: number; priority?: number; key: number; path: Path | null; k: number; over: Overpass | null; x: number; z: number; r: number }
interface Built {
  desc: Desc; group: THREE.Group; ox: number; oz: number;
  lamps?: number[];
  returnMesh?: THREE.Mesh;
  lampStations?: number[]; // High and Ultra, distance along the road for each pool
}
interface Row { x: number; y: number; z: number; h: number; s: number; ax: number; az: number }

const DCELL = 400;
const dKey = (cx: number, cz: number) => (cx + 512) * 1024 + (cz + 512);

export class Roads {
  readonly group = new THREE.Group();
  private descs: Desc[] = [];
  private dgrid = new Map<number, Desc[]>();
  private built = new Map<number, Built>();
  private scan = 0;
  private readonly pendingBuild: Desc[] = [];
  private m: Record<string, THREE.Material>;
  private signsBy = new Map<number, Sign[]>();
  private readonly signUses = new Map<THREE.Texture, number>();
  // The light standards' light at night (freeway pass 1): each lamp's pool on the road and a glow at its head, every
  // built chunk's in ONE instanced mesh (one draw call, hidden by day), filled again whenever a chunk is built or
  // dropped. Added light, not a lamp: no shadow, no cost in the lit materials.
  private glow: THREE.InstancedMesh;
  private glowAt = { x: 0, z: 0 };
  private lampsDirty = false;
  private night = 0;
  // (freeway pass 5) the road's share of the environment map (setWet): the map's sky carries the street lamps' glints
  // after dark (Environment.nightLights, freeway pass 4), one map for the whole scene, so off the lit freeways (the
  // connectors and ramps with no standards, control/gfx/freeway-pass5/scripts/lampscan.mjs) the road took them as if
  // under the lamps, 8 levels up. Now at night the road's surfaces and paint take the map in step with how near the
  // nearest lamp is (all of it within 90 m, none past 160 m: the mains' lamps are 66 m apart and never leave the
  // middle of a carriageway more than 80 m from one). By day, and on Retro (no map), nothing changes.
  private envK = 1;
  private lampAt = { x: 1e9, z: 1e9, chunks: -1, near: 1 };

  constructor(private net: Network, private q: QualityPreset) {
    // (the Ultra leap: High and Ultra work their surfaces out in the shader, road/surfaces.ts, and never paint these maps)
    const rich = q.post, none = { map: null, normalMap: null, roughnessMap: null }, painted = (f: () => T.PBR) => (rich ? none : f());
    const a = painted(T.asphalt), sh = painted(T.shoulder), c = T.concrete(), pc = painted(T.pcc), bw = painted(T.blockWall), jz = painted(T.jersey);
    const off = (m: THREE.MeshStandardMaterial, f: number) => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f; return m; };
    this.m = {
      asphalt: off(new THREE.MeshStandardMaterial({ map: a.map, normalMap: a.normalMap, roughnessMap: a.roughnessMap, normalScale: new THREE.Vector2(0.6, 0.6), color: 0xb9b7b2 }), -1),
      shoulder: off(new THREE.MeshStandardMaterial({ map: sh.map, normalMap: sh.normalMap, roughness: 0.95, color: 0xa8a49c }), -1),
      pcc: off(new THREE.MeshStandardMaterial({ map: pc.map, normalMap: pc.normalMap, roughnessMap: pc.roughnessMap, normalScale: new THREE.Vector2(0.5, 0.5), color: 0xd8d4cc }), -1),
      concrete: new THREE.MeshStandardMaterial({ map: c.map, normalMap: c.normalMap, roughness: 0.9, color: 0xe0dcd3, side: THREE.DoubleSide }),
      wall: new THREE.MeshStandardMaterial({ map: bw.map, normalMap: bw.normalMap, roughness: 0.95, color: 0xf0e8da, side: THREE.DoubleSide }),
      jersey: new THREE.MeshStandardMaterial({ map: jz.map, normalMap: jz.normalMap, roughness: 0.9, color: 0xe0dcd3, side: THREE.DoubleSide }),
      under: new THREE.MeshStandardMaterial({ map: c.map, roughness: 0.95, color: 0x9d988f, side: THREE.DoubleSide }),
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }),
      loop: new THREE.MeshStandardMaterial({ vertexColors:true,roughness:.87,side:THREE.DoubleSide }),
      cushion: new THREE.MeshStandardMaterial({ color: 0xf2c21b, roughness: 0.6 }),
      // the shade under a street bridge, on the lanes it crosses: a dark, see-through decal
      shade: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.26, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    };
    // (a decal's offset, so the Retro style reads it as light on the road, not a film to put away: render/style.ts glow())
    this.glow = new THREE.InstancedMesh(lampGlowGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), GLOW_MAX);
    // (freeway pass 2: the lens's glow keeps a least size on screen, as the Retro style's lane marks do: past 40 m it
    // grows with distance, up to four times out at 160 m, so a far row of lamps still reads as a row of lights while
    // the near ones stay a lens under the head. The head's points are the ones above 6 m in the lamp's frame)
    (this.glow.material as THREE.Material).onBeforeCompile = (sh) => {
      // (freeway pass 3: the flare's points, lampFlare 1, grow to twice their size at most)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float lampFlare;').replace('#include <begin_vertex>', `#include <begin_vertex>
	if ( transformed.y > 6.0 ) {
		vec3 rC = vec3( 0.0, ${LENS_Y.toFixed(2)}, 0.0 );
		vec4 rV = modelViewMatrix * instanceMatrix * vec4( rC, 1.0 );
		transformed = rC + ( transformed - rC ) * clamp( length( rV.xyz ) / 40.0, 1.0, mix( 4.0, 2.0, lampFlare ) );
	}`);
    };
    (this.glow.material as THREE.Material).customProgramCacheKey = () => 'lamp-glow';
    // (freeway pass 3: one pass, not two. three draws a double-sided transparent mesh twice, back faces then front
    // faces; the light is added, so the order changes nothing and one pass with no culling is the same picture for one
    // draw call and half the triangles)
    (this.glow.material as THREE.Material).forceSinglePass = true;
    this.glow.count = 0; this.glow.frustumCulled = false; this.glow.visible = false; this.glow.name = 'lamp-glow'; this.glow.renderOrder = 2;
    this.group.add(this.glow);
    // (2026-12-08, Next work 6: the pavement's repeat) every slab, or every patch of asphalt, its own tone, in the shader
    if (rich) for (const k of ['asphalt', 'pcc', 'shoulder', 'wall', 'jersey'] as const) surface(this.m[k] as THREE.MeshStandardMaterial, k);
    if (rich) wornPaint(this.m.paint as THREE.MeshStandardMaterial);
    else { pavementVariation(this.m.pcc, 'slab', q.ao); pavementVariation(this.m.asphalt, 'patch', q.ao); }
    // (the Retro style: the travel lanes in two flat tones, the worn wheel paths a shade under the slab: render/style.ts)
    this.m.pcc.userData.retroRoad = true; this.m.asphalt.userData.retroRoad = true;
    // (freeway pass 3: at night the Retro style keeps this share of its near light on the lanes, the shoulders and the
    // paint however far off they are, so the road ahead reads while the unlit world past it goes dark: render/style.ts
    // RETRO_NIGHT. The paint keeps all of it: it is retroreflective, it lights up in the beams)
    for (const k of ['pcc', 'asphalt', 'shoulder'] as const) this.m[k].userData.retroNight = ROAD_NIGHT;
    this.m.paint.userData.retroNight = 1;
    this.group.name = 'roads';
    // (a crash cushion stands only at some forks: one never drawn, so its program is made with the rest and not beside the first of them)
    const rare = new THREE.Mesh(new THREE.BufferGeometry(), this.m.cushion); rare.visible = false; this.group.add(rare);
    for (const p of net.paths) {
      // (to its end: where a road that just stops was cut back off another's lanes, Network.trimEnds)
      const n = Math.max(1, Math.ceil(p.end / CHUNK));
      for (let k = 0; k < n; k++) {
        const sm = Math.min(p.end, (k + 0.5) * CHUNK), at = p.at(sm, 0);
        const a = p.at(k * CHUNK, 0), b = p.at(Math.min(p.end, (k + 1) * CHUNK), 0);
        const r = Math.max(Math.hypot(a.x - at.x, a.z - at.z), Math.hypot(b.x - at.x, b.z - at.z)) + 30;
        this.addDesc({ key: p.id * 4096 + k, path: p, k, over: null, x: at.x, z: at.z, r });
      }
    }
    for (const o of net.overpasses) {
      const x = (o.ax + o.bx) / 2, z = (o.az + o.bz) / 2;
      this.addDesc({ key: 1e9 + o.id, path: null, k: 0, over: o, x, z, r: Math.hypot(o.bx - o.ax, o.bz - o.az) / 2 + 160 });
    }
    for (const s of net.signs) { let a = this.signsBy.get(s.path.id); if (!a) this.signsBy.set(s.path.id, (a = [])); a.push(s); }
  }

  private addDesc(d: Desc) {
    this.descs.push(d);
    const c0 = Math.floor((d.x - d.r) / DCELL), c1 = Math.floor((d.x + d.r) / DCELL), r0 = Math.floor((d.z - d.r) / DCELL), r1 = Math.floor((d.z + d.r) / DCELL);
    for (let cx = c0; cx <= c1; cx++) for (let cz = r0; cz <= r1; cz++) { let a = this.dgrid.get(dKey(cx, cz)); if (!a) this.dgrid.set(dKey(cx, cz), (a = [])); a.push(d); }
  }

  get count() { return this.built.size; }

  // rain darkens the asphalt and makes it glossy (it picks up the sky and the lights)
  setWet(w: number) {
    GLINT.wet = w;
    const a = this.m.asphalt as THREE.MeshStandardMaterial, sh = this.m.shoulder as THREE.MeshStandardMaterial, pc = this.m.pcc as THREE.MeshStandardMaterial;
    // (the max-graphics pass, 2026-12-07: a wet road is darker than a dry one, with its sheen toward the horizon. The
    // old numbers made it lighter: the environment map's share lights the surface as well as mirroring in it, so 2.2
    // times the map on 0.68 of the colour was 1.5 times the dry road's light under an overcast sky, one pale sheet from
    // the bumper to the horizon. Now the colour goes to 0.4 (asphalt) and 0.48 (concrete) of dry, as wet pavement does,
    // the map's share up by half only, and the film smoother, so what is added is the mirror at a grazing angle)
    a.roughness = 1 - 0.72 * w; a.color.setHex(0xb9b7b2).multiplyScalar(1 - 0.6 * w); a.envMapIntensity = (1 + 0.5 * w) * this.envK;
    sh.roughness = 0.95 - 0.55 * w; sh.color.setHex(0xa8a49c).multiplyScalar(1 - 0.5 * w); sh.envMapIntensity = this.envK;
    pc.roughness = 1 - 0.66 * w; pc.color.setHex(0xd8d4cc).multiplyScalar(1 - 0.52 * w); pc.envMapIntensity = (1 + 0.5 * w) * this.envK;
    (this.m.paint as THREE.MeshStandardMaterial).envMapIntensity = this.envK;
  }
  // (freeway pass 5) how much of the environment map the road takes at night (envK above), from the car's place; call
  // before setWet. The nearest lamp is looked for again only when the car has moved 10 m or a chunk came or went.
  lampLight(x: number, z: number, dark: number) {
    const on = smoothstep(0.35, 0.8, dark);
    if (on <= 0) { this.envK = 1; return; }
    const at = this.lampAt;
    if (Math.abs(x - at.x) + Math.abs(z - at.z) > 10 || at.chunks !== this.built.size) {
      let best = 1e18;
      for (const b of this.built.values()) {
        const L = b.lamps; if (!L) continue;
        for (let i = 0; i < L.length; i += 6) { const dx = L[i] - x, dz = L[i + 2] - z, d2 = dx * dx + dz * dz; if (d2 < best) best = d2; }
      }
      at.x = x; at.z = z; at.chunks = this.built.size;
      at.near = 1 - smoothstep(90, 160, Math.sqrt(best));
    }
    this.envK = 1 - on * (1 - at.near);
  }

  // (the max-graphics pass 2) The nearest light standards as real lights on the realistic looks' upper presets: `n`
  // point lights at the heads of the n standards nearest the car on its own level, so the cars, the walls, the
  // barriers and the road under a lamp are lit by it (the painted pools and lenses stay: they are the far lamps).
  // No shadows. A light's level falls to nothing as its lamp becomes the (n+1)th nearest, so a light never jumps
  // while lit; each stays on its lamp until that lamp leaves the nearest n. `show` is the car's own beams' switch:
  // the lights enter and leave the scene with the beams, so the lit materials have the same two light set-ups (day,
  // night) they had. Call every frame; n = 0 (Retro, Low, Medium) makes and costs nothing.
  private lampLights: THREE.PointLight[] = [];
  // beside `group`, not in it: the freeway is hidden for a moment as you drive back up to it from Anaheim, and two lights
  // fewer in the scene was another program for every lit thing on the streets (43 on one frame). They go dark instead.
  readonly lampGroup = new THREE.Group();
  /** before each frame's render: the lamp lights where the roads are, and out while those are hidden */
  lampsFollow() { this.lampGroup.position.copy(this.group.position); if (!this.group.visible) for (const l of this.lampLights) l.intensity = 0; }
  private lampKeys: number[] = [];
  private lampNear: { key: number; x: number; y: number; z: number; d: number }[] = [];
  lampLevel = LAMP_CD;               // a lamp light's intensity at full night (cd); tests and tuning
  realLamps(n: number, show: boolean, dark: number, x: number, y: number, z: number) {
    const lights = this.lampLights, on = smoothstep(0.35, 0.8, dark);
    while (lights.length < n) {
      const l = new THREE.PointLight(0xffbd70, 0, LAMP_REACH, 2); l.name = 'lamp-light'; l.visible = false;
      lights.push(l); this.lampKeys.push(-1); this.lampGroup.add(l);
    }
    for (let i = 0; i < lights.length; i++) lights[i].visible = show && i < n;
    if (!n || !show) return;
    // the n + 1 nearest standards on the car's level, every call (a few hundred lamps at most: a stale list let a
    // lamp into the nearest n while the one it replaced was still lit, a step of a third of a light's level)
    const near = this.lampNear;
    {
      near.length = 0;
      for (const b of this.built.values()) {
        const L = b.lamps; if (!L) continue;
        for (let i = 0; i < L.length; i += 6) {
          if (Math.abs(L[i + 1] - y) > 7) continue;
          const dx = L[i] - x, dz = L[i + 2] - z, d = dx * dx + dz * dz;
          if (near.length > n && d >= near[n].d) continue;
          let k = Math.min(near.length, n);
          if (near.length <= n) near.push({ key: 0, x: 0, y: 0, z: 0, d: 0 });
          while (k > 0 && near[k - 1].d > d) { const a = near[k], c = near[k - 1]; a.key = c.key; a.x = c.x; a.y = c.y; a.z = c.z; a.d = c.d; k--; }
          const e = near[k]; e.key = Math.round(L[i]) * 100003 + Math.round(L[i + 2]); e.x = L[i]; e.y = L[i + 1]; e.z = L[i + 2]; e.d = d;
        }
      }
      // each light stays on its lamp; a lamp new to the nearest n takes a light whose lamp has left them
      const keys = this.lampKeys, m = Math.min(n, near.length);
      for (let i = 0; i < n; i++) { let held = false; for (let k = 0; k < m; k++) if (near[k].key === keys[i]) held = true; if (!held) keys[i] = -1; }
      for (let k = 0; k < m; k++) {
        if (keys.indexOf(near[k].key) >= 0 && keys.indexOf(near[k].key) < n) continue;
        const free = keys.indexOf(-1); if (free < 0 || free >= n) break;
        keys[free] = near[k].key;
      }
    }
    const keys = this.lampKeys, edge = near.length > n ? Math.sqrt((near[n].x - x) ** 2 + (near[n].z - z) ** 2) : 1e9;
    for (let i = 0; i < n; i++) {
      const l = lights[i]; let e = null as (typeof near)[number] | null;
      for (let k = 0; k < Math.min(n, near.length); k++) if (near[k].key === keys[i]) e = near[k];
      if (!e) { l.intensity = 0; continue; }
      const d = Math.hypot(e.x - x, e.z - z);
      l.position.set(e.x - ORIGIN.x, e.y + LENS_Y - 0.6, e.z - ORIGIN.z);
      l.intensity = this.lampLevel * on * clamp((edge - d) / LAMP_FADE, 0, 1) * (1 - smoothstep(LAMP_REACH * 0.75, LAMP_REACH, d));
    }
  }
  /** Streamed standards, including unlit ones. Each pool stores x, y, z, heading, pitch, lane side. */
  get lampChunks() { return this.built.values(); }
  get activeLamps(): readonly THREE.PointLight[] { return this.lampLights; }
  /** (tests) the lamp lights now: how many are in the scene, their levels and where each is */
  get lampLightState() { return this.lampLights.filter((l) => l.visible).map((l) => ({ i: +l.intensity.toFixed(2), x: +(l.position.x + ORIGIN.x).toFixed(1), y: +l.position.y.toFixed(1), z: +(l.position.z + ORIGIN.z).toFixed(1) })); }

  // how dark it is (0 day .. 1 night): the lamps' pools and glows come up through dusk, the bridges' shade fades
  setNight(k: number) {
    if (Math.abs(k - this.night) < 0.004) return;
    this.night = k;
    const on = smoothstep(0.35, 0.8, k);
    // (freeway pass 2: warmer, toward the sodium amber of the old freeway lamps)
    (this.glow.material as THREE.MeshBasicMaterial).color.setRGB(1.0 * on, 0.74 * on, 0.44 * on);
    SIGN_LIT.value = SIGN_NIGHT * on;
    const was = this.glow.visible; this.glow.visible = on > 0.02;
    if (this.glow.visible && !was) this.fillLamps();
    (this.m.shade as THREE.MeshBasicMaterial).opacity = 0.26 - 0.16 * k;
  }
  private fillLamps() {
    this.lampsDirty = false;
    let n = 0, first = true;
    for (const b of this.built.values()) {
      const L = b.lamps; if (!L) continue;
      if (first) { this.glowAt.x = b.ox; this.glowAt.z = b.oz; first = false; }
      for (let i = 0; i < L.length && n < GLOW_MAX; i += 6) {
        GLOW_Q.setFromAxisAngle(UP, L[i + 3]).multiply(GLOW_Q2.setFromAxisAngle(AXIS_X, L[i + 4])); GLOW_P.set(L[i] - this.glowAt.x, L[i + 1], L[i + 2] - this.glowAt.z);
        this.glow.setMatrixAt(n++, GLOW_M.compose(GLOW_P, GLOW_Q, GLOW_S.set(L[i + 5], 1, 1)));
      }
    }
    this.glow.count = n; this.glow.instanceMatrix.needsUpdate = true;
    this.glow.position.set(this.glowAt.x - ORIGIN.x, 0, this.glowAt.z - ORIGIN.z);
  }
  get lampCount() { return this.glow.visible ? this.glow.count : 0; }

  // build what's within the draw distance (nearest and in front first), drop what's well beyond it
  update(x: number, z: number, hx: number, hz: number, budget = 1, radius = this.q.drawDistance) {
    const R = radius;
    for (const b of this.built.values()) {
      const d = b.desc;
      if (b.returnMesh) b.returnMesh.visible = !this.net.streetExitOpen?.(d.path!);
      if (Math.hypot(d.x - x, d.z - z) - d.r > R + 250) { this.drop(b); this.built.delete(d.key); if (b.lamps) this.lampsDirty = true; }
    }
    const want = this.pendingBuild; want.length = 0;
    const c0 = Math.floor((x - R) / DCELL), c1 = Math.floor((x + R) / DCELL), r0 = Math.floor((z - R) / DCELL), r1 = Math.floor((z + R) / DCELL);
    // One descriptor spans several cells. Stamp it once per scan. While
    // driving only the nearest chunk can be built; ties keep grid order.
    const scan = ++this.scan;
    for (let cx = c0; budget > 0 && cx <= c1; cx++) for (let cz = r0; cz <= r1; cz++) {
      const a = this.dgrid.get(dKey(cx, cz));
      if (!a) continue;
      for (const d of a) {
        if (d.seen === scan) continue;
        d.seen = scan;
        if (this.built.has(d.key)) continue;
        const dx = d.x - x, dz = d.z - z, length = Math.hypot(dx, dz), dist = length - d.r;
        if (dist > R) continue;
        const ahead = (dx * hx + dz * hz) / Math.max(1, length);
        d.priority = Math.max(0, dist) * (1.4 - ahead * 0.6);
        if (budget > 1) want.push(d);
        else if (!want.length || d.priority < want[0].priority!) want[0] = d;
      }
    }
    if (want.length > 1) want.sort((a, b) => a.priority! - b.priority!);
    let n = 0;
    for (const d of want) {
      if (n >= budget) break;
      const b = d.path ? this.buildChunk(d) : this.buildOverpass(d);
      this.built.set(d.key, b);
      if (b.lamps) this.lampsDirty = true;
      n++;
    }
    if (this.lampsDirty && this.glow.visible) this.fillLamps();
    return n;
  }
  pending(x: number, z: number) {
    const R = this.q.drawDistance; let n = 0;
    for (const d of this.descs) if (!this.built.has(d.key) && Math.hypot(d.x - x, d.z - z) - d.r <= R) n++;
    return n;
  }

  // Final metres of a mapped exit. Called only after committing to the city.
  keepRampTail(ramp:Path, station:number) {
    for (const {group,desc} of this.built.values()) {
      if (desc.path !== ramp || (desc.k+1)*CHUNK < station-16 || desc.k*CHUNK > station) group.visible=false;
    }
  }
  rebase() { for (const b of this.built.values()) b.group.position.set(b.ox - ORIGIN.x, 0, b.oz - ORIGIN.z); this.glow.position.set(this.glowAt.x - ORIGIN.x, 0, this.glowAt.z - ORIGIN.z); }
  clear() { for (const b of this.built.values()) this.drop(b); this.built.clear(); this.glow.count = 0; this.lampsDirty = false; }

  // May a side of a cut road surface (from `top` down to `foot`) stand at world (x, z)? Not in a carriageway's drawn
  // travel lanes (other than `self`'s), widened by SIDE_CLEAR, anywhere from 0.05 m to CLEAR over them: the overhead
  // clearance the lanes check holds every other road to. Returns `foot`, or NaN where it can't. (It raised the foot to
  // just over the check's old 2 m instead: the side closing ramp 800's cut over the I-5 North hung 2.01 to 2.31 m over
  // the left lane, a concrete beam at windscreen height.) cutSides builds its sides by this, and the suite's cut-edge check
  // exempts an open edge by this same rule.
  sideFoot(x: number, z: number, top: number, foot: number, self?: Path) {
    for (const h of this.net.near(x, z, 1, SIDE_HITS)) {
      const m = h.path;
      if (!m.lanesClear || m === self || h.s < 0 || h.s > m.len || h.d < m.edgeL - SIDE_CLEAR || h.d > m.edgeR + SIDE_CLEAR) continue;
      const my = m.height(h.s);
      if (top < my + 0.05 || foot >= my + CLEAR) continue;
      const a = m.at(h.s, h.d, SIDE_AT);
      if (this.net.covered(a.x, a.z, a.y, m, -0.25, true, LEVEL)) continue;      // that lane isn't drawn here
      return NaN;
    }
    return foot;
  }
  // and only where it closes a gap down to another road's pavement: its foot on that pavement (to 0.3 m past its edge),
  // and not as a free wall at the outer edge of that road's shoulder (its last 0.6 m) under a road on the ground there
  // (top under 4.5 m above the bare earth, Terrain's own test for a bridge), over 0.6 m tall. There the road it closes is
  // over the other road's pavement only by a sliver, and the terrain shaped up to it beyond that pavement's edge closes
  // the gap: ramp 961 comes down a grass slope at grade into the CA-241 North, and the side closing its cut over the
  // 241's left shoulder (30,880 m) stood 1 to 2.5 m tall on the shoulder's edge in front of the slope, where the shoulder
  // had been open. (Asking for the bare earth well under every foot instead left 325 small gaps open where roads at grade
  // meet in a cutting, the earth over both.) Used by cutSides and by the suite's cut-edge check.
  // (slack: how much stricter to be, for the suite's exemption of an open edge, as a side's piece is judged at its ends)
  sideGround(x: number, z: number, foot: number, top: number, self?: Path, slack = 0) {
    const q = this.net.pavedAt(x, z, foot - 0.1, foot + 0.1, self ?? null, 0.3);
    if (!q) return false;
    if (top - foot <= 0.6 - slack) return true;
    const h = this.net.near(x, z, 1, SIDE_HITS).find((k) => k.path === q);
    if (!h || (h.d > q.paveL + 0.6 + slack && h.d < q.paveR - 0.6 - slack)) return true;
    return top - this.net.ground(x, z) > 4.5 + slack;
  }

  private drop(b: Built) {
    this.group.remove(b.group);
    b.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) (mesh as unknown as THREE.InstancedMesh).dispose();
      else if (mesh.geometry && mesh.userData.own) mesh.geometry.dispose();
      if (mesh.userData.ownMat) (mesh.material as THREE.Material).dispose();
    });
  }

  // ------------------------------------------------------------------------------------------- a chunk of road
  private buildChunk(desc: Desc): Built {
    const p = desc.path!, net = this.net;
    const s0 = desc.k * CHUNK, s1 = Math.min(p.end, s0 + CHUNK);
    const o = p.at(s0, 0), ox = o.x, oz = o.z;
    const group = new THREE.Group();
    group.position.set(ox - ORIGIN.x, 0, oz - ORIGIN.z);
    const rows: Row[] = [];
    for (let s = s0; ; s += STEP) {
      const ss = Math.min(s, s1), pt = p.sample(ss);
      rows.push({ x: pt.x - ox, y: pt.y, z: pt.z - oz, h: pt.h, s: ss, ax: pt.x, az: pt.z });
      if (ss >= s1) break;
    }
    const own = (mesh: THREE.Mesh | THREE.LineSegments, shadow = true) => { mesh.userData.own = true; mesh.receiveShadow = shadow; group.add(mesh); return mesh; };
    // is any other road within 40 m of this chunk, and a better-ranked one (that can take this one's place)? If not, the
    // tests against other roads are skipped (a freeway among its own ramps never gives way to them)
    let crowded = false, outranked = false;
    // (and the carriageways and Go To ramps among them, lanesClear: where each falls near the chunk, a guess along it per
    // stretch, for clearUnder)
    CLEAR_Q.length = 0; CLEAR_S.length = 0;
    for (let i = 0; i < rows.length; i += 8) for (const h of net.near(rows[i].ax, rows[i].az, 40, ROW_HITS)) {
      if (h.path === p) continue;
      crowded = true;
      if (rank(h.path) < rank(p)) outranked = true;
      if (!h.path.lanesClear) continue;
      let k = 0; while (k < CLEAR_Q.length && (CLEAR_Q[k] !== h.path || Math.abs(CLEAR_S[k] - h.s) > 60)) k++;
      if (k === CLEAR_Q.length) { CLEAR_Q.push(h.path); CLEAR_S.push(h.s); }
    }
    // Could a carriageway's (or a Go To ramp's) pavement be under row i's deck or barriers, from 0.05 m to CLEAR plus a
    // deck's depth below the row (where they'd be thinned to clear it)? A first look from the row's centre, so the deck's
    // depth and the barriers' backs (headroom) are only looked at closely where one may be: every point of the deck is
    // within W of the centre, so falls on that road within W of where the centre does (half as far again along it, on the
    // inside of a curve), its height there between that stretch's lowest and highest sample.
    const W = Math.max(p.wallR, -p.wallL) + 0.6, WS = W * 1.5 + 2, clearRow = new Int8Array(rows.length).fill(-1), rowIdx = new Map(rows.map((r, i) => [r, i]));
    const clearUnder = (i: number) => {
      if (clearRow[i] >= 0) return clearRow[i] === 1;
      const row = rows[i];
      let r = 0;
      for (let k = 0; k < CLEAR_Q.length && !r; k++) {
        const q = CLEAR_Q[k], pc = q.project(row.ax, row.az, CLEAR_S[k], PRS);
        const reachQ = Math.max(-Math.min(q.edgeL - SIDE_CLEAR - 1.5, q.paveL - 1), Math.max(q.edgeR + SIDE_CLEAR + 1.5, q.paveR + 1));
        if (Math.abs(pc.d) > reachQ + W + 2 || pc.s < -WS || pc.s > q.len + WS) continue;
        let lo = Infinity, hi = -Infinity;
        for (let j = clamp(Math.floor((pc.s - WS) / STEP), 0, q.n - 1), j1 = clamp(Math.ceil((pc.s + WS) / STEP) + 1, 0, q.n - 1); j <= j1; j++) { lo = Math.min(lo, q.ys[j]); hi = Math.max(hi, q.ys[j]); }
        if (row.y - lo > 0.05 && row.y - hi < CLEAR + 1.52) r = 1;
      }
      clearRow[i] = r;
      return r === 1;
    };
    // the same test for the surfaces, many points a row: one search a row for the better-ranked roads across it, then
    // each point projected onto those few (from where the row's centre falls on them)
    // Each row's roads are kept in flat lists shared by every chunk (ROW_P, ROW_S; row i's from rowFrom[i] to rowTo[i]),
    // so a search allocates nothing (chunks are built while driving)
    ROW_P.length = 0; ROW_S.length = 0;
    const rowFrom = new Int32Array(rows.length).fill(-1), rowTo = new Int32Array(rows.length), PRS = { s: 0, d: 0 }, AT = { x: 0, y: 0, z: 0, h: 0 };
    // the height of the better-ranked road this one is on at (s, d) on row i (from 2.5 m under it to `above` over it; the
    // first found, or the highest), or NaN where there's none
    const BEST: { q: Path | null; s: number } = { q: null, s: 0 };
    const rowRoads = (i: number) => {
      if (rowFrom[i] >= 0) return;
      rowFrom[i] = ROW_P.length;
      for (const h of net.near(rows[i].ax, rows[i].az, Math.max(p.wallR, -p.wallL) + 1.5, ROW_HITS)) if (h.path !== p && rank(h.path) < rank(p)) { ROW_P.push(h.path); ROW_S.push(h.s); }
      rowTo[i] = ROW_P.length;
    };
    const onRoadY = (i: number, s: number, d: number, y: number, margin: number, above = LEVEL, highest = false) => {
      if (!outranked) return NaN;
      rowRoads(i);
      if (rowFrom[i] === rowTo[i]) return NaN;
      const a = p.at(s, d, AT);
      let best = NaN;
      BEST.q = null;
      for (let k = rowFrom[i]; k < rowTo[i]; k++) {
        const q = ROW_P[k], pr = q.project(a.x, a.z, ROW_S[k], PRS);
        if (pr.s < 0 || pr.s > q.len || pr.d < q.paveL - margin || pr.d > q.paveR + margin) continue;
        const qy = q.height(pr.s);
        if (!onTop(y, qy, above)) continue;
        if (!highest) return qy;
        if (!(qy <= best)) { best = qy; BEST.q = q; BEST.s = pr.s; }
      }
      // (the highest: where that's a road over this one, a road above takes this one's place, and nothing is open under it)
      return best > y + 0.1 ? NaN : best;
    };
    const coveredOnRow = (i: number, s: number, d: number, y: number, margin: number) => !isNaN(onRoadY(i, s, d, y, margin));
    // how far under (s, d) at height y a barrier's back may hang: down to CLEAR over any carriageway's pavement there
    // (widened by 0.5 m), less 2 cm; Infinity where there's none
    const headroom = (s: number, d: number, y: number) => {
      const a = p.at(s, d, AT);
      let best = Infinity;
      for (const h of net.near(a.x, a.z, 0.5, HEAD_HITS)) {
        const q = h.path;
        if (q === p || !q.lanesClear || h.s < 0 || h.s > q.len || h.d < q.paveL - 0.5 || h.d > q.paveR + 0.5) continue;
        const g = y - q.height(h.s);
        if (g > 0.05) best = Math.min(best, g - CLEAR - 0.02);
      }
      return best;
    };
    // near() keeps one projection per 400 m of road. A tight loop can hide
    // the lower leg pulling down this terrain cell. At a blocked ramp or a
    // closing wall, recover that leg from its closest 8 m sample.
    const includeReturn = (hits: Hit[], s: number, x: number, y: number, z: number) => {
      if (p.main) return;
      for (const h of hits) if (h.path === p && Math.abs(h.s - s) >= 60) return;
      let at = -1, best = (p.paveR + 18) ** 2;
      for (let i = 0; i < p.n; i += 4) {
        if (Math.abs(i * STEP - s) < 60 || p.ys[i] >= y - 0.05) continue;
        const dx = p.xs[i] - x, dz = p.zs[i] - z, r2 = dx * dx + dz * dz;
        if (r2 < best) { at = i; best = r2; }
      }
      if (at < 0) return;
      const pr = p.project(x, z, at * STEP, PRS);
      hits.push({ path: p, s: pr.s, d: pr.d, dist: Math.abs(pr.d) });
    };
    // (clean edges) How far under a barrier's back at (row, d) the ground can be: the lowest the terrain may put any
    // corner of the triangle under that point (Terrain.build: the map's ground less its noise, or a road's height where
    // one within reach pulls the ground to it). A bound, not the ground itself (Roads doesn't know which tile, at
    // which detail, is under it): the back goes this far down and the ground hides what it doesn't need. 0 where
    // another road's pavement is under the back within that depth (it stays as it was: no wall into a road), FILL_MIN on
    // a bridge (the ground is left under a road more than 4.5 m up: columns, not a wall).
    let room = STEP, returnDepth = Infinity;
    const fillDepth = (row: Row, d: number, sg: number, shallow = 0) => {
      const refine = shallow > 0;
      room = STEP; returnDepth = Infinity;
      if (row.y - net.ground(row.ax, row.az) > 4.5) return refine ? 0 : FILL_MIN;
      const a = p.at(row.s, d, AT), x = a.x, z = a.z, y = a.y, c = Math.cos(a.h), sn = Math.sin(a.h);
      let low = Math.min(net.ground(x, z), net.ground(x - c * 12 * sg, z + sn * 12 * sg), net.ground(x + sn * 12, z + c * 12), net.ground(x - sn * 12, z - c * 12)) - 1.3;
      // Reuse the terrain search for clearance. Include the far leg of a loop even when it is this path.
      let pavement = -Infinity;
      const hits = net.near(x, z, 48, FILL_HITS);
      if (refine) includeReturn(hits, row.s, x, y, z);
      for (const h of hits) {
        const q = h.path;
        if (q === p && Math.abs(h.s - row.s) < 60) continue;
        const yq = q.height(clamp(h.s, 0, q.len));
        if (yq - 1.6 < low) low = yq - 1.6;
        // On a crossing allow for a complete strip segment at each end. For
        // parallel roads only the segment's component across the shoulder
        // matters. A fixed 2.2 m setback left whole stretches of median open.
        const end = refine ? STEP + 0.2 : 0.6;
        if (yq > y - 0.05 || h.s < -end || h.s > q.len + end) continue;
        const across = refine ? Math.abs(Math.sin(a.h - q.hs[clamp(Math.round(h.s / STEP), 0, q.n - 1)])) : 0;
        const margin = refine ? 0.08 + end * across : end;
        if (h.d < q.paveL - margin || h.d > q.paveR + margin) continue;
        // A ramp can cross its own return. Even the shallow 1.4 m back
        // can hang into that lane (I-5 North loop 1021). Keep the face,
        // but trim the back over the crossing and its two tapered ends.
        if (refine && q === p && across > 0.25 && h.s >= 0 && h.s <= q.end && y - yq >= CLEAR) {
          returnDepth = Math.min(returnDepth, Math.max(DECK_EDGE, y - yq - CLEAR - 0.05));
        }
        const gap = Math.max(q.paveL - h.d, h.d - q.paveR, -h.s, h.s - q.len);
        // At a parallel merge the road may run a few centimetres outside
        // the back, already higher than its shallow foot. Filling below the
        // foot is clear of that shoulder. Still check every lower crossing.
        if (refine && across < 0.25 && y - yq <= Math.min(shallow, 0.5) &&
            (h.d < q.paveL || h.d > q.paveR)) continue;
        if (refine && gap > 0.08) room = Math.min(room, (gap - 0.05) * 0.95);
        else pavement = Math.max(pavement, yq);
      }
      // keepUnder can lower the opposite corner of a 12 m terrain cell
      // at a downhill grade. Allow for the cell diagonal and sample spacing.
      const depth = clamp(y - low + 3.8, 3.5, FILL_MAX);
      if (pavement >= y - depth - CLEAR) return 0;
      return depth;
    };
    // Is (s, d) on row i, at height y, over a better-ranked carriageway's travel lanes (widened by margin) by 0.05 m to
    // CLEAR_TOP? There this road's surface goes, and its deck, barriers and paint with it: the levelling holds a road
    // over a carriageway's lanes at grade with it or clear of it (Network.laneRuns), and this is where it couldn't (a
    // climb from one carriageway to clear the next, a main's grade). Up to LEVEL the carriageway takes its place; above,
    // it is cut back off those lanes, the edge closed by a side down to their shoulder (cutSides).
    const bandOnRow = (i: number, s: number, d: number, y: number, margin: number) => {
      if (!outranked) return false;
      rowRoads(i);
      const a = p.at(s, d, AT);
      for (let k = rowFrom[i]; k < rowTo[i]; k++) {
        const q = ROW_P[k];
        if (!q.lanesClear) continue;
        const pr = q.project(a.x, a.z, ROW_S[k], PRS);
        if (pr.s < 0 || pr.s > q.len || pr.d < q.edgeL - margin || pr.d > q.edgeR + margin) continue;
        const g = y - q.height(pr.s);
        if (g > 0.05 && g < CLEAR_TOP) return true;
      }
      return false;
    };
    // coveredOnRow(i, s, d, y, margin) || bandOnRow(i, s, d, y, bandMargin), with one projection a road (cells() asks it
    // at every corner and column of a cut surface)
    const coverOrBand = (i: number, s: number, d: number, y: number, margin: number, bandMargin: number) => {
      if (!outranked) return false;
      rowRoads(i);
      if (rowFrom[i] === rowTo[i]) return false;
      const a = p.at(s, d, AT);
      for (let k = rowFrom[i]; k < rowTo[i]; k++) {
        const q = ROW_P[k], pr = q.project(a.x, a.z, ROW_S[k], PRS);
        if (pr.s < 0 || pr.s > q.len) continue;
        const qy = q.height(pr.s);
        if (pr.d >= q.paveL - margin && pr.d <= q.paveR + margin && onTop(y, qy, LEVEL)) return true;
        if (q.lanesClear && pr.d >= q.edgeL - bandMargin && pr.d <= q.edgeR + bandMargin && y - qy > 0.05 && y - qy < CLEAR_TOP) return true;
      }
      return false;
    };
    // A surface across the road (points [d, lift] with the texture's u at each), less what a better-ranked road covers. A
    // quad covered at both sides, at both ends, goes; one covered nowhere stays; one the other road's edge runs through is
    // cut into strips about 0.6 m wide that go or stay on their own. (Quads went or stayed by their centre alone: a lane
    // 3.7 m across, more than half covered, left the rest of its width open to the ground, a trench of dirt along the
    // junction, and one less than half covered stayed, lying over the other road.) rowOk(i) can leave out the rows from
    // i to i + 1 as well. A deck's soffit (hangs) also goes over any road from GIVE_WAY under this one's surface up to it,
    // where it would hang into that road's lanes: anywhere from 0.3 m under, and level with it too along this road's edges
    // and past them. (It stayed over a road 0.3 to 2.5 m under it well inside this road's pavement, where that road's lanes
    // are left out but its cars still drive: where the CA-55 North climbs into the CA-91 East, 1.2 to 3.2 m under it, the
    // 91's soffit hung across the 55's left lanes from 0.2 m up, a slab of concrete at bumper and windscreen height.)
    const overRoad = (s: number, d: number, y: number, margin: number) => {
      if (!crowded) return false;
      const a = p.at(s, d);
      return !!net.pavedAt(a.x, a.z, y - GIVE_WAY, y - 0.3, p, margin) || ((d < p.paveL + 0.6 || d > p.paveR - 0.6) && !!net.pavedAt(a.x, a.z, y - 0.3, y + 0.3, p, margin));
    };
    // which of a surface's cells stay: the profile's quads, each cut into columns about 0.6 m wide, a row apart along the
    // road (keep: 1 stays, 0 goes, 2 isn't drawn: rowOk), and each quad's state (0 stays, 1 goes, 2 is cut)
    const cells = (prof: [number, number][], rowOk: (i: number) => boolean, hangs: boolean, under?: (s: number, d: number) => boolean) => {
      const nq = prof.length - 1, memo = new Map<number, boolean>();
      // (the band widened where the cover test is narrowed: a cell stays unless all of it is covered, and goes if any of
      // it is over those lanes)
      const gone = (i: number, s: number, d: number, margin: number) => coverOrBand(i, s, d, rows[i].y, margin, SIDE_CLEAR - Math.min(0, margin)) || (hangs && overRoad(s, d, rows[i].y, margin));
      const at = (i: number, q: number, k: number) => {
        const key = (i * 64 + q) * 2 + k;
        let c = memo.get(key);
        if (c === undefined) {
          const [d0, d1] = [prof[q][0], prof[q + 1][0]], inset = Math.min(0.3, (d1 - d0) / 2);
          c = gone(i, rows[i].s, k ? d1 - inset : d0 + inset, -0.25);
          memo.set(key, c);
        }
        return c;
      };
      const fine: [number, number][] = [], of: number[] = [];
      for (let q = 0; q < nq; q++) {
        const m = Math.max(1, Math.round((prof[q + 1][0] - prof[q][0]) / 0.6));
        for (let k = 0; k < m; k++) {
          const t = k / m;
          fine.push([prof[q][0] + (prof[q + 1][0] - prof[q][0]) * t, prof[q][1] + (prof[q + 1][1] - prof[q][1]) * t]); of.push(q);
        }
      }
      fine.push(prof[nq]);
      const R = rows.length - 1, nf = fine.length - 1, state = new Uint8Array(R * nq), keep = new Uint8Array(R * nf);
      for (let i = 0; i < R; i++) {
        const ok = rowOk(i);
        for (let q = 0; q < nq; q++) {
          let n = 0;
          if (ok) for (const r of [i, i + 1]) for (const k of [0, 1]) if (at(r, q, k)) n++;
          state[i * nq + q] = n === 0 ? 0 : n === 4 ? 1 : 2;
        }
        for (let j = 0; j < nf; j++) {
          const st = state[i * nq + of[j]];
          if (!ok) { keep[i * nf + j] = 2; continue; }
          if (st !== 2) { keep[i * nf + j] = st === 0 ? 1 : 0; continue; }
          const half = (fine[j + 1][0] - fine[j][0]) / 2;
          keep[i * nf + j] = gone(i, (rows[i].s + rows[i + 1].s) / 2, fine[j][0] + half, -(half + 0.05)) ? 0 : 1;
        }
      }
      // A cut quad the other road's edge crosses once, at both rows and the same way round, is cut along that edge
      // (found to 2 cm at each row, straight between): what stays is one piece with a straight side, not columns 0.6 m
      // wide a row long (a staircase of them along the edge). A deck's soffit keeps its columns, and only those under
      // what stays of the surface (`under`): they lay 1.5 m down, a few centimetres over the road there, as grey steps
      // past the surface's edge. side[]: 1 where the left part goes, -1 the right, 0 not
      // cut this way; edge[]: where it crosses, at row i and at row i + 1.
      const side = new Int8Array(R * nq), edge = new Float32Array(R * nq * 2), N = 8, g = new Uint8Array(N + 1);
      // where the other road's edge crosses quad q at row r: [-1 | 1 (which part goes), d] or null (not once, or nowhere)
      const cross = (r: number, q: number): [number, number] | null => {
        const d0 = prof[q][0], d1 = prof[q + 1][0], test = (d: number) => gone(r, rows[r].s, d, -0.25);
        let n = 0;
        for (let k = 0; k <= N; k++) { g[k] = test(d0 + ((d1 - d0) * k) / N) ? 1 : 0; if (k && g[k] !== g[k - 1]) n++; }
        if (n === 0) return [g[0] ? 2 : 0, 0];
        if (n > 1) return null;
        let k = 0; while (g[k + 1] === g[k]) k++;
        let a = d0 + ((d1 - d0) * k) / N, b = d0 + ((d1 - d0) * (k + 1)) / N;
        for (let it = 0; it < 6; it++) { const m = (a + b) / 2; if ((test(m) ? 1 : 0) === g[0]) a = m; else b = m; }
        return [g[0] ? 1 : -1, (a + b) / 2];
      };
      // only under what stays of the surface above (a deck's soffit): a cell goes unless that is over all of it
      if (under) for (let i = 0; i < R; i++) for (let j = 0; j < nf; j++) {
        if (keep[i * nf + j] !== 1) continue;
        const e = 0.01, sa = rows[i].s + e, sb = rows[i + 1].s - e, da = fine[j][0] + e, db = fine[j + 1][0] - e;
        if (under(sa, da) && under(sa, db) && under(sb, da) && under(sb, db)) continue;
        keep[i * nf + j] = 0; state[i * nq + of[j]] = 2;
      }
      for (let i = 0; i < R && !hangs; i++) for (let q = 0; q < nq; q++) {
        if (state[i * nq + q] !== 2) continue;
        const A = cross(i, q), B = cross(i + 1, q);
        // only where the edge crosses the quad at both rows, the same way round: where it crosses at one row only, it
        // leaves the quad somewhere between, and a straight side to the quad's corner at the other row (what this did)
        // kept a sliver of surface over the road that took its place (ramp 961, 0.7 m over the CA-241 North's lanes);
        // those quads keep their columns
        if (!A || !B || Math.abs(A[0]) !== 1 || B[0] !== A[0]) continue;
        const o = A[0];
        side[i * nq + q] = o; edge[(i * nq + q) * 2] = A[1]; edge[(i * nq + q) * 2 + 1] = B[1];
        const mid = (edge[(i * nq + q) * 2] + edge[(i * nq + q) * 2 + 1]) / 2;
        for (let j = 0; j < nf; j++) if (of[j] === q) { const c = (fine[j][0] + fine[j + 1][0]) / 2; keep[i * nf + j] = (o === 1 ? c > mid : c < mid) ? 1 : 0; }
      }
      return { nq, nf, fine, of, state, keep, side, edge };
    };
    type Cells = ReturnType<typeof cells>;
    // quads qa to qb of a cells() result, as cells() gives them for that part of its profile alone (a quad's cells are
    // its own): the lanes and the shoulders take theirs from the pavement's, cut once
    const part = (c: Cells, qa: number, qb: number): Cells => {
      const R = rows.length - 1, nq = qb - qa;
      let ja = 0; while (c.of[ja] < qa) ja++;
      let jb = ja; while (jb < c.nf && c.of[jb] < qb) jb++;
      const nf = jb - ja, state = new Uint8Array(R * nq), side = new Int8Array(R * nq), edge = new Float32Array(R * nq * 2), keep = new Uint8Array(R * nf);
      for (let i = 0; i < R; i++) {
        state.set(c.state.subarray(i * c.nq + qa, i * c.nq + qb), i * nq);
        side.set(c.side.subarray(i * c.nq + qa, i * c.nq + qb), i * nq);
        edge.set(c.edge.subarray((i * c.nq + qa) * 2, (i * c.nq + qb) * 2), i * nq * 2);
        keep.set(c.keep.subarray(i * c.nf + ja, i * c.nf + jb), i * nf);
      }
      return { nq, nf, fine: c.fine.slice(ja, jb + 1), of: c.of.slice(ja, jb).map((q) => q - qa), state, keep, side, edge };
    };
    const surface = (prof: [number, number][], u: number[], v: (row: Row) => number, rowOk = (_i: number) => true, hangs = false, under?: (s: number, d: number) => boolean, lift?: (i: number, dy: number) => number, pre?: Cells) => {
      const { nq, nf, fine, of, state, keep, side, edge } = pre ?? cells(prof, rowOk, hangs, under);
      const whole = this.strip(rows, prof, (row, j) => [u[j], v(row)], (i, q) => rowOk(i) && state[i * nq + q] === 0, lift);
      // the cut quads, as one strip of narrow columns (the others left out of it)
      const fu: number[] = [];
      for (let j = 0; j <= nf; j++) {
        const q = j < nf ? of[j] : nq - 1, d0 = prof[q][0], d1 = prof[q + 1][0];
        fu.push(j < nf ? u[q] + (u[q + 1] - u[q]) * (d1 > d0 ? (fine[j][0] - d0) / (d1 - d0) : 0) : u[nq]);
      }
      const cut = this.strip(rows, fine, (row, j) => [fu[j], v(row)], (i, j) => state[i * nq + of[j]] === 2 && !side[i * nq + of[j]] && keep[i * nf + j] === 1, lift);
      // the quads cut along the other road's edge: the part that stays, its corners at that edge and the quad's far side
      const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
      for (let i = 0; i < rows.length - 1; i++) for (let q = 0; q < nq; q++) {
        const o = side[i * nq + q];
        if (!o) continue;
        const base = pos.length / 3;
        for (const r of [0, 1]) {
          const row = rows[i + r], c = Math.cos(row.h), sn = Math.sin(row.h), e = edge[(i * nq + q) * 2 + r];
          for (const d of o === 1 ? [e, prof[q + 1][0]] : [prof[q][0], e]) {
            const t = prof[q + 1][0] > prof[q][0] ? (d - prof[q][0]) / (prof[q + 1][0] - prof[q][0]) : 0;
            const dy = prof[q][1] + (prof[q + 1][1] - prof[q][1]) * t;
            pos.push(row.x - c * d, row.y + (lift ? lift(i + r, dy) : dy), row.z + sn * d);
            uvs.push(u[q] + (u[q + 1] - u[q]) * t, v(row));
          }
        }
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
      let edged: THREE.BufferGeometry | null = null;
      if (idx.length) {
        edged = new THREE.BufferGeometry();
        edged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        edged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        edged.setIndex(idx); edged.computeVertexNormals();
      }
      const parts = [whole, cut, edged].filter(Boolean) as THREE.BufferGeometry[];
      return parts.length ? (parts.length > 1 ? mergeGeometries(parts)! : parts[0]) : null;
    };
    // The cut's sides. Where the surface is left out over a better-ranked road lower than it (by up to LEVEL), what stays
    // of it stood over that road with its edge open: from a seat or a chase camera the eye ran in under it, to the ground
    // under its deck (the CA-241 North 0.1 to 2.3 m over the CA-91 West where the 91's pavement reaches its lanes: dry
    // grass under it showed through as a yellow saw-tooth in the lanes, and the deck's soffit lay as grey steps beside the
    // car). Every edge between a cell that stays and one that goes, across the pavement and its shoulders as one, gets a
    // side down to the road under the cell that went.
    const cutSides = (all: ReturnType<typeof cells>, prof: [number, number][]) => {
      const { nq, nf, fine, of, state, keep, side: cutAlong, edge } = all;
      const pos: number[] = [], uv: number[] = [];
      const R = rows.length - 1;
      const lift = (q: number, d: number) => { const [d0, l0] = prof[q], [d1, l1] = prof[q + 1]; return d1 > d0 ? l0 + ((l1 - l0) * (d - d0)) / (d1 - d0) : l0; };
      // is quad q's surface at offset d, t of the way along row segment i?
      const keptIn = (i: number, q: number, d: number, t: number) => {
        const st = state[i * nq + q];
        if (st !== 2) return st === 0;
        const o = cutAlong[i * nq + q];
        if (o) { const e = edge[(i * nq + q) * 2] + (edge[(i * nq + q) * 2 + 1] - edge[(i * nq + q) * 2]) * t; return o === 1 ? d > e : d < e; }
        let j = 0; while (j < nf - 1 && (of[j] !== q || fine[j + 1][0] <= d)) j++;
        return keep[i * nf + j] === 1;
      };
      // the road under the part that went (the highest), at row r and offset d (a little into that part), or NaN
      const below = (r: number, s: number, d: number) => onRoadY(r, s, d, rows[r].y, 0.3, LEVEL + 1, true);
      // A side from a (top ta, foot ya) to b, in pieces no longer than SIDE_PIECE. A piece goes where either end of it
      // can't stand (sideFoot: in a carriageway's drawn travel lanes under clearance, where a wall is worse than the gap;
      // the I-5 North under ramp 800, a cut side 1.9 m up in its lanes, then a beam 2.01 m up when its foot was raised
      // over them) or doesn't close a gap down to another road's pavement (sideGround: a free wall on the ground, ramp
      // 961's on the CA-241 North's shoulder). These are the rules the suite's cut-edge check exempts an open edge by.
      // (the last point asked is kept: a piece's far end is the next piece's near end, asked again with the same foot)
      const last = [NaN, NaN, NaN, NaN], lastOk = [false];
      const stands = (x: number, z: number, t: number, y: number) => {
        if (x === last[0] && z === last[1] && t === last[2] && y === last[3]) return lastOk[0];
        last[0] = x; last[1] = z; last[2] = t; last[3] = y;
        return (lastOk[0] = !isNaN(this.sideFoot(x + ox, z + oz, t, y, p)) && this.sideGround(x + ox, z + oz, y, t, p));
      };
      // (foot(f): the road under the side f of the way along it, NaN where there's none; a piece with none under one end
      // takes the other's, and one with none under either goes)
      const quad = (ax: number, az: number, ta: number, bx: number, bz: number, tb: number, foot: (f: number) => number) => {
        const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / SIDE_PIECE));
        let pr = foot(0);
        for (let k = 0; k < n; k++) {
          const f0 = k / n, f1 = (k + 1) / n;
          const x0 = ax + (bx - ax) * f0, z0 = az + (bz - az) * f0, t0 = ta + (tb - ta) * f0;
          const x1 = ax + (bx - ax) * f1, z1 = az + (bz - az) * f1, t1 = ta + (tb - ta) * f1;
          const nr = foot(f1), ra = isNaN(pr) ? nr : pr, rb = isNaN(nr) ? pr : nr;
          pr = nr;
          if (isNaN(ra)) continue;
          const ya = Math.min(ra, t0), yb = Math.min(rb, t1);
          if (t0 - ya < 0.005 && t1 - yb < 0.005) continue;
          if (!stands(x0, z0, t0, ya) || !stands(x1, z1, t1, yb)) continue;
          const y0 = ya, y1 = yb;
          const u0 = (len * f0) / 2, u1 = (len * f1) / 2;
          pos.push(x0, t0, z0, x1, t1, z1, x0, y0, z0, x1, t1, z1, x1, y1, z1, x0, y0, z0);
          uv.push(u0, t0 / 2, u1, t1 / 2, u0, y0 / 2, u1, t1 / 2, u1, y1 / 2, u0, y0 / 2);
        }
      };
      // along the road, from row ra at da to row rb at db, into is toward the part that went
      const along = (ra: number, da: number, la: number, rb: number, db: number, lb: number, into: number) => {
        const A = rows[ra], B = rows[rb], ta = A.y + la, tb = B.y + lb;
        let ya = below(ra, A.s, da + into), yb = below(rb, B.s, db + into);
        if (isNaN(ya) && isNaN(yb)) return;
        if (isNaN(ya)) ya = yb; if (isNaN(yb)) yb = ya;
        ya = Math.min(ya, ta); yb = Math.min(yb, tb);
        if (ta - ya < 0.005 && tb - yb < 0.005) return;
        quad(A.x - Math.cos(A.h) * da, A.z + Math.sin(A.h) * da, ta, B.x - Math.cos(B.h) * db, B.z + Math.sin(B.h) * db, tb, (f) => ya + (yb - ya) * f);
      };
      for (let i = 0; i < R; i++) {
        // a quad cut along the other road's edge: one side, along that edge
        for (let q = 0; q < nq; q++) {
          const o = cutAlong[i * nq + q];
          if (!o) continue;
          const ea = edge[(i * nq + q) * 2], eb = edge[(i * nq + q) * 2 + 1];
          along(i, ea, lift(q, ea), i + 1, eb, lift(q, eb), -0.3 * o);
        }
        // between columns (and quads) side by side, where one stays and the other goes (the middle of a quad cut
        // along an edge has none)
        for (let j = 0; j + 1 < nf; j++) {
          const qa = of[j], qb = of[j + 1], d = fine[j + 1][0];
          if (qa === qb && cutAlong[i * nq + qa]) continue;
          const ka = keptIn(i, qa, d - 1e-3, 0.5), kb = keptIn(i, qb, d + 1e-3, 0.5);
          if (ka !== kb) along(i, d, fine[j + 1][1], i + 1, d, fine[j + 1][1], ka ? 0.3 : -0.3);
        }
      }
      // across the road at each row between two segments, where the surface stays on one side of it and not the other
      const cuts: number[] = [];
      for (let r = 1; r < R; r++) {
        const A = rows[r], c = Math.cos(A.h), sn = Math.sin(A.h);
        for (let q = 0; q < nq; q++) {
          if (state[(r - 1) * nq + q] === state[r * nq + q] && state[r * nq + q] !== 2) continue;
          cuts.length = 0;
          for (let j = 0; j <= nf; j++) if ((j < nf && of[j] === q) || (j > 0 && of[j - 1] === q)) cuts.push(fine[j][0]);
          for (const i of [r - 1, r]) if (cutAlong[i * nq + q]) cuts.push(edge[(i * nq + q) * 2 + (i === r ? 0 : 1)]);
          cuts.sort((x, y) => x - y);
          for (let k = 0; k + 1 < cuts.length; k++) {
            const d0 = cuts[k], d1 = cuts[k + 1];
            if (d1 - d0 < 1e-3) continue;
            const m = (d0 + d1) / 2, ka = keptIn(r - 1, q, m, 1), kb = keptIn(r, q, m, 0);
            if (ka === kb) continue;
            const ta = A.y + lift(q, d0), tb = A.y + lift(q, d1);
            // (the road under it found at each piece's ends, not once at the column's middle: a road over the part that
            // went, along part of the column only, left the rest open; ramp 800 at 828 m under the CA-55 South's ramp)
            // (and at the row itself where there's none 0.3 m into the part that went: that point fell in the outside corner
            // where two roads meet at a junction at an angle, past one's end and before the other's start; ramp 261 at
            // the Go To ramps 1054 and 149, leaving a gap 0.26 m deep open over 149's shoulder)
            const sb = ka ? Math.min(A.s + 0.3, rows[r + 1].s) : Math.max(A.s - 0.3, rows[r - 1].s);
            quad(A.x - c * d0, A.z + sn * d0, ta, A.x - c * d1, A.z + sn * d1, tb, (f) => { const d = d0 + (d1 - d0) * f, y = below(r, sb, d); return isNaN(y) ? below(r, A.s, d) : y; });
          }
        }
      }
      if (!pos.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return g;
    };

    // -------------------------------------------------------------- surfaces: lanes and shoulders
    const lanesProf: number[] = []; for (let i = 0; i <= p.lanes; i++) lanesProf.push(p.edgeL + LANE_W * i);
    const vOff = (s0 / LANE_W) % 1000;
    const vRow = (row: Row, scale: number) => vOff * (LANE_W / scale) + (row.s - s0) / scale;
    // the interstates and state routes are concrete slabs; the toll roads and every ramp are asphalt
    const pcc = p.main && !TOLL.has(p.route ?? '');
    // the pavement and its shoulders as one, cut once (the lanes and the shoulders take their parts of it, and the cut's
    // sides close its edges)
    const across: [number, number][] = [[p.paveL - 0.4, -0.05], [p.paveL, 0], ...lanesProf.map((d) => [d, 0] as [number, number]), [p.paveR, 0], [p.paveR + 0.4, -0.05]];
    const all = outranked ? cells(across, () => true, false) : null, nl = p.lanes;
    const lanes = surface(lanesProf.map((d) => [d, 0]), lanesProf.map((_d, j) => j), (row) => vRow(row, pcc ? T.SLAB : LANE_W), undefined, false, undefined, undefined, all ? part(all, 2, 2 + nl) : undefined);
    if (lanes) own(new THREE.Mesh(lanes, pcc ? this.m.pcc : this.m.asphalt));
    const shL = surface([[p.paveL - 0.4, -0.05], [p.paveL, 0], [p.edgeL, 0]], [0, 0.9, 1.8], (row) => vRow(row, 3), undefined, false, undefined, undefined, all ? part(all, 0, 2) : undefined);
    const shR = surface([[lanesProf[nl], 0], [p.paveR, 0], [p.paveR + 0.4, -0.05]], [0, 1.1, 2.2], (row) => vRow(row, 3), undefined, false, undefined, undefined, all ? part(all, 2 + nl, 4 + nl) : undefined);
    const sh = [shL, shR].filter(Boolean) as THREE.BufferGeometry[];
    if (sh.length) own(new THREE.Mesh(mergeGeometries(sh)!, this.m.shoulder));
    // (only where something was cut)
    const sides = all && all.state.some((v) => v !== 0) ? cutSides(all, across) : null;
    if (sides) { const mesh = own(new THREE.Mesh(sides, this.m.under)); mesh.userData.cutSide = true; }
    // is this road's surface at (s, d), or did the cut leave it out?
    const kept = (s: number, d: number) => {
      if (!all) return true;
      const { nq, nf, fine, state, keep, side, edge } = all, R = rows.length - 1;
      if (d < across[0][0] || d > across[nq][0]) return true;
      let i = Math.min(R - 1, Math.max(0, Math.floor((s - s0) / STEP)));
      while (i > 0 && rows[i].s > s) i--;
      while (i < R - 1 && rows[i + 1].s < s) i++;
      let q = 0; while (q < nq - 1 && across[q + 1][0] <= d) q++;
      const st = state[i * nq + q];
      if (st !== 2) return st === 0;
      const o = side[i * nq + q];
      if (o) {
        const t = (s - rows[i].s) / (rows[i + 1].s - rows[i].s || 1), e = edge[(i * nq + q) * 2] + (edge[(i * nq + q) * 2 + 1] - edge[(i * nq + q) * 2]) * t;
        return o === 1 ? d > e : d < e;
      }
      let j = 0; while (j < nf - 1 && fine[j + 1][0] <= d) j++;
      return keep[i * nf + j] === 1;
    };

    // -------------------------------------------------------------- paint
    // only on what the cut left of the surface (it went or stayed by its own test, at its middle: lines lay over the
    // other road where the surface under them had gone)
    const paint = this.markings(p, s0, s1, ox, oz, kept);
    if (paint) own(new THREE.Mesh(paint, this.m.paint), true);

    // -------------------------------------------------------------- barriers: Jersey, or a block sound wall in town
    const i0 = Math.round(s0 / STEP);
    for (const side of ['L', 'R'] as const) {
      const runs: Row[][] = [];
      let cur: Row[] | null = null;
      // (not where it stands over a better-ranked carriageway's lanes under clearance: cut back with the surface there)
      const wd = side === 'L' ? p.wallL - 0.3 : p.wallR + 0.3;
      rows.forEach((row, ri) => {
        const idx = Math.min(p.n - 1, i0 + ri);
        if (net.hasWall(p, idx, side) && !bandOnRow(Math.min(ri, rows.length - 2), row.s, wd, row.y, 0.35)) { if (!cur) runs.push((cur = [])); cur.push(row); } else cur = null;
      });
      for (const run of runs) {
        if (run.length < 2) continue;
        const sound = side === 'R' && p.main && this.urban(run[0].ax, run[0].az) && soundWall(run[0].ax, run[0].az);
        const w = side === 'L' ? p.wallL : p.wallR, sg = side === 'L' ? -1 : 1;
        // a sound wall gives way to a Jersey barrier wherever another road passes over it lower than its top: it stood up
        // through that road's deck (the 91 West's wall through the 241 North coming down to join it)
        // (freeway pass 4: a road up to 6.4 m over it, not 5.5: a deck is 1.5 m deep at the wall's line, outside the
        // lanes it is thinned over, so a road 5.5 to 6.2 m up still hung its soffit into the wall's 4.7 m top: the I-405
        // North's wall started inside the deck of a road 5.7 m over it, the wall camera's thick slab end. 135 wall rows
        // over the network had a road 5.5 to 6.4 m over them, against 83 under 5.5. Street bridges, not roads, never
        // come lower than 4.8 m over a wall's foot with their girders, so they need no test.)
        const under = (row: Row) => { if (!crowded) return false; const a = p.at(row.s, w + 0.3 * sg); return !!net.pavedAt(a.x, a.z, row.y + 0.9, row.y + 6.4, p, 0.3); };
        // and its back, 1.4 m down, is cut to 0.35 m where it's over another road less than CLEAR plus that below: it hung
        // into the lanes of a road 2.5 to 4 m under this one's edge (left with no barrier at all, that edge was an open
        // drop), and under clearance over one 4.5 to 5.9 m under it
        // (looked at every 4th row, 8 m, and cut short between two looks if either is over a road)
        const overAt = (row: Row) => { const a = p.at(row.s, w + 0.6 * sg); return !!net.pavedAt(a.x, a.z, row.y - CLEAR - 1.4, row.y - 0.3, p, 0.3); };
        const over = new Uint8Array(run.length), last = run.length - 1;
        if (crowded) {
          const look = new Uint8Array(run.length);
          for (let i = 0; i <= last; i += 4) look[i] = overAt(run[i]) ? 1 : 0;
          if (last % 4) look[last] = overAt(run[last]) ? 1 : 0;
          for (let i = 0; i <= last; i++) { const a = i - (i % 4), b = Math.min(last, a + 4); over[i] = i === a ? look[a] : look[a] | look[b]; }
        }
        // pieces of the run: 0 a Jersey, 1 a sound wall, 2 a Jersey with its back cut short
        const kind = (ri: number) => (over[ri] ? 2 : sound && !under(run[ri]) && !bowlView(run[ri].ax, run[ri].az) ? 1 : 0);
        const pieces: [Row[], number][] = [];
        let cur: Row[] = [], k = kind(0);
        for (let ri = 0; ri < run.length; ri++) {
          const row = run[ri], t = kind(ri);
          if (t !== k && cur.length) { pieces.push([cur, k]); cur = [cur[cur.length - 1]]; k = t; }
          cur.push(row);
        }
        pieces.push([cur, k]);
        for (const [rowsOf, kd] of pieces) {
          if (rowsOf.length < 2) continue;
          const tall = kd === 1, back = kd === 2 ? -0.35 : -1.4;
          const prof: [number, number][] = tall
            ? [[w, 0], [w, 4.6], [w + 0.3 * sg, 4.7], [w + 0.6 * sg, 4.6], [w + 0.6 * sg, back]]
            : [[w, 0], [w + 0.05 * sg, 0.08], [w + 0.2 * sg, 0.33], [w + 0.35 * sg, 0.82], [w + 0.53 * sg, 0.82], [w + 0.6 * sg, back]];
          const pr = side === 'L' ? prof.slice().reverse() : prof;
          // its back no lower than clearance over a carriageway's travel lanes (CLEAR): a Jersey's back cut to 0.35 m
          // hung to 4.45 m over the CA-91 East's lanes from the CA-91 West's edge 4.8 m over them
          const bd = rowsOf.map((row) => (crowded && clearUnder(rowIdx.get(row)!) ? Math.min(-back, Math.max(DECK_EDGE, headroom(row.s, w + 0.6 * sg, row.y))) : -back));
          // (clean edges) and down to the ground behind it, as a retaining wall: the ground's grid is 12 m (40 m far off),
          // so where it falls away from the road's edge (a lower carriageway or ramp alongside takes the ground between
          // them, a hillside) the back's 1.4 m didn't reach it, and from the lower road the barrier hung in the sky with
          // the sky under it (the road's surface isn't drawn from below): 80 km of edges, 40 km on the carriageways.
          // Looked at every 4th row (8 m), each row taking the deeper of the looks either side.
          let stripRows = rowsOf;
          {
            const ends: [number, number, number][] = [];
            const last = rowsOf.length - 1, look = new Float32Array(rowsOf.length);
            if (kd !== 2) {
              for (let i = 0; i <= last; i += 4) look[i] = fillDepth(rowsOf[i], w + 0.6 * sg, sg);
              if (last % 4) look[last] = fillDepth(rowsOf[last], w + 0.6 * sg, sg);
            }
            for (let i = 0; i <= last; i++) {
              if (bd[i] < -back) continue; // thinned for headroom
              const a = i - (i % 4), b = Math.min(last, a + 4);
              // A blocked look or a cut-back Jersey can have its neighbours
              // clear. Check the actual row before leaving a short back.
              const refine = !look[a] || !look[b];
              const f = refine ? fillDepth(rowsOf[i], w + 0.6 * sg, sg, bd[i])
                : i === a ? look[a] : Math.max(look[a], look[b]);
              if (refine) bd[i] = Math.min(bd[i], returnDepth);
              if (f <= bd[i]) continue;
              if (refine && room < STEP) ends.push([i, room, bd[i]]);
              bd[i] = f;
            }
            // A crossing can be closer than one 2 m strip segment. Return
            // the back to its shallow profile before it reaches the other
            // pavement. The face follows the same line as the collision wall.
            if (ends.length) {
              const depth = bd.slice();
              stripRows = rowsOf.slice();
              for (let k = ends.length - 1; k >= 0; k--) {
                const [i, safe, shallow] = ends[k], row = rowsOf[i];
                for (const sign of [1, -1]) {
                  const next = rowsOf[i + sign];
                  if (!next || depth[i + sign] > FILL_MIN || Math.abs(next.s - row.s) <= safe) continue;
                  const t = Math.min(0.95, safe / Math.abs(next.s - row.s));
                  const lerp = (a: number, b: number) => a + (b - a) * t;
                  const at = sign > 0 ? i + 1 : i;
                  stripRows.splice(at, 0, {
                    x: lerp(row.x, next.x), y: lerp(row.y, next.y), z: lerp(row.z, next.z),
                    ax: lerp(row.ax, next.ax), az: lerp(row.az, next.az), s: lerp(row.s, next.s),
                    h: row.h + Math.atan2(Math.sin(next.h - row.h), Math.cos(next.h - row.h)) * t,
                  });
                  bd.splice(at, 0, shallow);
                }
              }
            }
          }
          // (the textures run up the face by its height: the wall's whole 4.6 m, the barrier's 0.82 m; the back takes the top's)
          const tile = tall ? T.WALL_TILE : T.JERSEY_TILE, hTop = tall ? 4.6 : 0.82, vOff = (s0 / tile) % (WALL_WRAP / tile);
          let g = this.strip(stripRows, pr, (row, j) => [clamp(pr[j][1] / hTop, 0, 1) * 0.98 + 0.01, vOff + (row.s - s0) / tile], undefined, (i, dy) => (dy === back ? -bd[i] : dy));
          // (freeway pass 4) a sound wall's ends closed: the strip was open there, and where a wall gave way to a Jersey
          // (under a road) or its run ended, its end stood as a hollow shell, the face and the back 0.6 m apart down to
          // its foot (the wall material is two-sided). Each end a block-faced cap across its profile.
          if (g && tall) {
            const caps: number[] = [], cuv: number[] = [], cidx: number[] = [];
            for (const i of [0, stripRows.length - 1]) {
              const row = stripRows[i], c = Math.cos(row.h), sn = Math.sin(row.h), base = caps.length / 3;
              pr.forEach(([d, dy]) => {
                const y = dy === back ? -bd[i] : dy;
                caps.push(row.x - c * d, row.y + y, row.z + sn * d);
                cuv.push(clamp(y / hTop, 0, 1) * 0.98 + 0.01, vOff + (row.s - s0) / tile + Math.abs(d - w) / tile);
              });
              for (let j = 1; j + 1 < pr.length; j++) cidx.push(base, base + j, base + j + 1);
            }
            const cap = new THREE.BufferGeometry();
            cap.setAttribute('position', new THREE.Float32BufferAttribute(caps, 3));
            cap.setAttribute('uv', new THREE.Float32BufferAttribute(cuv, 2));
            cap.setIndex(cidx); cap.computeVertexNormals();
            g = mergeGeometries([g, cap])!;
          }
          if (g) { const mesh = own(new THREE.Mesh(g, tall ? this.m.wall : this.m.jersey)); mesh.castShadow = true; }
        }
      }
    }

    // -------------------------------------------------------------- bridges: deck underside and columns
    const lifted = rows.map((r) => r.y - net.ground(r.ax, r.az));
    if (lifted.some((v) => v > 2.5)) {
      // the deck's sides and soffit, between rows that are both lifted (one strip across a dip joined the rows either
      // side of it), and only under this road's own surface. The soffit is cut like the lanes: where a better-ranked road
      // takes this one's place, it goes with the surface above it (a ramp climbing along the top of the I-5 North had its
      // surface left out over the freeway's lanes but kept its soffit, a slab of concrete lying a few centimetres over
      // them). A side goes where the edge above it has gone, and where it stands on another road (a ramp leaving or
      // joining at the same height): it came up through that road's lanes as a kerb of concrete a few centimetres high.
      // Both go over a road less than GIVE_WAY below (a freeway ending in another passing under its edge), where they'd
      // hang into its lanes. Over a carriageway's travel lanes the deck is thinned (to DECK_MIN) so its underside clears
      // them by CLEAR: 1.5 m deep, a flyover 4.5 to 6 m over a freeway hung its soffit 3 to 4.5 m over the lanes (the
      // connectors at the 405/55 and the 5/405, the I-405 North over the I-5 South). Each row takes the thinnest any
      // carriageway under it (or under the rows either side, as the soffit runs straight between rows) needs.
      const deckRow = (i: number) => lifted[i] > 2.0 && lifted[i + 1] > 2.0;
      const want = new Float32Array(rows.length).fill(1.5), depth = new Float32Array(rows.length);
      if (crowded) rows.forEach((row, i) => {
        // (only the rows a drawn deck uses, where a carriageway may be under: a row's corner is drawn where it's lifted
        // over 2 m, and takes the thinnest of the rows either side)
        if (!(lifted[i] > 2.0 || (i > 0 && lifted[i - 1] > 2.0) || (i + 1 < rows.length && lifted[i + 1] > 2.0)) || !clearUnder(i)) return;
        for (const h of net.near(row.ax, row.az, Math.max(p.wallR, -p.wallL) + 1.5, DECK_HITS)) {
          const q = h.path;
          if (q === p || !q.lanesClear) continue;
          // (every 0.5 m across, and 1.5 m past those lanes and 1 m past its shoulders: the soffit runs straight between
          // rows, and a deck crossing a carriageway at an angle reaches its lanes between two rows' looks; the CA-22
          // West's over the I-5 South hung 4.46 m over its right lane, and the bridges just north of it 3.5 to 4.5 m
          // over its right shoulder)
          for (let d = p.wallL - 0.6; d <= p.wallR + 0.61; d += 0.5) {
            const a = p.at(row.s, Math.min(d, p.wallR + 0.6), AT), pr = q.project(a.x, a.z, h.s, PRS);
            if (pr.s < 0 || pr.s > q.len || pr.d < Math.min(q.edgeL - SIDE_CLEAR - 1.5, q.paveL - 1) || pr.d > Math.max(q.edgeR + SIDE_CLEAR + 1.5, q.paveR + 1)) continue;
            const g = row.y - q.height(pr.s);
            // (to DECK_MIN, or thinner where the surface is under CLEAR_TOP over them: a row next to where the surface
            // is cut back off them, its quad to the row before running down to 4.3 m over the lanes, hung a deck 0.4 m
            // deep to 4.28 m over them; ramp 800 over the I-5 North's left lane)
            if (g > 0.05) want[i] = Math.min(want[i], Math.max(g >= CLEAR_TOP ? DECK_MIN : DECK_EDGE, g - CLEAR - 0.02));
          }
        }
      });
      for (let i = 0; i < rows.length; i++) depth[i] = Math.min(want[i], want[Math.max(0, i - 1)], want[Math.min(rows.length - 1, i + 1)]);
      const deep = (i: number, dy: number) => (dy <= -1.49 ? -depth[i] : dy);
      const prof: [number, number][] = [[p.wallR + 0.6, -0.05], [p.wallR + 0.6, -1.5], [p.wallL - 0.6, -1.5], [p.wallL - 0.6, -0.05]];
      const side = (i: number, j: number) => {
        if (j === 1 || !deckRow(i)) return false;
        const s = (rows[i].s + rows[i + 1].s) / 2;
        if (coveredOnRow(i, s, j === 0 ? p.paveR : p.paveL, rows[i].y, 0)) return false;
        // (and with the surface, where it's cut back off a carriageway's lanes)
        if (bandOnRow(i, s, j === 0 ? p.wallR + 0.6 : p.wallL - 0.6, rows[i].y, SIDE_CLEAR + 0.3)) return false;
        if (!crowded) return true;
        const a = p.at(s, j === 0 ? p.wallR + 0.6 : p.wallL - 0.6);
        return !net.pavedAt(a.x, a.z, a.y - GIVE_WAY, a.y + 0.3, p, 0.3);
      };
      const deckAcross = [p.wallL - 0.6, p.paveL, ...lanesProf, p.paveR, p.wallR + 0.6];
      const deck = [this.strip(rows, prof, (row, j) => [j * 2, (row.s - s0) / 4], side, deep),
        surface(deckAcross.map((d) => [d, -1.5]), deckAcross.map((d) => (d - deckAcross[0]) / 8), (row) => (row.s - s0) / 4, deckRow, true, all ? kept : undefined, deep)].filter(Boolean) as THREE.BufferGeometry[];
      if (deck.length) { const mesh = own(new THREE.Mesh(deck.length > 1 ? mergeGeometries(deck)! : deck[0], this.m.under)); mesh.castShadow = true; }
      const cols: THREE.BufferGeometry[] = [];
      const spacing = 32;
      for (let s = Math.ceil(s0 / spacing) * spacing; s < s1; s += spacing) {
        const pt = p.sample(s), gnd = net.ground(pt.x, pt.z), hgt = pt.y - 1.5 - gnd;
        if (hgt < 3) continue;
        const ds = p.main ? [p.edgeL + 2, p.edgeR - 2] : [0];
        for (const d of ds) {
          const a = p.at(s, d);
          // don't stand a column in another road: any road anywhere under this deck (it only looked for one at ground level,
          // so one under the deck but above the ground got a column through its lanes, and one in a cut below the 60 m
          // ground grid got a column stub hanging into its lanes)
          if (net.pavedAt(a.x, a.z, -1e4, pt.y - 1.5, p, 1.5)) continue;
          const c = new THREE.CylinderGeometry(p.main ? 0.85 : 0.75, p.main ? 0.95 : 0.85, hgt + 2, 12);
          c.translate(a.x - ox, gnd - 2 + (hgt + 2) / 2, a.z - oz); cols.push(c);
          const cap = new THREE.BoxGeometry(p.main ? 3.2 : 2.4, 1.0, 1.6); cap.rotateY(pt.h); cap.translate(a.x - ox, pt.y - 2.0, a.z - oz); cols.push(cap);
        }
      }
      if (cols.length) { const mesh = own(new THREE.Mesh(mergeGeometries(cols)!, P.mats.concrete())); mesh.castShadow = true; }
    }

    // -------------------------------------------------------------- light standards on the outside, every 66 m
    let lamps: number[] | undefined, lampStations: number[] | undefined;
    if (p.main) {
      const poles: THREE.Matrix4[] = [];
      for (let s = Math.ceil(s0 / 66) * 66; s < s1; s += 66) {
        const idx = Math.min(p.n - 1, Math.round(s / STEP));
        if (!net.hasWall(p, idx, 'R')) continue;
        const a = p.at(s, p.wallR + 0.9);
        // not on another road (a ramp alongside, below or rising past): the pole would stand in its lanes
        if (net.pavedAt(a.x, a.z, a.y - 2.5, a.y + 12.5, p, 0.4)) continue;
        poles.push(new THREE.Matrix4().compose(new THREE.Vector3(a.x - ox, a.y + 0.6, a.z - oz), new THREE.Quaternion().setFromAxisAngle(UP, a.h), ONE3));
        // (its pool: on the road under the lamp's head, 3.45 m in from the pole)
        // (and along the road's grade, so a pool 22 m long lies on a climbing road instead of cutting into it; `side`
        // is which way the lanes are in the pole's own frame, so the pool is thrown onto them and not behind the wall)
        const b = p.at(s, p.wallR + 0.9 - 3.45, LAMP_AT), bx = b.x, by = b.y, bz = b.z;
        const side = Math.sign((bx - a.x) * Math.cos(a.h) - (bz - a.z) * Math.sin(a.h)) || 1;
        const f0 = p.at(Math.max(0, s - 8), p.wallR - 2.55, LAMP_AT), fx = f0.x, fy = f0.y, fz = f0.z, f1 = p.at(Math.min(p.len, s + 8), p.wallR - 2.55, LAMP_AT);
        const along = Math.sign((f1.x - fx) * Math.sin(a.h) + (f1.z - fz) * Math.cos(a.h)) || 1;
        const pitch = -along * Math.atan2(f1.y - fy, Math.hypot(f1.x - fx, f1.z - fz) || 1);
        (lamps ??= []).push(bx, by + 0.03, bz, a.h, pitch, side);
        // Projected pole shadows follow the grade even with adaptive AO off.
        if (this.q.post) (lampStations ??= []).push(s);
      }
      if (poles.length) {
        const im = new THREE.InstancedMesh(P.lightPoleSingle(), P.mats.poleMetal(), poles.length);
        poles.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.computeBoundingSphere(); group.add(im);
        const hd = new THREE.InstancedMesh(P.lampHeadSingle(), P.mats.lampHead(), poles.length);
        poles.forEach((m, i) => hd.setMatrixAt(i, m)); hd.computeBoundingSphere(); group.add(hd);
      }
    }

    // -------------------------------------------------------------- guide signs ahead of each exit
    for (const sg of this.signsBy.get(p.id) ?? []) {
      for (let i = 0; i < GANTRY_AHEAD.length; i++) {
        const s = sg.s - GANTRY_AHEAD[i], sub = i === 0 ? '1/2 MILE' : sg.side === 'R' ? 'EXIT ONLY' : 'LEFT EXIT';
        if (s < s0 || s >= s1 || s < GANTRY_MIN_S) continue;
        const at = this.gantryAt(sg, i);
        if (at) this.gantry(group, p, at.s, at.left, at.right, ox, oz, sg, sub);
      }
    }

    // The closing wall also retains the ground at a cut start. The terrain falls away
    // between its 12 m samples here just as it does at the barrier alongside. Survey
    // the full width, including the box's 60 cm thickness and any returning loop.
    const closeFoot = (s: number, d0: number, d1: number) => {
      const n = Math.max(1, Math.ceil(d1 - d0));
      let clear = true;
      for (let j = 0; j <= n; j++) {
        const a = p.at(s, d0 + (d1 - d0) * j / n, AT);
        const hits = net.near(a.x, a.z, 2, FILL_HITS);
        includeReturn(hits, s, a.x, a.y, a.z);
        for (const h of hits) {
          const q = h.path;
          if (q === p && Math.abs(h.s - s) < 60) continue;
          if (h.s < -1.2 || h.s > q.len + 1.2 || h.d < q.paveL - 1.2 || h.d > q.paveR + 1.2) continue;
          const gap = a.y - q.height(clamp(h.s, 0, q.len));
          if (gap >= 0.3 && gap <= 9) return 0.05;
          if (gap > 0 && gap < 8.5 + CLEAR + 0.2) clear = false;
        }
      }
      if (s !== 0 || !clear) return FILL_MIN;
      return Math.min(8.5, Math.max(FILL_MIN, fillDepth(rows[0], d0, -1), fillDepth(rows[0], d1, 1)));
    };
    // -------------------------------------------------------------- a crash cushion where a road just stops
    const span = s1 >= p.end - 0.1 ? net.endSpan(p) : null;
    const loop = s1 >= p.end - 0.1 ? freewayReturn(net,p) : null;
    let returnMesh: THREE.Mesh | undefined;
    if(loop) {
      returnMesh=own(new THREE.Mesh(returnGeometry(net,loop,ox,oz),this.m.loop)) as THREE.Mesh;
      returnMesh.userData.returnLane=p.id;
      returnMesh.castShadow=true;
      returnMesh.visible=!net.streetExitOpen?.(p);
    }
    if (span) {
      // across the part of the end that isn't on another road
      const e = p.at(p.end - 1.5, (span.a + span.b) / 2);
      if(!loop){
        const g = new THREE.BoxGeometry(span.b - span.a + 0.8, 1.1, 3); g.rotateY(e.h); g.translate(e.x - ox, e.y + 0.55, e.z - oz);
        own(new THREE.Mesh(g, this.m.cushion)).castShadow = true;
      }
      // (clean edges) and a concrete wall across behind it, a little taller, its foot in the ground: the road is closed
      // off, where the pavement just stopped in a straight chop behind a yellow block
      const ft = closeFoot(p.end, span.a - 0.4, span.b + 0.4);
      const w = new THREE.BoxGeometry(span.b - span.a + 0.8, CLOSE_H + ft, 0.6), c = p.at(p.end, (span.a + span.b) / 2);
      w.rotateY(e.h); w.translate(c.x - ox, c.y + (CLOSE_H - ft) / 2, c.z - oz);
      const mesh = own(new THREE.Mesh(w, this.m.jersey)); mesh.castShadow = true; mesh.userData.closure = 'end';
    }
    // (clean edges) and where a road starts from nothing (the map's edge, a street's on-ramp: no road carries on into
    // it), the same wall across its start between its barriers, unless another road is there
    if (s0 === 0 && !p.prev && !p.inc.some((j) => j.s < 1)) {
      const e = p.at(0, 0), fx = Math.sin(e.h), fz = Math.cos(e.h), mid = (p.wallL + p.wallR) / 2;
      let clear = true;
      for (const d of [p.wallL - 0.3, p.paveL, mid, p.paveR, p.wallR + 0.3]) { const a = p.at(0, d, AT); if (net.covered(a.x - fx * 0.3, a.z - fz * 0.3, a.y, p, 0.6, false, LEVEL)) clear = false; }
      if (clear) {
        const ft = closeFoot(0, p.wallL - 0.6, p.wallR + 0.6);
        const w = new THREE.BoxGeometry(p.wallR - p.wallL + 1.2, CLOSE_H + ft, 0.6), c = p.at(0, mid);
        w.rotateY(e.h); w.translate(c.x - fx * 0.3 - ox, c.y + (CLOSE_H - ft) / 2, c.z - fz * 0.3 - oz);
        const mesh = own(new THREE.Mesh(w, this.m.jersey)); mesh.castShadow = true; mesh.userData.closure = 'start';
      }
    }
    // and a carriageway that starts wider than the road feeding it (the I-5 North's five lanes from a one-lane ramp, the
    // CA-91 West from the CA-241's two): the wall across each part of its start that no road runs into, a lane or more wide
    if (s0 === 0 && p.main) {
      const e = p.at(0, 0), fx = Math.sin(e.h), fz = Math.cos(e.h), d0 = p.wallL - 0.6, d1 = p.wallR + 0.6, n = Math.ceil((d1 - d0) / 0.5);
      let from = NaN;
      for (let k = 0; k <= n + 1; k++) {
        const d = d0 + ((d1 - d0) * k) / n, a = k <= n ? p.at(0, d, AT) : null;
        const clear = !!a && !net.pavedAt(a.x - fx * 0.4, a.z - fz * 0.4, a.y - LEVEL, a.y + LEVEL, p, 0.5);
        if (clear && isNaN(from)) from = d;
        if (!clear && !isNaN(from)) {
          const to = d0 + ((d1 - d0) * (k - 1)) / n;
          if (to - from >= LANE_W) {
            // At an exposed bridge start (CA-91 West), the closing wall doubles as the abutment.
            // Only extend a full-width wall, within closeFoot's 9 m clearance survey.
            let ft = closeFoot(0, from, to), thickness = 0.6;
            if (ft === FILL_MIN && from === d0 && k === n + 1 && e.y - net.ground(e.x, e.z) > 4.5 &&
                net.near(e.x, e.z, W + 4).every(h => h.path === p)) {
              thickness = 4; // enclose the projecting pier caps at s = 0
              for (let j = 0; j <= n; j++) {
                const a = p.at(0, from + (to - from) * j / n, AT);
                ft = Math.max(ft, Math.min(8.5, a.y - net.ground(a.x, a.z) + 2));
              }
            }
            const w = new THREE.BoxGeometry(to - from, CLOSE_H + ft, thickness), c = p.at(0, (from + to) / 2);
            w.rotateY(e.h); w.translate(c.x - fx * thickness / 2 - ox, c.y + (CLOSE_H - ft) / 2, c.z - fz * thickness / 2 - oz);
            const mesh = own(new THREE.Mesh(w, this.m.jersey)); mesh.castShadow = true; mesh.userData.closure = 'start';
          }
          from = NaN;
        }
      }
    }
    // and where it was cut back off another road's lanes (Network.trimEnds), up in the air, a wall across its end from a
    // parapet's height (0.9 m) down to the ground, the deck's width: its end closed, not a slab stopping in mid-air (unless
    // another road's pavement is under it, where a wall would stand in that road)
    if (p.end < p.len - 0.01 && s1 >= p.end - 0.1) {
      const e = p.at(p.end, 0), w = p.wallR - p.wallL + 1.2, mid = (p.wallL + p.wallR) / 2;
      let foot = Infinity, blocked = false;
      for (const d of [p.wallL - 0.6, mid, p.wallR + 0.6]) {
        const a = p.at(p.end + 0.3, d), gy = net.ground(a.x, a.z);
        foot = Math.min(foot, gy - 0.3);
        if (net.pavedAt(a.x, a.z, gy - 1, a.y - 0.5, p, 0.3)) blocked = true;
      }
      if (!blocked && e.y - foot > 0.6) {
        const top = e.y + 0.9, c = p.at(p.end + 0.3, mid);
        const g = new THREE.BoxGeometry(w, top - foot, 0.6); g.rotateY(e.h); g.translate(c.x - ox, (top + foot) / 2, c.z - oz);
        const mesh = own(new THREE.Mesh(g, this.m.under)); mesh.castShadow = true; mesh.userData.endWall = true;
      }
    }

    this.group.add(group);
    return { desc, group, ox, oz, lamps, lampStations, returnMesh };
  }

  // a run of quads across the road, rows along it; keep(i, j) can drop a quad, and lift(i, dy) move a point's height off
  // the row's (row i, the profile's dy) where the profile's dy isn't the same on every row
  private strip(rows: Row[], profile: [number, number][], uv: (row: Row, j: number, acc: number) => [number, number], keep?: (i: number, j: number) => boolean, lift?: (i: number, dy: number) => number) {
    const cols = profile.length;
    if (rows.length < 2 || cols < 2) return null;
    const pos = new Float32Array(rows.length * cols * 3), uvs = new Float32Array(rows.length * cols * 2), idx: number[] = [];
    rows.forEach((row, i) => {
      const c = Math.cos(row.h), sn = Math.sin(row.h);
      let acc = 0;
      for (let j = 0; j < cols; j++) {
        const [d, dy] = profile[j];
        if (j > 0) acc += Math.hypot(d - profile[j - 1][0], dy - profile[j - 1][1]);
        const o = (i * cols + j) * 3;
        pos[o] = row.x - c * d; pos[o + 1] = row.y + (lift ? lift(i, dy) : dy); pos[o + 2] = row.z + sn * d;
        const [u, v] = uv(row, j, acc); uvs[(i * cols + j) * 2] = u; uvs[(i * cols + j) * 2 + 1] = v;
      }
    });
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < cols - 1; j++) {
      if (keep && !keep(i, j)) continue;
      const a = i * cols + j, b = a + 1, c2 = a + cols, d2 = c2 + 1;
      idx.push(a, b, c2, b, d2, c2);
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  // dashed lane lines, a yellow line on the left edge, a white one on the right, raised reflectors in the gaps
  private markings(p: Path, s0: number, s1: number, ox: number, oz: number, kept: (s: number, d: number) => boolean) {
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const white = [0.93, 0.93, 0.9], yellow = [0.95, 0.74, 0.12];
    const quad = (sa: number, sb: number, d: number, w: number, c: number[], lift = 0.015) => {
      const a = p.at(sa, d), ax = a.x, ay = a.y, az = a.z, ah = a.h;
      const e = Math.min(0.01, (sb - sa) / 4);
      if (!(kept(sa + e, d - w / 2) && kept(sa + e, d + w / 2) && kept(sb - e, d - w / 2) && kept(sb - e, d + w / 2))) return;
      const b = p.at(sb, d);
      const base = pos.length / 3;
      for (const [x, y, z, h] of [[ax, ay, az, ah], [b.x, b.y, b.z, b.h]]) for (const e of [-w / 2, w / 2]) {
        pos.push(x - Math.cos(h) * e - ox, y + lift, z + Math.sin(h) * e - oz); col.push(c[0], c[1], c[2]);
      }
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    };
    for (let s = s0; s < s1 - 1e-6; s += STEP) {
      const e = Math.min(s + STEP, s1);
      // (freeway pass 1: the edge lines 18 and 20 cm wide, were 12 and 15: they read from the chase camera now)
      quad(s, e, p.edgeL - 0.14, 0.18, yellow);
      quad(s, e, p.edgeR + 0.13, 0.2, white);
    }
    for (let L = 1; L < p.lanes; L++) {
      const d = p.edgeL + LANE_W * L;
      for (let st = Math.floor(s0 / PERIOD) * PERIOD; st < s1; st += PERIOD) {
        // California lane lines as Caltrans stripes them now: a painted 3.66 m dash every 14.63 m (the four Botts' dots
        // they replace were 11 cm each: from the chase camera a lane line was four specks), a reflector in each gap.
        // A dash is cut where the chunk ends; the next chunk paints the rest.
        const da = Math.max(st, s0), db = Math.min(st + DASH, s1);
        if (db - da > 0.25) quad(da, db, d, 0.13, white, 0.016);
        const m = st + DASH + GAP / 2;
        if (m >= s0 && m < s1) quad(m - 0.05, m + 0.05, d, 0.1, [1.2, 1.2, 1.1], 0.03);
      }
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  // Where a sign bridge for the exit at `exit` stands, from s or as near it as there's room (10 m steps, up to 120 m
  // either way, earlier first, never within 60 m of the exit): s and its posts' offsets, or null. Each post stands just
  // outside its barrier, unless that's on another road (the ramp alongside, the other carriageway across a narrow
  // median): then it moves out past that road, up to 40 m, and the truss spans it, as a real sign bridge does (it stood
  // in the ramp's lanes). And no road may pass through the truss or the panels, from 2.5 m up to the top of the signs
  // (the CA-73 crossing 7 m over the 5 and the 405 went straight through two of them), nor a road's deck hanging into
  // them, nor a street bridge's. Twelve of the 827 had no room where they were and were left out, and 16 more stood
  // with their panels through a street bridge's deck (Main Street over the I-5, Anaheim Boulevard over the 91, ...); each
  // of the 28 moves 10 to 70 m to the nearest spot with room.
  // the gantry GANTRY_AHEAD[i] before the sign's exit, where gantrySpot puts it (or null: no room), worked out once per
  // sign: the chunk that draws it and the Thrust Hop's clearance check (Game.structureOver) both ask here
  private gantries = new Map<Sign, ({ s: number; left: number; right: number } | null)[]>();
  gantryAt(sg: Sign, i: number) {
    let list = this.gantries.get(sg);
    if (!list) this.gantries.set(sg, (list = []));
    if (list[i] === undefined) list[i] = this.gantrySpot(sg.path, sg.s - GANTRY_AHEAD[i], sg.s);
    return list[i];
  }

  gantrySpot(p: Path, s: number, exit: number) {
    const net = this.net, H = GANTRY_H;
    for (let k = 0; k <= 24; k++) {
      const t = s + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 10;
      if (t < 30 || t > exit - 60 || t > p.len - 10) continue;
      const clearAt = (d: number) => { const a = p.at(t, d); return !net.pavedAt(a.x, a.z, a.y - 2.5, a.y + H + 1.2, p, 0.3); };
      let left = p.wallL - 0.6, right = p.wallR + 0.6;
      while (!clearAt(left) && left > p.wallL - 40) left -= 0.5;
      while (!clearAt(right) && right < p.wallR + 40) right += 0.5;
      if (!clearAt(left) || !clearAt(right)) continue;
      // (a road's surface up to 1.5 m over the top of the panels, its deck hanging that far under it; a street bridge's
      // deck too: moved out of a road's way, two of them went into one)
      let through = false;
      for (let d = left; d <= right && !through; d += 1) {
        const a = p.at(t, d);
        // (from a road whose lanes would be under clearance below its truss: the I-5 South's over the I-5 North, 2.4 m
        // higher, 4.3 m up)
        if (net.pavedAt(a.x, a.z, a.y + Math.min(2.5, GANTRY_H - CLEAR - 0.2), a.y + GANTRY_TOP + 1.8, p, 0.5) || net.overpassAt(a.x, a.z, a.y + 2.5, a.y + GANTRY_TOP + 0.3, 1)) through = true;
      }
      if (!through) return { s: t, left, right };
    }
    return null;
  }

  // an overhead sign bridge (posts at left and right): the exit's panel over the lanes on its side, the freeway's own
  // over the others
  private gantry(group: THREE.Group, p: Path, s: number, left: number, right: number, ox: number, oz: number, sg: Sign, sub: string) {
    const parts: THREE.BufferGeometry[] = [], backs: THREE.BufferGeometry[] = [];
    const H = GANTRY_H;
    const box = (out: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number, z: number, rz = 0, rx = 0, ry = 0) => {
      const g = new THREE.BoxGeometry(w, h, d);
      if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
      g.translate(x, y, z); out.push(g);
    };
    // Freeway pass 2: a box truss, as Caltrans builds its sign bridges, where pass 1's was one flat truss of two bars.
    // Four chords (1.1 m deep, 0.9 m front to back), a vertical and a diagonal in each bay of the front and back faces
    // and a cross brace in the top, on a post at each end with a cap under the truss and a plate at its foot (the
    // post's footprint as it was: the spot is found clear of other roads for it). In this frame +x is the road's right,
    // +z faces the oncoming driver.
    const ZT = 0.45, bays = Math.max(2, Math.round((right - left) / 1.5)), bw = (right - left) / bays;
    for (const x of [left, right]) {
      box(parts, 0.45, H + 1.25, 0.45, x, (H + 1.25) / 2, 0);
      box(parts, 0.6, 0.08, 0.6, x, 0.04, 0);
      box(parts, 0.6, 0.22, 1.1, x, H - 0.16, 0);
    }
    for (const y of [H, H + 1.1]) for (const z of [-ZT, ZT]) box(parts, right - left, 0.13, 0.13, (left + right) / 2, y, z);
    const diag = Math.hypot(bw, 1.1), lean = Math.atan2(1.1, bw), across = Math.hypot(bw, 2 * ZT), yaw = Math.atan2(2 * ZT, bw);
    for (let i = 0; i < bays; i++) {
      const x0 = left + i * bw, xm = x0 + bw / 2;
      for (const z of [-ZT, ZT]) {
        if (i) box(parts, 0.07, 1.1, 0.07, x0, H + 0.55, z);
        box(parts, diag, 0.06, 0.06, xm, H + 0.55, z, i % 2 ? lean : -lean);
      }
      box(parts, across, 0.05, 0.05, xm, H + 1.1, 0, 0, 0, i % 2 ? yaw : -yaw);
    }
    const pt = p.sample(s);
    const m = new THREE.Matrix4().makeRotationY(pt.h + Math.PI);
    m.setPosition(pt.x - ox, pt.y, pt.z - oz);
    const holder = new THREE.Group(); holder.applyMatrix4(m); group.add(holder);
    const { route, name } = signText(sg.text);
    const exitPanel = { tex: T.sign({ route, name, sub }), d: sg.side === 'R' ? p.laneCenter(p.lanes - 1) - 0.4 : p.laneCenter(0) + 0.4 };
    const panels = [exitPanel];
    if (p.main && p.lanes >= 3) {
      const through = { tex: T.sign({ route: `${ROUTE_LABEL[p.route!]} ${DIR_WORD[p.dir!].toUpperCase()}`, name: p.name ?? '', sub: '' }), d: sg.side === 'R' ? p.laneCenter(0) + 1.2 : p.laneCenter(p.lanes - 1) - 1.2 };
      panels.push(through);
    }
    // Each panel (its text as it was) hung on the front of the truss: an aluminium edge round the sheeting (the
    // backing 8 cm larger), three upright mounts from the panel back to the truss reaching down to a catwalk 0.36 m
    // deep under the panel's foot, and three floodlights on the catwalk's front edge aimed up at the face. The face is
    // lit at night (SIGN_LIT, Roads.setNight), most at its foot over the lights and fading toward its top.
    const PY = H + 0.55, PZ = ZT + 0.2, FOOT = PY - 1.9, CW = FOOT - 0.1;
    for (const pn of panels) {
      const x = pn.d;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 3.8), signMaterial(pn.tex));
      // A through panel can be shared by many gantries. The last departing
      // face frees its GPU allocation. The painted canvas stays reusable.
      const map = pn.tex;
      this.signUses.set(map,(this.signUses.get(map) ?? 0)+1);
      face.geometry.userData.signRef = true; // parking is not a sign leaving its tile
      face.geometry.addEventListener('dispose', () => {
        const n = this.signUses.get(map);
        if (n === 1) { this.signUses.delete(map); map.dispose(); }
        else if (n) this.signUses.set(map,n-1);
      });
      face.position.set(x, PY, PZ + 0.07); face.castShadow = true; face.userData.own = true; face.userData.ownMat = true;
      holder.add(face);
      box(backs, 7.76, 3.96, 0.1, x, PY, PZ);
      for (const dx of [-2.8, 0, 2.8]) {
        box(backs, 0.1, 3.9 + 0.3, 0.08, x + dx, PY - 0.15, ZT + 0.09);
        box(backs, 0.06, 0.06, 0.42, x + dx, CW - 0.06, PZ + 0.16);
        box(backs, 0.5, 0.16, 0.22, x + dx * 0.9, CW + 0.1, PZ + 0.32, 0, -0.5);
      }
      box(parts, 7.6, 0.05, 0.36, x, CW, PZ + 0.23);
    }
    const mesh = new THREE.Mesh(mergeGeometries(parts)!, P.mats.metal()); mesh.applyMatrix4(m); mesh.castShadow = true; mesh.userData.own = true; group.add(mesh);
    const back = new THREE.Mesh(mergeGeometries(backs)!, P.mats.signFace()); back.castShadow = true; back.userData.own = true; holder.add(back);
  }

  // ------------------------------------------------------------------------------------------- a street bridge
  private buildOverpass(desc: Desc): Built {
    const o = desc.over!, net = this.net;
    const ox = (o.ax + o.bx) / 2, oz = (o.az + o.bz) / 2;
    const group = new THREE.Group(); group.position.set(ox - ORIGIN.x, 0, oz - ORIGIN.z);
    const L = Math.hypot(o.bx - o.ax, o.bz - o.az), h = Math.atan2(o.bx - o.ax, o.bz - o.az);
    const parts: THREE.BufferGeometry[] = [];
    // Freeway pass 1: a girder bridge, not a slab. A thin deck on a row of girders (the deck's old 1.6 m depth in all,
    // which the clearance checks count on), a fascia beam down each edge, a parapet with a lip, and a fence on it:
    // posts every 4 m and two rails. From under it the girders and the gaps between them read; from the side, the
    // fascia, the parapet's lip and the fence against the sky.
    const slab = new THREE.BoxGeometry(o.w, 0.3, L); slab.translate(0, o.y - 0.15, 0); parts.push(slab);
    const ng = clamp(Math.round(o.w / 2.8), 3, 8);
    for (let k = 0; k < ng; k++) { const gd = new THREE.BoxGeometry(0.8, 1.3, L); gd.translate(-o.w / 2 + 1.1 + (o.w - 2.2) * (k / (ng - 1)), o.y - 0.95, 0); parts.push(gd); }
    for (const sd of [-1, 1]) {
      const x = sd * (o.w / 2 - 0.25);
      const fascia = new THREE.BoxGeometry(0.5, 1.6, L); fascia.translate(x, o.y - 0.8, 0); parts.push(fascia);
      const pr = new THREE.BoxGeometry(0.5, 0.95, L); pr.translate(x, o.y + 0.475, 0); parts.push(pr);
      const lip = new THREE.BoxGeometry(0.62, 0.12, L); lip.translate(x, o.y + 1.01, 0); parts.push(lip);
      for (const y of [1.9, 2.75]) { const rail = new THREE.BoxGeometry(0.07, 0.07, L); rail.translate(x, o.y + y, 0); parts.push(rail); }
      for (let t = -L / 2 + 1; t <= L / 2 - 1 + 0.01; t += 4) { const post = new THREE.BoxGeometry(0.09, 1.75, 0.09); post.translate(x, o.y + 1.07 + 0.875, t); parts.push(post); }
    }
    // columns where they don't land on a road: each column's own spot, any road under the deck (it tested the bridge's
    // centre line with a search that missed wide freeways' outer lanes, and stood columns in them)
    for (let t = -L / 2 + 6; t <= L / 2 - 6; t += 9) {
      const wx = ox + Math.sin(h) * t, wz = oz + Math.cos(h) * t, gnd = net.ground(wx, wz);
      const xs = [-o.w / 2 + 2.5, o.w / 2 - 2.5].filter((x) => !net.pavedAt(wx + x * Math.cos(h), wz - x * Math.sin(h), -1e4, o.y - 1.6, null, 2));
      if (xs.length < 2) continue;
      for (const x of xs) { const c = new THREE.CylinderGeometry(0.7, 0.8, o.y - gnd, 12); c.translate(x, gnd + (o.y - gnd) / 2 - 1.6, t); parts.push(c); }
      // (and the bent's cap across the pair, under the girders)
      const cap = new THREE.BoxGeometry(o.w - 1.6, 0.9, 1.5); cap.translate(0, o.y - 2.05, t); parts.push(cap);
      t += 14;
    }
    const geo = mergeGeometries(parts)!; geo.rotateY(h);
    const mesh = new THREE.Mesh(geo, P.mats.concrete()); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.own = true; group.add(mesh);
    // the street on top, and its approaches down to the ground either side
    const rows: Row[] = [];
    const ext = 150;
    for (let t = -L / 2 - ext; t <= L / 2 + ext + 0.01; t += 6) {
      const wx = ox + Math.sin(h) * t, wz = oz + Math.cos(h) * t;
      const out = Math.max(0, Math.abs(t) - L / 2) / ext;
      const gnd = net.ground(wx, wz);
      const y = out <= 0 ? o.y : o.y + (gnd + 0.15 - o.y) * (out * out * (3 - 2 * out));
      rows.push({ x: wx - ox, y, z: wz - oz, h, s: t + L / 2 + ext, ax: wx, az: wz });
    }
    // off the bridge, the approaches are left out wherever they'd pass over another road with less than 5 m to spare (or
    // cross it at grade): they came down onto the freeway beside the one bridged (Bolsa Chica Road onto the 22, Gene
    // Autry Way onto the 5) as slabs of street hanging over its lanes
    const prof: [number, number][] = [[-o.w / 2 - 3, -2.5], [-o.w / 2, 0], [o.w / 2, 0], [o.w / 2 + 3, -2.5]];
    // On the bridge itself only the street: its sloped edges hung 2.5 m down beside the deck, 4.1 to 4.5 m over the lanes
    // under it (Via California and Florence Avenue over the I-5, Laguna Canyon Road over the 405), under clearance.
    const clearOf = (i: number, j: number) => {
      const t = (rows[i].s + rows[i + 1].s) / 2 - L / 2 - ext;
      if (Math.abs(t) <= L / 2) return j === 1;
      // the quad's centre and its corners (the street's one is as wide as the street)
      for (const [u, w] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) {
        const a = rows[i], b = rows[i + 1], d = prof[j][0] + (prof[j + 1][0] - prof[j][0]) * w;
        const y = a.y + (b.y - a.y) * u + prof[j][1] + (prof[j + 1][1] - prof[j][1]) * w;
        const x = a.ax + (b.ax - a.ax) * u - Math.cos(h) * d, z = a.az + (b.az - a.az) * u + Math.sin(h) * d;
        if (net.pavedAt(x, z, y - 5, y + 1, null, 1)) return false;
      }
      return true;
    };
    const top = this.strip(rows, prof, (row, j) => [j * 2, row.s / 4], clearOf);
    if (top) { const m2 = new THREE.Mesh(top, this.m.asphalt); m2.receiveShadow = true; m2.userData.own = true; group.add(m2); }
    // Its shade on the roads it crosses: a strip of each road's own surface, the bridge's width and a little more,
    // laid on it. The sun's shadow map reaches 24 m from the car on Retro Low and not much further on Ultra;
    // beyond that a bridge ahead threw nothing on the road and read as a slab floating over it.
    const shade: THREE.BufferGeometry[] = [], sh = Math.sin(h), ch = Math.cos(h);
    for (const hit of net.near(ox, oz, L / 2 + 30, SHADE_HITS)) {
      const q = hit.path;
      // where it passes under the bridge's centre line (x' = 0 in the bridge's frame), within its length
      const xOf = (s: number) => { const a = q.at(s, 0, SHADE_AT); return (a.x - ox) * ch - (a.z - oz) * sh; };
      let sc = NaN, prev = xOf(Math.max(0, hit.s - 90));
      for (let s = Math.max(0, hit.s - 90) + 3; s <= Math.min(q.len, hit.s + 90); s += 3) { const x = xOf(s); if ((prev <= 0) !== (x <= 0)) { sc = s - 3 * (x / (x - prev)); break; } prev = x; }
      if (isNaN(sc)) continue;
      const c = q.sample(sc), tc = (c.x - ox) * sh + (c.z - oz) * ch;
      if (Math.abs(tc) > L / 2 - 1 || c.y > o.y - 3.5) continue;
      const along = Math.abs(Math.sin(c.h - h)), half = Math.min(40, (o.w / 2 + 1.2) / Math.max(0.3, along));
      const srows: Row[] = [];
      // (a row at each of the road's own rows, every STEP, and one at each end: the strip then lies on the road's
      // surface all the way, 2.5 cm over it. Seven rows up to 13 m apart cut across a sag: 5 to 13 cm up in the lanes.)
      const sa = clamp(sc - half, 0, q.len), sb = clamp(sc + half, 0, q.len);
      const srow = (s: number) => { const pt = q.sample(s); srows.push({ x: pt.x - ox, y: pt.y, z: pt.z - oz, h: pt.h, s, ax: pt.x, az: pt.z }); };
      srow(sa);
      for (let s = (Math.floor(sa / STEP) + 1) * STEP; s < sb - 1e-6; s += STEP) srow(s);
      srow(sb);
      // (a column a lane or so wide, and a quad only where this road's own surface is drawn: not where a better-ranked
      // road takes its place, the rule the chunk builder cuts the surface by, and not in another road's lanes. A ramp
      // settling onto a freeway under the bridge would lay a second shade on the freeway's lanes, up to 1.3 m over them.)
      const d0 = q.paveL - 0.3, d1 = q.paveR + 0.3, nc = Math.max(1, Math.ceil((d1 - d0) / (LANE_W + 0.4)));
      const sprof: [number, number][] = [];
      for (let j = 0; j <= nc; j++) sprof.push([d0 + ((d1 - d0) * j) / nc, 0.025]);
      const open = (s: number, d: number) => { const a = q.at(s, d, SHADE_AT); return !net.covered(a.x, a.z, a.y, q, 0.3, true, LEVEL) && !isNaN(this.sideFoot(a.x, a.z, a.y + 0.03, a.y + 0.03, q)); };
      const g = this.strip(srows, sprof, (row, j) => [j, row.s / 4], (i, j) => {
        const s0 = srows[i].s, s1 = srows[i + 1].s, e0 = sprof[j][0], e1 = sprof[j + 1][0];
        return open((s0 + s1) / 2, (e0 + e1) / 2) && open(s0, e0) && open(s0, e1) && open(s1, e0) && open(s1, e1);
      });
      if (g) shade.push(g);
    }
    if (shade.length) { const m3 = new THREE.Mesh(shade.length > 1 ? mergeGeometries(shade)! : shade[0], this.m.shade); m3.userData.own = true; m3.renderOrder = 1; group.add(m3); }
    this.group.add(group);
    return { desc, group, ox, oz };
  }

  private urban(x: number, z: number) {
    const g = this.net.ground(x, z);
    return g < 160;
  }
}

// turn OSM destination labels into a sign: a route line ("55 NORTH") and a place ("Riverside")
export function signText(text: string[]) {
  let route = '', name = '';
  for (const t of text) {
    const m = /^(I|CA|US)\s+(\d+)\s*(North|South|East|West)?/i.exec(t);
    if (m && !route) route = `${m[2]} ${(m[3] ?? '').toUpperCase()}`.trim();
    else if (!name) name = t.replace(/\bRoad\b/g, 'Rd').replace(/\bStreet\b/g, 'St').replace(/\bAvenue\b/g, 'Ave').replace(/\bBoulevard\b/g, 'Blvd').replace(/\bParkway\b/g, 'Pkwy').replace(/\bDrive\b/g, 'Dr');
  }
  if (!name) name = route ? '' : text[0] ?? '';
  return { route: route || undefined, name };
}

const soundWall = (x: number, z: number) => fbm2(x * 0.0021, z * 0.0021, 2, 13) > 0.45;
// The ballpark from the freeway (owner-refs/briefs/schefller-from-the-car-2026-12-22.md, fix 4): no block wall between
// the lanes and the bowl. Within 1,150 m of it a sound wall is a Jersey barrier, as beside a real stadium, so the whole
// arcade shows from the CA-57 and not its roof over a wall.
const bowlView = (x: number, z: number) => (x - stadiumX) ** 2 + (z - stadiumZ) ** 2 < 1150 * 1150;
// The pavement's repeat (Next work 6; control/gfx/max-graphics-2-2026-12-07 "Dropped"): a lane's tile is one lane wide by
// one slab (concrete) or 3.7 m (asphalt) long, the same tile in every lane, so from 20 m to the horizon the lanes read as
// one grid. A second texture would cost the phone memory; instead the shader gives each tile its own tone from a hash of
// where it is (no texture, no upload). Concrete: each slab a shade lighter or darker, and one in eleven a newer, lighter
// replacement slab (and one in twenty a darker, stained one), stepped at its joints as real slabs are (the transverse joint's skew, textures.ts pcc, followed).
// Asphalt: a soft variation over two lanes by three tiles, no steps. Off on the Retro style (its toon twin runs this
// hook, which leaves a toon shader alone: Retro's lanes stay two flat tones).
function pavementVariation(m: THREE.Material, kind: 'slab' | 'patch', detail: boolean) {
  const hash = 'float pvH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }';
  const body = kind === 'slab'
    ? `vec2 pvC = mod( vec2( floor( vMapUv.x ), floor( vMapUv.y + 0.06 * fract( vMapUv.x ) ) ), 251.0 );
		float pvA = pvH( pvC ), pvB = pvH( pvC + 17.0 );
		diffuseColor.rgb *= 1.0 + ( pvA - 0.5 ) * 0.2 + ( pvB > 0.91 ? 0.12 : pvB < 0.05 ? -0.09 : 0.0 );`
    : `vec2 pvP = vMapUv * vec2( 0.4, 0.22 ), pvI = floor( pvP ), pvF = fract( pvP ); pvF = pvF * pvF * ( 3.0 - 2.0 * pvF );
		pvI = mod( pvI, 251.0 );
		float pvN = mix( mix( pvH( pvI ), pvH( pvI + vec2( 1.0, 0.0 ) ), pvF.x ), mix( pvH( pvI + vec2( 0.0, 1.0 ) ), pvH( pvI + vec2( 1.0, 1.0 ) ), pvF.x ), pvF.y );
		diffuseColor.rgb *= 1.0 + ( pvN - 0.5 ) * 0.24;`;
  m.onBeforeCompile = (sh) => {
    if (sh.fragmentShader.includes('lights_toon_pars_fragment')) return;      // the Retro style's toon twin: as it was
    // Ultra: stagger texture detail across lanes. The phase advances by 98/250
    // across and 57/250 along, with enough jitter to break up diagonal rows.
    // Its 250-tile period divides the asphalt's 1000-tile UV reset at a chunk.
    const phase = detail ? `\nfloat pvPhase( vec2 cell ) {
      vec2 id = mod( cell, 250.0 );
      return fract( dot( id, vec2( 0.392, 0.228 ) ) + 0.213 * pvH( id ) ) - 0.5;
    }` : '';
    // Broaden the displacement under both tyre tracks, still with zero value
    // and slope at the lane edges. Concrete also locks the skewed joints.
    // Asphalt has no joint, so interpolate across it instead of snapping back.
    // Neither can fold: maximum longitudinal slopes are .26*3.08 and .53*1.5.
    const shift = detail ? `vec2 pvTile = vMapUv;
        ${kind === 'slab' ? 'pvTile.y += 0.06 * fract( pvTile.x );' : ''}
        vec2 pvT = fract( pvTile ), pvCell = floor( pvTile );
        vec2 pvW = 4.0 * pvT * ( 1.0 - pvT );
        float pvMask = pvW.x * pvW.x * ( 2.0 - pvW.x * pvW.x );
        vec2 pvUv = vMapUv;
        ${kind === 'slab'
          ? 'pvUv.y += 0.52 * pvMask * pvW.y * pvW.y * pvPhase( pvCell );'
          : 'pvUv.y += 0.53 * pvMask * mix( pvPhase( pvCell ), pvPhase( pvCell + vec2( 0.0, 1.0 ) ), smoothstep( 0.0, 1.0, pvT.y ) );'}\n` : '';
    // The three maps are co-registered. Leave the original UVs in the tint and tangent basis calculations.
    const sample = (chunk: 'map_fragment' | 'normal_fragment_maps' | 'roughnessmap_fragment') =>
      detail ? THREE.ShaderChunk[chunk].replace(/v(Map|NormalMap|RoughnessMap)Uv/g, 'pvUv') : `#include <${chunk}>`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${hash}${phase}`)
      .replace('#include <map_fragment>', `${shift}${sample('map_fragment')}\n#ifdef USE_MAP\n\t{\n\t\t${body}\n\t}\n#endif`)
      .replace('#include <normal_fragment_maps>', sample('normal_fragment_maps'))
      .replace('#include <roughnessmap_fragment>', sample('roughnessmap_fragment'));
  };
  m.customProgramCacheKey = () => 'pave-' + kind + (detail ? '-grain' : '');
}
// A guide sign's face (freeway pass 2): by day the sheeting as it was (its faint glow, 0x0b2a18); at night lit by the
// floodlights under it, its own colours given back as light, SIGN_LIT.value of them at the foot and under half that at
// the top. One program and one uniform for every face (Roads.setNight sets it); the Retro style's toon twin runs the
// same patch (it touches nothing a toon shader lacks).
const SIGN_LIT = { value: 0 }, SIGN_NIGHT = 0.3;
/** which of a sign's smaller copies the graphics card reads, in steps of a halving (0: its own choice). Where the scene is
 * drawn coarser than the screen and rebuilt over time (Ultra, render/temporal.ts) the card picks copies for the coarse
 * picture, a step too blurred for the screen: far letters ran together and went pale. Game sets it each frame. */
export const SIGN_BIAS = { value: 0 };
export function signMaterial(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.45, emissive: 0x0b2a18 });
  m.userData.passing = true;         // (it goes with its chunk: render/Programs.ts keeps its program)
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSignLit = SIGN_LIT; sh.uniforms.uSignBias = SIGN_BIAS;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSignLit;\nuniform float uSignBias;')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n\tvec4 sampledDiffuseColor = texture2D( map, vMapUv, uSignBias );\n\tdiffuseColor *= sampledDiffuseColor;\n#endif')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += uSignLit * diffuseColor.rgb * ( 1.3 - 0.75 * vMapUv.y );');
  };
  m.customProgramCacheKey = () => 'sign-lit';
  return m;
}
// a sign bridge's truss is GANTRY_H up; its panels' tops are GANTRY_TOP up
const GANTRY_H = 6.9, GANTRY_TOP = GANTRY_H + 0.55 + 1.95;
// scratch for a chunk's overlap tests (one chunk is built at a time)
const FILL_HITS: Hit[] = [], FILL_MIN = 1.4, FILL_MAX = 40, CLOSE_H = 1.3;
const ROW_HITS: Hit[] = [],ROW_P: Path[] = [], ROW_S: number[] = [], DECK_HITS: Hit[] = [], CLEAR_Q: Path[] = [], CLEAR_S: number[] = [];
// a cut side's pieces (m) (how far from a carriageway's travel lanes one must stay is Network's SIDE_CLEAR)
export const SIDE_PIECE = 0.3;
const SIDE_HITS: Hit[] = [], SIDE_AT = { x: 0, y: 0, z: 0, h: 0 };
// the thinnest a deck or a barrier's back gets where the surface is under clearance over a carriageway's lanes (m)
const DECK_EDGE = 0.06, HEAD_HITS: Hit[] = [];
const UP = new THREE.Vector3(0, 1, 0), ONE3 = new THREE.Vector3(1, 1, 1);
const SHADE_HITS: Hit[] = [], SHADE_AT = { x: 0, y: 0, z: 0, h: 0 }, LAMP_AT = { x: 0, y: 0, z: 0, h: 0 };
// the lamps' light: at most this many pools at once (a chunk has two or three), and the scratch to place them
const GLOW_MAX = 640, GLOW_M = new THREE.Matrix4(), GLOW_Q = new THREE.Quaternion(), GLOW_P = new THREE.Vector3();
const GLOW_Q2 = new THREE.Quaternion(), GLOW_S = new THREE.Vector3(), AXIS_X = new THREE.Vector3(1, 0, 0);
// the lens under a light standard's head, in the lamp's frame (the road at y = 0)
const LENS_Y = 12.4;
// the nearest standards as real lights (realLamps): a light's level at full night (cd: 1/d2, so the road 12 m under
// it takes LAMP_CD / 144), how far it reaches (m), and over how many metres it fades as its lamp leaves the nearest
const LAMP_CD = 150, LAMP_REACH = 95, LAMP_FADE = 14;
// (freeway pass 3) how much of the Retro style's near night light the road surfaces keep far off (see the constructor)
const ROAD_NIGHT = 0.9;
// one lamp's light, in its own frame (x across the road, z along it, the road at y = 0): a pool on the road, 13 m
// along by 9 m across, brightest under the lamp and fading to nothing at its edge (vertex colours, added to what is
// under it), and the glow of the lamp's lens under its head, facing along the road
function lampGlowGeometry() {
  const pos: number[] = [], col: number[] = [], flare: number[] = [], idx: number[] = [], N = 14;
  const fan = (cx: number, cy: number, cz: number, at: (a: number, r: number) => [number, number, number], rings: [number, number][], core: number, fl = 0) => {
    const base = pos.length / 3; pos.push(cx, cy, cz); col.push(core, core, core); flare.push(fl);
    rings.forEach(([r, k], ri) => {
      for (let i = 0; i < N; i++) { const p = at((i / N) * Math.PI * 2, r); pos.push(p[0], p[1], p[2]); col.push(k, k, k); flare.push(fl); }
      const b = base + 1 + ri * N;
      for (let i = 0; i < N; i++) { const j = (i + 1) % N; if (ri === 0) idx.push(base, b + i, b + j); else { const a = b - N; idx.push(a + i, b + i, a + j, a + j, b + i, b + j); } }
    });
  };
  // (the pool: thrown 3 m past the head onto the lanes, 13 m across and 22 m along the road; freeway pass 2: a little
  // brighter in its heart, so the light reads on the road rather than in the sky)
  fan(3, 0, 0, (a, r) => [3 + Math.cos(a) * 6.5 * r, 0, Math.sin(a) * 11 * r], [[0.4, 0.24], [0.72, 0.08], [1, 0]], 0.42);
  // (freeway pass 2: the lens, not a moon. Pass 1's glow was a disc 2.5 m across centred on the head, half of it up in
  // the sky: from the road it read as a small moon over every pole. Now the hot lens under the head, as wide as the
  // head and a third as tall (0.9 m by 0.3 m), and a faint flare round it, both a little under the head's centre)
  fan(0, LENS_Y, 0, (a, r) => [Math.cos(a) * 0.5 * r, LENS_Y + Math.sin(a) * 0.17 * r, 0], [[0.55, 0.9], [1, 0]], 1.4);
  // (freeway pass 3: the flare falls off as a glow does, steeply from its heart (about halving every fifth of its
  // radius) and out to nothing well before its rim, where pass 2's fell off evenly to a ring at 0.4 and on to its edge:
  // against the night sky, which the display curve lifts most in its faint parts, that read as a flat pale disc round
  // every lens at middle distance. A little rounder (2.4 x 1.1 m, was 2.6 x 0.84), and it grows with distance to twice
  // its size at most, not four times as the lens does (Roads' glow material, lampFlare))
  fan(0, LENS_Y - 0.04, 0, (a, r) => [Math.cos(a) * 1.2 * r, LENS_Y - 0.04 + Math.sin(a) * 0.55 * r, 0], [[0.12, 0.1], [0.28, 0.05], [0.48, 0.02], [0.7, 0.006], [1, 0]], 0.16, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.setAttribute('lampFlare', new THREE.Float32BufferAttribute(flare, 1));
  return g;
}
void rng; void clamp;

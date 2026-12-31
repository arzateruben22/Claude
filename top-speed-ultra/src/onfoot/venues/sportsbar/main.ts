import { STEP_HOLD } from '../../../game/StepHold';
import { stepShare, stepSky, THRESHOLD } from '../../../game/CabinStep';
import { PLACE, carLightAt, lightCar, unlightCar } from '../../../game/StepLight';
import { walkingPhone, walkingLean } from '../../../game/render/budget';
// Vega & Vinnie’s (once Stoppage Time) on foot: phase S1 of PROJECT_OC_SPORTS_BAR.md, a standalone page (not yet the game). Our own
// fictional sports bar at the real spot on South Claudina Way in Anaheim, built in code; the streets, the I-5 and the
// rest of the block from OpenStreetMap through Overture (ODbL, credited on screen). You walk it as your driver from the
// game, in first or third person or from overhead, by touch, keyboard or gamepad. The sky is the game's (the real sun
// for the chosen hour); the crowd is a steady simulated room while open (steady.ts: no busy-by-hour curve since
// 2026-12-08) and labelled simulated; nothing here is live.
// This file follows Lot 57's main.ts structure for applyQuality and the loop:
// COPY of lot57 main.ts's page loop and applyQuality: E0 replaces them with engine/page.ts and engine/quality.ts.
// Its choices (the parked cars' quality and count, your avatar's level of detail, the trees, the shadows) are the
// bar's own, as the plan states them. Test hooks: window.__onfoot (see the bottom of this file).
import { calmCloth } from '../../../ultra/wardrobe/cloth';
import { groundPlane } from '../../engine/ground-plane';
import { sampleFigures, type FigureSample } from '../../engine/figure-probe';
import { venueBuffers, venueRatio } from '../../engine/venue-resolution';
import { offerCrew } from '../../../ultra/crew';
import { compileVenue, lotBuffer, uploadAhead, warmLot } from '../../engine/lot-warmup';
import { walkDoor, overRoof, insideBody } from '../../engine/car-door-walk';
import { STEP_LOOK } from '../../engine/retro';
import { stepLight } from '../../engine/mats';
import { STEP_U } from '../../../game/CabinStep';
import { NightCity } from '../../engine/night-city';
import { LOT_NEON, buildLotNeon, lotLevel, lotPlan, setLotNeonLook } from '../../../game/lotNeon';
import { compactVenueAO, phoneOcclusion, releaseVenueComposer, restComposer, shareFirstBloom, venueFXAA } from '../../engine/venue-targets';
import { lotVisitorsSteps } from '../../engine/lot-visitors';
import { driverDoor } from '../../engine/lot-arrival';
import { chadLampContacts, dressForVenue, groundChad } from '../../chad/venue';
import * as THREE from 'three';
import { LookTip } from '../../engine/look-tip';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CLUB, VV_SHUT } from './blackout';
import { guardGlow } from '../../../game/render/glow-guard';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { Environment } from '../../../game/env/Environment';
import { configureTextures } from '../../../game/textures';
import * as Props from '../../../game/road/props';
import { buildPerson, Person } from '../../people';
import { castOf } from '../../cast';
import { keepFaces } from '../../blocky';
import type { FaceId } from '../../blocky/faces';
import { seededGuest, guestOf, womanOf } from '../../guests/guest';
import { cullFarStreets } from './street-culling';
import { packVenueSteps, venueInstances } from '../../engine/venue-batches';
import { Kit, P2, rand } from '../../engine/geom';
import { ColliderSet, exportColliders, isTall, circ, box, moveTo } from '../../engine/collide';
import { WalkGrid, RADIUS } from '../../engine/walkgrid';
import { STEP } from '../../engine/player';
import type { Seat } from '../../engine/venue-types';
import { Hud, doneLoading } from '../../engine/hud';
import { paintLoadScreen, loadStep, setLoadBase } from './loadscreen';
import { readDriver, driverPerson, eyeHeight } from '../../engine/driver';
import { yourCar, yourCarSteps, yourCarId } from '../../engine/lot';
import { parkedLampsAt } from '../../lot57/lot';
import { ParkedCars, lightParkedPlayer } from './parked';
import * as C from '../../engine/clock';
import { gameNow, runGameClock } from '../../../game/gameClock';
import * as Sch from '../../engine/schedule';
import type { Quality } from '../../engine/mats';
import { buildStreetsSteps, lightStreams, TOP, project as projectOn } from '../../engine/streets';
import { LastCall } from '../../engine/lastcall';
import { OverheadCamera, OverheadBlend } from '../../engine/overhead';
import { decodeGame, loadSite, NO_PEOPLE, ALLOC, streetWidth } from './def';
import { makeBarMats, setBarNight, streetMats } from './mats';
import { buildBarVenueSteps } from './venue';
import { buildBarLotSteps, standInGeometry, markSightStalls } from './lot';
import { buildOutsideSteps, OUTSIDE } from './outside';
import { LotFolk } from './lotfolk';
import { finishLodSteps, applyLod } from './lod';
import { batchRetroRoom, ROOM_TAPS } from './retro-room';
import { BarPlayer } from './player';
import { BarInput, BarAction } from './input';
import { BarHud } from './hud';
import { BarView, nextView } from './views';
import { PRESET, LABEL } from './quality';
import { Visibility, setHiddenCaster } from './visibility';
import { laneTest, pathAt, pathLength } from './staff';
import { BAR_NAME } from './brand';
import { GUARD_AT, MAIN_OUT, BACK_OUT, GUARD_MAIN, UNIT, northWallV } from './layout';
import { PATIO_BAR, FRONT, LOT_SIGN, fd, DOOR_START, HANDOFF, TREES, ZONES, PZONES, furniture, PATIO, southWallV, patioArea, MAIN_DOOR, DARTS, sbU, BAR, BOOTH_US } from './layout';
import type { DoorId } from './venue';
import { LOT_SIGN_ASPECT } from './tex';
import { RoofCheetah } from './cheetah';
import { pointInPoly as pointInRing } from '../../engine/geom';
import { run } from '../../engine/slices';
import { groundSteps } from '../../../game/textures';
import { paintLater } from '../../../game/render/own-pixels';
import { Embed, MountOptions, mountPage, optionsToParams } from '../../embed';
import { glassLight } from '../../../ui/chatGlass';
import { BarLife } from './life';
import { BarLook, withFillRim, RIM_GAIN, FILL_GAIN } from './look';
import { ultraEntitlement, asQuality, ULTRA_LOCKED } from './ultra';
import { RenderGuard, REASON_TEXT, type GuardReason } from './renderguard';
import { BarAudio } from './audio';
import { crowdTarget } from './steady';
import { BarFans } from './fans';
import { fanClubGate, arcPlaces, FAN } from '../../engine/fan-club';

const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
// (a phone keeps every pixel here, unlike the drive: Ultra is never softer than Low. The memory comes from FXAA in place of
// MSAA, smaller occlusion buffers and a 2048 sun map (engine/venue-resolution.ts): 86 MiB of targets at 393 x 852, as at
// the drive's ratio 1.5 with 2x MSAA. Only a phone that has already run out draws fewer: walkingLean.)
const sysReduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

declare global { interface Window { __onfoot?: Record<string, unknown>; __onfootError?: string } }
addEventListener('error', (e) => { window.__onfootError = String(e.message || e); });
addEventListener('unhandledrejection', (e) => { window.__onfootError = String((e as PromiseRejectionEvent).reason); });

const THING: Record<string, string> = {
  car: 'A parked car', door: 'The door', table: 'A table', bench: 'A booth', stool: 'A stool', counter: 'The bar', wall: 'A wall', glass: 'The glass',
  fence: 'The fence', pole: 'A pole', planter: 'A planter', heater: 'A heater', building: 'A building', edge: 'The edge of the area', rail: 'A rail',
  tree: 'A tree', board: 'The dart surround', stand: 'The stand', shelf: 'The back bar', gate: 'The staff gate', jukebox: 'The jukebox', rack: 'The bike rack',
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** (bar-people graphics pass 1) your avatar's hands' mesh step at Low (people/person.ts, PersonOptions.handStep) */
const AVATAR_HAND_STEP = 0.016;

/** S4's repair (the code review): what S4's look and sound made, released (look.ts and audio.ts dispose(), the grade
 *  pass taken out of the composer). Set once the page is built; the page calls it on pagehide, and the live game's
 *  mount layer calls it with its unmount when it takes the venue down. Safe to call twice */
let s4Release: () => void = () => {};
export function releaseS4() { s4Release(); }

async function main(page: Embed, options: MountOptions) {
  // A cancelled visit must never continue on a fresh Park's host or settings.
  const embed = options.html ? page : null;
  const track = <T>(f: () => T) => embed ? embed.track(f) : f();
  const turn = () => page.turn(), ahead = !!embed?.ahead;
  const q = optionsToParams(options, options.html ? '' : location.search);
  const entitlement = ultraEntitlement();
  let ultraUnlocked = entitlement.unlocked;
  let quality: Quality = asQuality(q.get('quality')) ?? (coarse ? 'low' : 'hd');
  if (quality === 'ultra' && !ultraUnlocked) quality = 'low';     // Ultra asks the game's one gate (ultra.ts): locked, the page draws Low, whatever the address says
  let reduced = q.get('motion') === 'reduced' || sysReduced;
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  // Both retro and the composer finish on a fullscreen quad. Keep MSAA on the HD/Ultra scene itself.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
  embed?.watch(renderer);
  STEP_HOLD.into.walk = renderer; embed?.onDispose(() => STEP_HOLD.leave('walk', renderer));
  const buffer = lotBuffer(renderer, !!embed?.crossing, coarse, devicePixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // the maps are drawn once a frame ("Shadows in three.js 0.160.1"): every renderer.render would redraw them, GTAO's
  // normal pass and the test hooks' measuring renders included, so they update only when the frame asks
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  configureTextures(PRESET[quality].tex, renderer.capabilities.getMaxAnisotropy());
  RectAreaLightUniformsLib.init();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, Math.max(2600, embed?.far ?? 0));   // (as far as the drive at least: nearer, Ultra's mountains cut in front of the far city and its haze)
  const env = new Environment(scene, renderer); env.leanShadows = coarse;
  // Park can be cancelled at any build yield, before the complete cleanup
  // below exists. Record each part as soon as we own it.
  const building: Parameters<Embed['release']>[2] = [];
  if (embed) embed.cleanup = () => {
    env.parkSky();
    embed.release(renderer, scene, building);
  };
  env.set('live', embed?.weather ?? 'clear', true);
  for (const o of [env.sky, env.clouds, env.mountains, env.stars]) o.userData.group = 'sky';

  // ------------------------------------------------------------------------------------------ build the world
  // (owner, 2026-12-09, the new loading screen: loadscreen.ts) each step's words name the real work that follows it:
  // reading the map, the textures, the streets, the bar itself (its counter and taps), the lot, the lights (the patio's
  // string lights and the room's baked light), the walk grid, your driver and the close-up, the parked cars and the
  // clock, then the crowd (life.attach seats the room before the first frame)
  const steps: [string, number][] = [['Finding South Claudina Way', 0.05], ['Painting the walls', 0.1], ['Laying out Claudina Way and the I-5', 0.24], ['Pouring the taps', 0.42], ['Striping the lot', 0.5], ['Lighting the patio', 0.6], ['Clearing a path to the bar', 0.7], ['Your driver', 0.77], ["Your driver's close-up", 0.82], ['Parking the cars', 0.86], ['Seating the crowd', 0.92]];
  paintLoadScreen(reduced, quality === 'ultra');
  let si = 0;
  const stage = async (skipTo?: number) => {
    if (skipTo !== undefined) si = skipTo;
    loadStep(steps[si][1], steps[si][0] + '…');
    si++;
    // A hidden lot has no progress card to repaint. Keep yielding between
    // work chunks, reserving the extra paint only for direct landings.
    await turn();
    if (!embed?.crossing) await page.buildFrame();
  };
  const t0 = performance.now();
  await stage();
  const site = await loadSite();
  if (embed?.dead) return;
  const { def, frame: F, slice } = site;
  const L = (u: number, v: number): P2 => F.fromFrame(u, v);
  const G = (lx: number, lz: number) => { const [x, z] = F.toGame(lx, lz); return { x: +x.toFixed(3), z: +z.toFixed(3) }; };
  const toL = (gx: number, gz: number) => F.toLocal(gx, gz);
  await stage();
  await run(groundSteps(), turn);
  const [mats, paint] = paintLater(() => makeBarMats());
  const driverLamps = chadLampContacts(mats.pool);
  await run(paint, turn);
  mats.ground.map!.repeat.set(400, 400); mats.ground.normalMap!.repeat.set(400, 400);
  await stage();
  const streets = await run(buildStreetsSteps(slice as never, streetMats(mats), { frame: F, centre: [18, 8], nearR: 210, dropSegs: def.site.dropSegs ?? [], keepHost: def.site.keepHost!.bld, far: PRESET[quality].far, colliderR: 140, streetWidth }), turn);
  streets.near.group.userData.group = 'near streets'; streets.far.group.userData.group = 'far streets';
  scene.add(streets.near.group, streets.far.group);
  cullFarStreets(streets.far.group, camera);
  const MAX_STREAM = 400;
  const streams = lightStreams(streets, [[560, 362], [222, 358, 438]], MAX_STREAM, mats.streamHead, mats.streamTail);
  streets.near.group.add(streams.head, streams.tail);
  const streamCars = (qq: Quality) => (qq === 'low' ? 100 : qq === 'hd' ? 200 : 400);
  await stage();
  const kit = new Kit();
  const room = def.rooms[0];
  const venue = await run(buildBarVenueSteps(kit, mats, F, room, site.restRing, site.unitOuter), turn);
  await stage();
  const lot = await run(buildBarLotSteps(kit, mats, F, slice, site.lot, def.parking.stalls, site.yourStall), turn);
  const arrival = embed?.lotArrival;
  // (built while you still drive here: your car stands in its own bay till you have parked, placeCar below)
  const pose = arrival && !ahead ? driverDoor(arrival, F.origin) : undefined;
  site.yourStall = {...site.yourStall, ...(pose ? pose.stall : null)};
  lot.door = {...(pose ? pose.door : lot.door)};
  lot.spawn = {...(pose ? pose.spawn : lot.spawn)};
  // nothing taller than a sedan parks between where you get out and the board on the courtyard wall
  let sightStalls = markSightStalls(def.parking.stalls, [lot.spawn.x, lot.spawn.z], L(LOT_SIGN.u0, LOT_SIGN.v), L(LOT_SIGN.u1, LOT_SIGN.v));
  // Vega & Vinnie's outside from the owner's photos (outside.ts): the pylon, the street edge, the centre walkway, the substation's wall
  const outside = await run(buildOutsideSteps(kit, mats, F, def.parking.stalls, slice as never, site.lotBed), turn);
  await stage();
  const world = new THREE.Group(); world.name = 'world'; world.userData.group = 'venue'; scene.add(world);
  // (2026-11-23) detail by mode at no extra draw call (lod.ts): the split batches drawn coarse at Low, fine at HD and
  // Ultra; and the few HD-and-Ultra-only batches (names ending '@hi': the heaters' flicker flames, the mesh chair backs)
  const lodRanges = await run(finishLodSteps(kit), turn);
  await turn();
  const worldMeshes = await run(kit.steps(world, kit.emitters, true), turn);
  // Keep world positions and tiled UVs at full precision. The baked light
  // and vertex tints fit in half floats, including highlights above one.
  for (const { geometry } of worldMeshes) { await run(packVenueSteps(geometry, false), turn); await turn(); }
  const hiOnly = worldMeshes.filter((m) => m.name.endsWith('@hi'));
  // (v120) the map's own lane through the lot (aisle 415) lies 8 mm over the lot's asphalt and has a light value only at its
  // bends: it hid the lamps' pools. At HD and Ultra it goes under the asphalt; Low keeps it as it was.
  const lane = (streets.near.group.getObjectByName('near-roads') as THREE.Mesh | undefined)?.geometry.attributes.position, sunk: number[] = [];
  const way = decodeGame(slice.seg[415].p).map(([x, z]) => toL(x, z)), onWay = (x: number, z: number) => way.some((a, k) => {
    if (!k) return false;
    const b = way[k - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < 5;
  });
  if (lane) for (let i = 0; i + 2 < lane.count; i += 3) if ([i, i + 1, i + 2].every((k) => Math.abs(lane.getY(k) - 0.02) < 1e-4 && onWay(lane.getX(k), lane.getZ(k)))) sunk.push(i, i + 1, i + 2);
  const applyDetail = (qq: Quality) => {
    applyLod(worldMeshes, lodRanges, qq === 'low'); for (const m of hiOnly) m.visible = qq !== 'low';
    const y = qq === 'low' ? Math.fround(0.02) : Math.fround(0.006);
    if (lane && sunk.length && lane.getY(sunk[0]) !== y) { for (const i of sunk) lane.setY(i, y); lane.needsUpdate = true; }
  };
  applyDetail(quality);
  for (const m of venue.meshes) world.add(m);
  // the lot's neon, the drive's own (game/lotNeon.ts): in the scene before the venue is warmed, so the step out compiles nothing
  const lotNeon = buildLotNeon('stoppage', quality === 'low', !!embed?.lotArrival);
  { const at = lotPlan('stoppage').at, [x, z] = F.toLocal(at[0], at[2]); lotNeon.position.set(x, 0.035, z); world.add(lotNeon); }
  const nightCity = new NightCity(F.toLocal(0, 0) as [number, number], reduced, embed?.far); world.add(nightCity.group);
  // the pool tables sit outside the kit (Ultra's pool spots need them as their own meshes), so they missed its bake
  // and read black at night on Low, which has no pool spots: bake the same night light into them now
  for (const p of venue.pool) { p.batch.bake(kit.emitters); p.table.geometry.dispose(); p.table.geometry = p.batch.build(); await turn(); }
  const ground = new THREE.Mesh(groundPlane(), mats.ground);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; ground.name = 'ground'; world.add(ground);
  const byName = (n: string) => worldMeshes.find((m) => m.name === n) ?? null;
  // S4: the look at each mode (look.ts): the materials' upgrades, the relief, the reflection cube, the grade, the dance lights
  const barLook = new BarLook(renderer, scene, mats, F);
  building.push(barLook);
  const sound = new BarAudio();                                             // S4: the sound (audio.ts), attached below
  await turn();
  barLook.bind([...worldMeshes, ...venue.pool.map((p) => p.table)] as THREE.Mesh[]);
  const cubeAt = (() => { const c = L(15, 7.5); return new THREE.Vector3(c[0], 1.6, c[1]); })();
  barLook.roomBox(F, site.unitInner, UNIT.floor, UNIT.ceiling, cubeAt);       // S4's fourth pass: Ultra's box-projected reflections
  // the lot heads' glow, and the pool of light on the ground under each (the asphalt's dark albedo swallows the baked
  // light, as at Lot 57): one draw call each
  let pools!: THREE.Mesh;
  // (the lamps' share at the swap: small, for the pools' own curve is full from about a sixth of it, mats.ts litGrain)
  const POOL_AT_CAR = 0.022;
  {
    const heads = kit.emitters.filter((e) => e.ch === 1 && (e.down ?? 0) > 1.5);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(heads.map((e) => [e.x, e.y + 0.08, e.z]).flat(), 3)); g.computeBoundingSphere();
    const p = new THREE.Points(g, mats.glow); p.name = 'lot-glow'; p.renderOrder = 5; world.add(p);
    const P: number[] = [], U: number[] = [];
    // (bar-people graphics pass 1, 2026-12-01) each pool 1.8 times the pole's height across its radius, from 1.1: the
    // pool texture fades to a quarter at 60% of the radius, so a 6 m pole lit a patch about 4 m round its foot and the
    // aisles between the poles (12.5 m apart) read black on a phone after dark; now about 6.5 m, the median's pools
    // meeting. The same seven quads (no triangles added), a little more fill
    for (const e of heads) { const r = 1.8 * e.y, h = 0.03;   // (2026-12-23: at 5 cm the sheet of light lay over the shoes standing in it, and dark ones read as glass. At 1.2 cm it lay under the street, whose asphalt is at 2: only the depth offset held it up, and that halves at twice the pixels, so on a phone the street at your feet went black: tests/lot-lamps.mjs. At 3.8 cm with the paint's offset it lay over the Rovente's low sill from three metres. Now 3 cm and the asphalt's own offset: a centimetre over it, and the painted lines under it write no depth)
      P.push(e.x - r, h, e.z - r, e.x - r, h, e.z + r, e.x + r, h, e.z + r, e.x - r, h, e.z - r, e.x + r, h, e.z + r, e.x + r, h, e.z - r); U.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); pg.computeBoundingSphere();
    pools = new THREE.Mesh(pg, mats.pool); pools.name = 'lot-pools'; pools.renderOrder = 4; world.add(pools);
    for (const m of [...worldMeshes, ...streets.near.meshes, ...streets.far.meshes]) if (m.name.includes('markings')) m.renderOrder = 1;   // (after the ground they lie on: they write no depth, mats.ts)
  }
  // the walls the overhead view cuts away, the roof and ceiling it hides
  for (const id of Object.keys(venue.walls)) { const w = venue.walls[id]; w.full = ['wall-' + id, 'glass-' + id, 'mirror-' + id].map(byName).filter(Boolean) as THREE.Object3D[]; w.cut = ['cut-' + id].map(byName).filter(Boolean) as THREE.Object3D[]; for (const o of w.cut) o.visible = false; }
  { const board = byName('unit-wordmark-north'); if (board && venue.walls.north) venue.walls.north.full.push(board); }   // the lot board goes with its wall
  const roof = byName('host-roof')!, ceiling = byName('unit-ceiling')!;
  // our 10 street trees, in up to 4 instanced meshes (the game's own palms and shade trees, as Lot 57 plants them)
  let treeGroup = plantTrees(def.trees, quality); scene.add(treeGroup);
  await turn();
  // parked cars and your car
  const carQuality = (qq: Quality) => PRESET[qq].cars;
  /** every texture an object's materials use */
  const texturesOf = (root: THREE.Object3D) => {
    const out = new Set<THREE.Texture>();
    root.traverse((o) => { const m = o as THREE.Mesh; if (!m.material) return; for (const mt of Array.isArray(m.material) ? m.material : [m.material]) for (const v of Object.values(mt)) if (v && (v as THREE.Texture).isTexture) out.add(v as THREE.Texture); });
    return out;
  };
  /** release a replaced avatar: the people builder's dispose() frees its geometries and materials, but not its
   *  skeleton's bone texture or the textures its materials hold, so the page frees those itself (a texture the new
   *  body also uses, a builder's cached one, is kept) */
  const disposePerson = (old: Person, keep: Person) => {
    const kept = texturesOf(keep.group), skeletons = new Set<THREE.Skeleton>();
    const textures = texturesOf(old.group);
    old.group.traverse((o) => { const sm = o as THREE.SkinnedMesh; if (sm.isSkinnedMesh && sm.skeleton) skeletons.add(sm.skeleton); });
    old.dispose();
    for (const sk of skeletons) sk.dispose();
    for (const t of textures) if (!kept.has(t)) t.dispose();
  };
  /** release replaced parked cars: ParkedCars.dispose() (parked.ts) frees the instance buffers and its contact patch's
   *  material only, but each ParkedCars builds its own model geometries (the game's trafficParts makes new ones on
   *  every call) */
  const disposeParked = (pc: ParkedCars) => {
    pc.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
    pc.dispose();
  };
  /** release a replaced your-car: every geometry it was built with, and the materials made for it alone (the unlit
   *  copies of its lamps and its contact patch's; the ones lot.ts lists in userData.own and stepPaints, which are in
   *  userData.materials too), never the car builder's shared ones (userData.materials) */
  const disposeCar = (g: THREE.Object3D) => {
    const shared = new Set(Object.values((g.userData.materials ?? {}) as Record<string, THREE.Material>));
    const own = new Set<THREE.Material>([...(g.userData.own ?? []), ...(g.userData.stepPaints ?? [])] as THREE.Material[]);
    g.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      m.geometry.dispose();
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (!shared.has(mt)) own.add(mt);
    });
    for (const mt of own) mt.dispose();
  };
  // (2026-12-08, the owner: the lot more HD) at HD and Ultra the cars past the detailed ones are the game's phone
  // models, not 150-triangle boxes. (2026-12-09, the owner's phone at Low: "Render the outside cars too and make them
  // look more hd and crisp") Low no longer has boxes either: the cars past the nearest four are the same traffic models
  // at their far level ('lod', about 1,250 triangles), so no car is a dark stand-in at any quality; every car has
  // five-spoke rims up close and a soft contact shadow, and the lamps ride with the trim (the bar's own parked.ts)
  const farCars = (qq: Quality): true | 'lod' => (qq !== 'low' ? true : 'lod');
  let parked = new ParkedCars(def.parking.stalls, carQuality(quality), 0, farCars(quality), arrival, true);
  await run(parked.steps(), turn);
  parked.group.userData.group = 'parked'; scene.add(parked.group);
  const instancesInView = venueInstances(scene, camera, (pack) => { pack(parked.group); pack(treeGroup); });
  let parkedFill: [number, number] = [0, 0];
  await turn();
  const choice = readDriver(q);
  const carId = yourCarId(choice.car);
  let mine = await run(yourCarSteps(site.yourStall, carId, embed?.paint, PRESET[quality].people, embed?.doors, embed?.doorCard), turn);
  lightParkedPlayer(mine.group);
  mine.group.userData.group = 'your-car'; scene.add(mine.group);
  await turn();
  const visitors = arrival && await run(lotVisitorsSteps(arrival, F.origin, scene, 'bar'), turn);
  building.push(parked); if (visitors) building.push(visitors);
  const carBox = new THREE.Box3().setFromObject(mine.group), carSize = carBox.getSize(new THREE.Vector3());
  const paintHex = (() => { let c = 0xb8b8b8; mine.group.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if ((o as THREE.Mesh).isMesh && mm && o.name.includes('paint') && mm.color) c = mm.color.getHex(); }); return c; })();
  const standinMat = mats.standin.clone(); standinMat.color.setHex(paintHex);
  const standin = new THREE.Mesh(standInGeometry(Math.max(carSize.x, carSize.z), Math.min(carSize.x, carSize.z)), standinMat);
  standin.name = 'your-car-standin'; standin.userData.group = 'your-car-standin'; standin.castShadow = true; standin.receiveShadow = true; standin.userData.cast = true;
  standin.position.set(site.yourStall.x, 0, site.yourStall.z - 0.15); standin.rotation.y = site.yourStall.face; standin.visible = false;
  scene.add(standin);
  await stage();

  // ------------------------------------------------------------------------------------------ colliders, walk grid
  const set = new ColliderSet();
  const treeCols = def.trees.map((t) => circ(t.x, t.z, t.kind === 'palm' ? 0.36 : 0.3, 'tree', true));
  set.add(...streets.colliders, ...venue.colliders, ...lot.colliders, ...outside.colliders, mine.collider, ...venue.closedOnly, ...treeCols);
  // your car's driver's door (2026-12-21): the crossing's timeline, a butterfly's hold beside the car, the bay's limit
  const ownCollider = mine.collider;
  let carDoor = walkDoor(mine.door, mine.group, { crossing: embed?.crossing, sound: embed?.doorSound, reduced, set, own: ownCollider });
  const rings: P2[][] = [def.edge, lot.aisleRibbon, venue.region.front, venue.region.patio, venue.region.walk, venue.region.apron, venue.region.interior];
  // A local arrival can be at the Claudina curb. Keep a path beside
  // the parked car to the court drives, with the existing solid borders.
  const curbRing = (a: { x: number; z: number }): P2[] | null => {
    if (a.x <= -6603) return null;
    const east = Math.max(a.x + 3, -6597);
    const north = Math.min(a.z - 3, -9398), south = Math.max(a.z + 3, -9360);
    return [toL(-6604, north), toL(east, north), toL(east, south), toL(-6604, south)];
  };
  const curb = arrival && !ahead ? curbRing(arrival) : null;
  if (curb) rings.push(curb);
  let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
  for (const r of rings) for (const [x, z] of r) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
  // (not parked yet: room for that kerb, wherever along it you will stop)
  if (ahead) for (const [gx, gz] of [[-6550, -9415], [-6550, -9275]]) { const [x, z] = toL(gx, gz); bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
  const grid = new WalkGrid(Math.floor(bx0 - 3), Math.floor(bz0 - 3), Math.ceil(bx1 + 3), Math.ceil(bz1 + 3));
  for (const r of rings) grid.fillPoly(grid.region, r);
  for (const c of venue.region.cut) grid.fillPoly(grid.region, c, 0);            // the lane and the flap: staff only
  for (const r of venue.region.raised) grid.fillPoly(grid.raised, r);
  for (const r of outside.raised) grid.fillPoly(grid.raised, r);              // the lot's raised centre walkway
  grid.fillPoly(grid.raised, venue.region.rampLow, 0);                             // the kerb ramp: one step at its midline
  // (2026-12-08, the owner) people scattered round the lot (lotfolk.ts): standers and walkers, ambient only
  // (2026-12-08, two doors) the lot's walkers head for the back door, the lot's own way in
  const lotFolk = new LotFolk(grid, def.parking.stalls, [lot.spawn], L(...BACK_OUT), () => parked.colliders);
  scene.add(lotFolk.group);
  building.push(lotFolk);
  // (owner, 2026-12-08) the security guard beside the back door while the bar is open: a body you walk round, as the lot's
  // standers are (guard.ts)
  const guardCol = (() => { const [x, z] = L(GUARD_AT[0], GUARD_AT[1]); return circ(x, z, 0.3, 'person', true, true); })();
  const guardCol2 = (() => { const [x, z] = L(GUARD_MAIN[0], GUARD_MAIN[1]); return circ(x, z, 0.3, 'person', true, true); })();
  const refreshDynamic = () => { set.all = set.all.filter((o) => !o.dyn || venue.closedOnly.includes(o)); for (const c of parked.colliders) set.all.push(c); for (const c of lotFolk.colliders) set.all.push(c); if (open) { set.all.push(guardCol); if (VV_SHUT) set.all.push(guardCol2); } set.rebuild(); grid.computeFree(set, true); };
  set.rebuild(); grid.computeFree(set);
  await stage();

  // ------------------------------------------------------------------------------------------ you
  // Your driver: LOD 1 at the preset's people quality; at HD and Ultra the close-up LOD 0 for third person, built once
  // and never during play (during loading if the page opens at HD or Ultra; behind the switch's sheet if you pick one
  // later). (2026-11-16, cast repair: it was Ultra only, so at HD your own character 2.2 m from the camera was drawn
  // with LOD 1's coarse face and the inner top showing through an open jacket; Lot 57 already used LOD 0 at HD. Low
  // keeps LOD 1, the phone budget, as Lot 57 does.)
  const wantsLod0 = (qq: Quality) => qq !== 'low';
  const personOpts = driverPerson(choice);
  if (choice.character) keepFaces([choice.character as FaceId]);
  let person: Person | null = null, lod0Ready = false, avDirty = true;
  /** what applyAvatar last ran for (compared field by field each frame; no string is built) */
  const avLast = { view: '', lod0: false, quality: '', hide: false, game: '' };
  const buildAvatar = (qq: Quality) => {
    const old = person;
    // (bar-people graphics pass 1, 2026-12-01) at Low, where your LOD 1 is what third person shows: the hands on their
    // own 16 mm mesh and the hem, cuffs and collar cut clean (they were pointed blobs, and a ragged grey fringe where
    // the shirt met the trousers); about 1.8k triangles more for the default driver (7.8k to 9.6k; 12 mm hands were
    // 0.8k more again, and the Low frame's room is the crowd's), a cast member's own look already cuts its lines. HD
    // and Ultra show LOD 0 in third person, so their LOD 1 is as before
    const fine = PRESET[qq].people === 'phone' ? { handStep: AVATAR_HAND_STEP, cleanLines: true } : {};
    person = buildPerson({ ...personOpts, ...fine, quality: PRESET[qq].people, lod: 1 as const });
    // The opt-in driver owns one skinned body. Build it at his selected
    // quality before warmup and keep it across camera changes.
    if (person.group.userData.realChad) { person.setLod(0); dressForVenue(person.group, qq === 'low'); }
    person.group.userData.group = 'avatar';
    scene.add(person.group);
    if (old) { scene.remove(old.group); disposePerson(old, person); }
    lod0Ready = false; avDirty = true;
    return person;
  };
  const buildLod0 = () => { const p = person; if (!p || lod0Ready) return; p.setLod(0); markRetroSkip(p); if (!p.group.userData.realChad) p.setLod(1); lod0Ready = true; avDirty = true; };
  const markRetroSkip = (p: Person) => p.group.traverse((o) => { if (o.name === 'hair-cap' || o.name === 'hair-cards') o.userData.retroSkip = true; });
  building.push(buildAvatar(quality));
  await stage();
  if (wantsLod0(quality)) buildLod0();
  await stage();
  const player = new BarPlayer(set, grid, (x, z) => grid.isRoad(x, z), def, F);
  // the third-person camera stays under the patio's ceiling (2.97 m) and the front's awning (3.2 m at its edge)
  player.doorways = venue.doors.filter((d) => d.id !== 'gate').map((d) => L(d.centre[0], d.centre[1]));   // (the patio gate is no doorway: open air either side)
  player.canopies = [
    { poly: [[PATIO.out.u0 - 0.3, PATIO.out.v0 - 0.4], [PATIO.out.u1 + 0.3, PATIO.out.v0 - 0.4], [PATIO.out.u1 + 0.3, southWallV(PATIO.out.u1)], [PATIO.out.u0 - 0.3, southWallV(PATIO.out.u0)]], capY: 2.68 },
    { poly: [fd(-0.2, 0.2), fd(1.2, 0.2), fd(1.2, 10.25), fd(-0.2, 10.25)], capY: 2.95 },
  ];
  player.eye = eyeHeight(personOpts);
  player.reducedMotion = reduced; calmCloth(reduced);
  player.person = person;
  const startAt = q.get('at')?.split(',').map(Number);
  if (startAt && startAt.length >= 2) { const [lx, lz] = toL(startAt[0], startAt[1]); player.place(lx, lz); }
  else player.place(lot.spawn.x, lot.spawn.z);
  // You get out looking at our name: the board on the courtyard wall, the wall that faces your stall (owner,
  // 2026-11-30). The front and its wordmark face east, edge-on from here, so aiming at them showed the blank wall.
  // Aimed from where you stand: the first clock fills the lot, and the parked cars can move you a step from the
  // door (the rescue in applyClock), so it is aimed again after that.
  /** the look you arrived with (up at the board) eases back to level once you walk, and a touch down indoors on an
   *  upright phone, where the ceiling filled the top two fifths of the screen (the tour, 2026-12-01); moving the look
   *  yourself, a pose or a test's look ends it */
  let levelLook = false;
  const aimStart = () => {
    const boardY = LOT_SIGN.y0 + (LOT_SIGN.u1 - LOT_SIGN.u0) / LOT_SIGN_ASPECT / 2;
    const ne = L((LOT_SIGN.u0 + LOT_SIGN.u1) / 2, LOT_SIGN.v), neD = Math.max(4, Math.hypot(ne[0] - player.x, ne[1] - player.z));
    player.yaw = q.has('yaw') ? (Number(q.get('yaw')) * Math.PI) / 180 : Math.atan2(ne[0] - player.x, ne[1] - player.z);
    player.pitch = q.has('pitch') ? (Number(q.get('pitch')) * Math.PI) / 180 : Math.min(0.3, Math.atan2(boardY - player.eye, neD));
    player.heading = player.yaw;
    levelLook = !q.has('pitch');
  };
  aimStart();
  let view: BarView = (['first', 'third', 'overhead'].includes(q.get('view') ?? '') ? q.get('view') : 'first') as BarView;
  player.view = view === 'overhead' ? 'first' : view;
  const overhead = new OverheadCamera();
  const blend = new OverheadBlend();
  {
    const c = L(15, 8); overhead.target.set(c[0], 0.5, c[1]);
    overhead.yaw = F.yawFromFrame(0, 1); overhead.dist = 22;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const r of rings) for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    overhead.box = { x0, x1, z0, z1 }; overhead.reducedMotion = reduced;
  }

  // ------------------------------------------------------------------------------------------ the clock and the crowd
  let live = !(q.has('day') || q.has('hour'));
  let clock: C.ClockState = live ? C.liveClock() : { day: C.parseDay(q.get('day') ?? 'Sat'), hour: clamp(Number(q.get('hour') ?? 21), 0, 23.99) };
  let simDate = C.anaheimDate(clock.day, clock.hour);
  let driveSky = embed?.sky;                         // the drive's light, till the player sets a clock here
  let open = false, night = 0, share = 0, level: 'Open' | 'Closed' = 'Closed', bladeN = 3, bladeT = 0;
  let composer: EffectComposer | null = null, bloom: UnrealBloomPass | null = null, gtao: GTAOPass | null = null;
  // (2026-12-09) no silent black screen: a preset this device can't draw steps down one, with a toast (renderguard.ts)
  const guard = new RenderGuard(renderer, () => !!composer && !barLook.retroOn);
  const tuneBloom = () => { if (!bloom) return; bloom.threshold = lerp(4.5, 0.88, night); bloom.strength = lerp(0.12, 0.34, night); };
  const hud = track(() => new Hud());
  const barHud = track(() => new BarHud(hud));
  const S = def.schedule;
  const fillShare = () => (open ? clamp(0.12 + share * 0.92, 0, 0.96) : 0.05);
  // S2a: the life-sim layer (venues/sportsbar/life.ts); made here because the crowd's x1.25 reads its TV schedule
  const life = new BarLife(def);
  const parkingCall = () => life.visits.parked(line => hud.caption('Guest in the lot', line, 3.5));
  /** the real lights' levels follow the clock too (S4's repair: they were set only on a change of graphics, so a page
   *  loaded at noon kept Ultra's patio lights off after a set clock moved it to the night); set once the lights exist */
  let relight = () => {};
  const lastCall = new LastCall(player, venue.closedOnly, (x,z) => {
    const [u,v] = F.toFrame(x,z);
    return def.indoor(u,v) || (u>PATIO.out.u0 && u<PATIO.out.u1 && v<0.3 && v>PATIO.out.v0);
  });
  const setAccess = (unlocked:boolean) => {
    for (const d of venue.doors) d.collider.on = !unlocked;
  };
  /** (owner, 2026-12-28: the fast day and night) as at Diamond Boulevard (onfoot/main.ts): open at every hour while the clock runs
   *  or the drive holds one; the lamps follow the sky a little at a time */
  const allHours = () => live || (!!embed && driveSky !== undefined);
  const lightAt = () => {
    lampsAt = night;
    setBarNight(mats, night, open, quality !== 'low'); stepLight('bar', !!env.film, night, quality === 'ultra');
    nightCity.light(env);
    barLook.setNight(night, open, env.sunDir.y, env.daylight, env.asDrive || !!env.film); parkedLampsAt(night);
    tuneBloom(); relight();
  };
  const placeLine = () => hud.setPlace(C.fmtClock(clock), allHours() ? 'Open' : open ? `Open till ${Sch.closesAt(S, clock.day, clock.hour)}` : `Closed · opens ${Sch.opensAt(S, clock.day, clock.hour)}`, allHours());
  let lampsAt = -1;
  const followClock = () => {
    const n = Math.pow(1 - env.daylight, 0.75);
    if (n !== night && (Math.abs(n - lampsAt) > 0.0025 || n === 0 || n === 1)) { night = n; lightAt(); lotFolk.setClock(open, night, parkedFill[1]); barLook.follow(cubeAt, night); }
  };
  const applyClock = (firstTime = false, tick = false) => {
    const wasOpen = open;
    if (live) clock = C.liveClock();
    simDate = live ? gameNow() : C.anaheimDate(clock.day, clock.hour);
    // (owner, 2026-12-08 ~8 PM PT) the steady crowd: open or closed is all the clock decides for the room. The share (what
    // the staff plan, the parked cars and the service read) is the steady target over the fictional capacity
    open = allHours() || Sch.isOpen(S, clock.day, clock.hour); share = open ? crowdTarget(0) / S.capacity : 0; level = open ? 'Open' : 'Closed';
    life.syncClock(!firstTime && !tick);
    // a set clock: what was on screen (a toast, a caption) belonged to the old time (the live clock's own minute
    // ticks don't count)
    if (!firstTime && !tick) life.clearMessages();
    env.setVenueTime(simDate, driveSky);
    night = Math.pow(1 - env.daylight, 0.75);
    lightAt();
    if (!firstTime) barLook.bake(cubeAt, night);
    const closing = lastCall.closing(wasOpen,open);
    setAccess(open || lastCall.active);
    mats.bladeSign.draw(bladeN, open ? null : `opens ${Sch.opensAt(S, clock.day, clock.hour)}`);
    // parked cars: Lot 57's share rule and seed (L6), divided by the fill bias its rule gives these stalls
    parkedFill = [Math.min(1, fillShare() / site.fillBias), allHours() ? 620 : clock.day * 100 + Math.floor(clock.hour)];     // (the running clock: the same cars all day)
    parked.fill(...parkedFill);
    parked.update(player.x, player.z, true);
    lotFolk.setClock(open, night, parkedFill[1]);
    refreshDynamic();
    placeLine();
    barHud.setCrowdOpen(open);
    if (closing) {
      life.cancelForClosing();
      const path = lastCall.walk(lot.door.x, lot.door.z);
      showPath(path);
      hud.toast(`Last call · ${BAR_NAME} is closed · ${path ? 'Walking to your car' : 'Leave through the front door'}`, 5);
    } else if ((open || firstTime) && player.clearance(player.x, player.z) < RADIUS - 0.02 && !player.seat) {
      player.place(player.x, player.z); player.rescues++;
    }
  };
  applyClock(true);
  if (!startAt) aimStart();                      // (a page opened at a set spot keeps the direction it was given)

  // ------------------------------------------------------------------------------------------ the lights and the look
  const realLights: THREE.Light[] = [];
  const poolSpots: (THREE.SpotLight | null)[] = [null, null];
  const vis = new Visibility({
    def, frame: F, parked: () => parked, yourCar: () => mine.group, standin,
    roots: () => [world, streets.near.group, streets.far.group, treeGroup, parked.group, mine.group, standin],
    pool: venue.pool.map((p, i) => ({ meshes: [p.table, p.light], get light() { return poolSpots[i]; } })) as { meshes: THREE.Mesh[]; light: THREE.SpotLight | null }[],
    sun: env.sun,
  });
  const makeLights = (qq: Quality) => {
    for (const l of realLights) { scene.remove(l); if ((l as THREE.SpotLight).target) scene.remove((l as THREE.SpotLight).target); l.dispose(); }
    realLights.length = 0; poolSpots[0] = poolSpots[1] = null;
    const P = PRESET[qq]; if (!P.lights) return;
    // HD: the two pool pendants as spot lights, a TV-wall fill and the back bar; Ultra adds rect-area lights for the TV
    // wall's glow and the back bar, and the pool spots cast shadows of their own table and lamp only
    for (const [i, s] of venue.insideLights.entries()) {
      if (s.kind === 'pool') {
        const l = new THREE.SpotLight(0xffd6a0, 0, 7, 0.75, 0.55, 2); l.position.set(s.x, s.y, s.z); l.target.position.set(s.x, 0, s.z);
        l.castShadow = qq === 'ultra'; if (l.castShadow) { l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.0004; l.shadow.camera.near = 0.3; l.shadow.camera.far = 4; }
        scene.add(l, l.target); realLights.push(l); poolSpots[i] = l;
      } else { const l = new THREE.PointLight(s.kind === 'fill' ? 0xb8c8ff : 0xffc890, 0, s.kind === 'fill' ? 7 : 6, 2); l.position.set(s.x, s.y, s.z); scene.add(l); realLights.push(l); }
    }
    if (qq === 'ultra') {
      // (2026-12-08) the big screen and the back bar on the party wall at the west end
      const tv = L(29.5, 9.65), back = L(29.3, 9.65);
      // S4's second repair (the art review: Ultra wasn't a clear step over HD): the TV wall's glow the size of the screen
      // wall (6 m x 2.4 m, it was 3.2 x 1.8), a little lower and aimed down at the standing area, so the pitches' green
      // light washes the floor and the crowd in front of the screens after dark
      const r1 = new THREE.RectAreaLight(0x8ee8b0, 0, 6.0, 2.4); r1.name = 'tv-glow'; r1.position.set(tv[0], 2.2, tv[1]); r1.lookAt(...((): [number, number, number] => { const t = L(25.0, 9.65); return [t[0], -0.3, t[1]]; })());
      const r2 = new THREE.RectAreaLight(0xffc890, 0, 11, 0.4); r2.name = 'back-bar'; r2.position.set(back[0], 2.4, back[1]); r2.lookAt(...((): [number, number, number] => { const t = L(26.0, 9.65); return [t[0], 1.2, t[1]]; })());
      scene.add(r1, r2); realLights.push(r1, r2);
      for (const h of [[2.6, -4.0], [9.75, -0.55]] as P2[]) { const [x, z] = L(h[0], h[1]); const l = new THREE.PointLight(0xff9a50, 0, 5, 2); l.position.set(x, 2.2, z); scene.add(l); realLights.push(l); }
    }
  };
  const lightLevels = () => {
    for (const l of realLights) {
      const inside = !(l instanceof THREE.PointLight && l.color.getHex() === 0xff9a50);
      const k = inside ? (open ? 1 : 0) : open ? night : 0;
      // S4's repair: Ultra's TV-wall glow up (2.2 to 3.6 after dark), so the screens' light reads on the standing crowd
      // (S4's second repair: the TV glow 3.6 to 2.7 after dark but over 2.5 times the area, the back bar's 2.2 to 3.4, so the
      // clearcoat on the bar top catches it)
      // (S4's fourth pass, the art review: the glow's day floor of 2.0 flooded the floor green at noon and golden hour;
      // it now follows the night, 0.25 by day to 2.7 after dark)
      if (l instanceof THREE.SpotLight) l.intensity = 9 * k; else if (l instanceof THREE.RectAreaLight) l.intensity = (l.name === 'tv-glow' ? 0.25 + 2.45 * night : 3.4) * k; else if (l instanceof THREE.PointLight) l.intensity = (inside ? 4 : 6) * k;
    }
  };
  relight = lightLevels;
  let farMode = PRESET[quality].far;
  // the walls the overhead view can cut, with their midpoints and outward normals in local metres, worked out once:
  // setOverheadCut runs every frame in the overhead view and allocates nothing
  const cutWalls = Object.entries(venue.walls).map(([id, w]) => { const [x, z] = L(w.mid[0], w.mid[1]), [nx, nz] = F.dirToLocal(w.out[0], w.out[1]); return { id, w, x, z, nx, nz }; });
  const cutState: Record<string, boolean> = {};
  let retroRoom: ReturnType<typeof batchRetroRoom> | undefined;
  const setOverheadCut = () => {
    // Cut only while the blended camera is above the wall line: going up, the walls and ceiling stay for the first,
    // eye-level fifth of the blend instead of popping out before the camera rises; coming down, they return for its
    // last fifth (review 2026-12-16).
    const cutaway = view === 'overhead' ? (!blend.active || blend.progress > 0.2) : (blend.active && blend.progress < 0.8);
    for (let i = 0; i < cutWalls.length; i++) {
      const cw = cutWalls[i], c = cutaway && overhead.facing(cw.x, cw.z, cw.nx, cw.nz);
      cutState[cw.id] = c;
      for (let k = 0; k < cw.w.full.length; k++) cw.w.full[k].visible = !c;
      for (let k = 0; k < cw.w.cut.length; k++) cw.w.cut[k].visible = c;
    }
    ceiling.visible = !cutaway;
    retroRoom?.update();
    roof.geometry.setDrawRange(0, ceiling.visible ? Infinity : venue.hostRoofCorners);
    return cutState;
  };
  let cutNow: Record<string, boolean> = {};
  let firstReflection = false;
  const applyQuality = (qq: Quality, rebuildPeople: boolean) => {
    const P = PRESET[qq];
    quality = qq;
    retroRoom?.dispose();
    retroRoom = undefined;
    applyDetail(qq);
    lotFolk.setQuality(qq); refreshDynamic();
    const mobile = walkingPhone(), mobileUltra = mobile && qq === 'ultra';
    const pr = venueRatio('stoppage', quality, mobile, innerWidth, innerHeight, clamp((devicePixelRatio || 1) * P.scale, P.minPR, P.maxPR), walkingLean());
    const { screenAA, shadowLimit } = venueBuffers('stoppage', mobile, innerWidth, innerHeight, pr, walkingLean());
    env.setQuality(Math.min(shadowLimit, P.shadows), camera.far);
    // (2026-12-28) out of the drive on High or Ultra: the drive's own film sky, light and haze here too (Environment.setFilm)
    env.setFilm(!!driveSky && qq !== 'low'); stepLight('bar', !!env.film, night, qq === 'ultra');
    if (mobile && P.shadows) {
      // Keep the full sun box at either resolution, including an Ultra to HD switch.
      const half = mobileUltra ? 44 : 32;
      const sc = env.sun.shadow.camera;
      sc.left = sc.bottom = -half; sc.right = sc.top = half;
      sc.updateProjectionMatrix();
    } else if (!P.shadows && env.sun.shadow.map) {
      // Environment disables the sun on Low but keeps the previous target until another shadowed preset.
      env.sun.shadow.map.dispose();
      env.restoreShadows();
    }
    renderer.shadowMap.enabled = P.shadows > 0;
    if (composer) releaseVenueComposer(composer, gtao, bloom, barLook.grade);
    composer = null; bloom = null; gtao = null;
    buffer.resize(innerWidth, innerHeight, pr);
    firstReflection = !!embed?.crossing && !embed.crossing.presented;
    if (P.post) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      // A second full multisampled HDR surface at phone density costs
      // 61 MiB at 393×852. Resolve edges in display space instead.
      const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: screenAA ? 0 : P.msaa });
      const c = new EffectComposer(renderer, rt);
      // The cloned target, rt2, receives the 3D scene. Only fullscreen passes write to rt1.
      c.renderTarget1.samples = 0;
      c.renderTarget1.depthBuffer = false;
      c.addPass(new RenderPass(scene, camera));
      if (P.ao && !walkingLean()) {
        // S4's repair: a wider radius and a stronger blend, so the contact shading under feet, tables and stools and
        // in the corners reads in the frame (the defaults, 0.25 m and 0.8, barely showed beside HD)
        // (S4's second repair: stronger again, radius 0.5 to 0.65 m and scale 1.3 to 1.6, the art review's "a stronger
        // GTAO contact"; the denoise's radius 4 to 8 px, as 0.8 m left grainy dark halos round the guests' feet)
        // (S4's fourth pass, the art review: grainy dark halos still round the guests' feet and the stool bases: the
        // thickness 1.8 to 1.0, so a body no longer shades the floor well behind it, the scale 1.6 to 1.4, 24 samples a
        // pixel (16), and the denoise 24 samples over 3 rings, more tolerant of luma and depth steps)
        // (S4's fifth pass, the art review again: the grain round the feet was still there in a third-person frame at the
        // door. Tried on the live pass at the door, frozen, four settings side by side: thickness 1.0 to 0.4 and scale 1.4
        // to 1.0, so a body darkens only the floor right at its feet, and the denoise 32 samples over 4 rings within 6 px
        // and more tolerant of normal steps (6): the speckled halo is gone, a soft contact shade stays)
        gtao = new GTAOPass(scene, camera, size.x, size.y); gtao.blendIntensity = 1; gtao.updateGtaoMaterial({ radius: 0.55, thickness: 0.4, scale: 1.0, samples: 24 }); gtao.updatePdMaterial({ radius: 6, samples: 32, rings: 4, lumaPhi: 10, depthPhi: 10, normalPhi: 6 }); c.addPass(gtao);
        // the AO's own normal and depth pass draws every visible mesh opaque with a normal material: the overlays
        // that write no depth (the lot's light pools, glass, blob shadows, the wordmark) would read as solid
        // surfaces there, and a mesh with no normals (the pools, the game's mountain ring) reads as a surface
        // facing nowhere: the lot under the pools went near black at Ultra, and the mountains dark slate (S1).
        // Those sit out that pass; the AO then shades what is behind them, as the eye sees it.
        const g = gtao, base = g.overrideVisibility.bind(g);
        // Both filters read depth from the normal pass's depth texture.
        g.gtaoRenderTarget.depthBuffer = g.pdRenderTarget.depthBuffer = false;
        if (pr > 1) compactVenueAO(g, renderer);
        if (mobileUltra) phoneOcclusion(g);
        g.overrideVisibility = () => {
          base();
          scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !m.visible) return; const mt = m.material; if (!m.geometry.attributes.normal || (!Array.isArray(mt) && !mt.depthWrite)) m.visible = false; });
        };
      }
      if (P.bloom) {
        bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.32, 0.55, 0.88);
        guardGlow(bloom);
        if (pr > 1) shareFirstBloom(bloom);
        bloom.renderTargetBright.depthBuffer = false;
        for (const target of [...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) target.depthBuffer = false;
        tuneBloom(); c.addPass(bloom);
      }
      c.addPass(new OutputPass());
      if (screenAA) c.addPass(venueFXAA());
      if (!barLook.disposed) c.addPass(barLook.grade);                         // S4: the grade, in display space (look.ts)
      c.setPixelRatio(pr); c.setSize(innerWidth, innerHeight);
      composer = c;
      // Checking allocates both full-sized targets (including MSAA). On the
      // street these must wait for the driving renderer to retire.
      if (!firstReflection) { guard.checkTarget(c.renderTarget2); guard.checkTarget(c.renderTarget1); }
    }
    guard.soon();
    makeLights(qq); lightLevels();
    setLotNeonLook(lotNeon, qq === 'low');
    setBarNight(mats, night, open, qq !== 'low');           // (VV pass 4: the interior's day level follows the shadow map)
    if (rebuildPeople) {
      buildAvatar(qq); player.person = person;
      // the trees' instanced meshes go (their instance buffers); their geometries and materials are the game's cached
      // Props ones, kept for the next switch
      scene.remove(treeGroup); for (const c of treeGroup.children) (c as THREE.InstancedMesh).dispose(); treeGroup = plantTrees(def.trees, qq); scene.add(treeGroup);
      scene.remove(mine.group); disposeCar(mine.group);
      mine = yourCar(site.yourStall, carId, embed?.paint, P.people, embed?.doors, embed?.doorCard);
      lightParkedPlayer(mine.group);
      mine.group.userData.group = 'your-car'; scene.add(mine.group);
      carDoor = walkDoor(mine.door, mine.group, { crossing: embed?.crossing, sound: embed?.doorSound, reduced, set, own: ownCollider });
    }
    // the far set: simple at Low and HD, full at Ultra (switching rebuilds the far batches)
    if (P.far !== farMode) { const f = streets.rebuildFar(P.far); f.group.userData.group = 'far streets'; scene.add(f.group); cullFarStreets(f.group, camera); farMode = P.far; }
    if (parked.quality !== carQuality(qq) || parked.farDetail !== farCars(qq)) {
      // the same cars in the same stalls (same seed), built from the other set of models
      scene.remove(parked.group); disposeParked(parked);
      parked = new ParkedCars(def.parking.stalls, carQuality(qq), 0, farCars(qq), arrival); parked.group.userData.group = 'parked'; scene.add(parked.group);
      parked.fill(...parkedFill); refreshDynamic();
    }
    avDirty = true;
    hud.setQuality(qq);
    vis.update(camera, view, qq, nearPoint(), true);
    vis.applyCasting(qq);
    if (person?.group.userData.realChad) dressForVenue(person.group, qq === 'low');
    life.setQuality(qq, rebuildPeople);
    barLook.setQuality(qq);
    if (qq === 'low' && barLook.retroOn) retroRoom = batchRetroRoom(world);
    if (!firstReflection) barLook.bake(cubeAt, night);
    sound.setQuality(qq);
    if (!embed?.crossing || embed.crossing.presented) compileVenue(renderer, scene, camera);   // (unseen: warmLot compiles it, a few programs at a time)
  };
  /** the point the parked cars' near set is taken round: the overhead's target, or the camera (one object, reused) */
  const _near = { x: 0, z: 0 };
  const nearPoint = () => { if (view === 'overhead') { _near.x = overhead.target.x; _near.z = overhead.target.z; } else { _near.x = camera.position.x; _near.z = camera.position.z; } return _near; };
  const onResize = () => {
    const P = PRESET[quality], pr = venueRatio('stoppage', quality, walkingPhone(), innerWidth, innerHeight, clamp((devicePixelRatio || 1) * P.scale, P.minPR, P.maxPR), walkingLean());
    const { screenAA, shadowLimit } = venueBuffers('stoppage', walkingPhone(), innerWidth, innerHeight, pr, walkingLean());
    if (composer && (composer.renderTarget2.samples !== (screenAA ? 0 : P.msaa) ||
        env.sun.shadow.mapSize.x !== Math.min(shadowLimit, P.shadows))) applyQuality(quality, false);
    buffer.resize(innerWidth, innerHeight, pr);
    composer?.setPixelRatio(pr); composer?.setSize(innerWidth, innerHeight); barLook.resize();
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  };
  track(() => addEventListener('resize', onResize));
  env.setFlareOccluders([], [], (o, d) => {
    const flat = Math.hypot(d.x, d.z); if (flat < 1e-3) return false;
    const Lr = 80, bx = o.x + (d.x / flat) * Lr, bz = o.z + (d.z / flat) * Lr;
    const t = set.ray(o.x, o.z, bx, bz, isTall);
    return t < 1 && o.y + (d.y / flat) * t * Lr < 5.4;
  });

  // ------------------------------------------------------------------------------------------ input, HUD, actions
  const bin = track(() => new BarInput(canvas, { stick: hud.stick, knob: hud.knob, car: hud.car }));
  const input = bin.input;
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 12).rotateX(-Math.PI / 2), mats.dots, 200);
  dots.count = 0; dots.renderOrder = 6; dots.name = 'path-dots'; dots.frustumCulled = false; scene.add(dots);
  const showPath = (p: P2[] | null) => {
    dots.count = 0; if (!p) return;
    const m4 = new THREE.Matrix4();
    for (let i = 1; i < p.length && dots.count < 200; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], len = Math.hypot(bx - ax, bz - az);
      for (let t = i === 1 ? 0.8 : 0; t < len && dots.count < 200; t += 0.8) { const x = ax + ((bx - ax) * t) / len, z = az + ((bz - az) * t) / len; m4.makeTranslation(x, grid.height(x, z) + 0.06, z); dots.setMatrixAt(dots.count++, m4); }
    }
    dots.instanceMatrix.needsUpdate = true;
  };
  const nearSeat = () => {
    let best: Seat | null = null, bd = 1.4;
    for (const s of venue.seats) { if (player.seat === s || life.crowd?.seatTaken(s.id)) continue; const d = Math.min(Math.hypot(s.ax - player.x, s.az - player.z), Math.hypot(s.x - player.x, s.z - player.z) + 0.2); if (d < bd) { bd = d; best = s; } }
    return best;
  };
  const nearCar = () => Math.hypot(lot.door.x - player.x, lot.door.z - player.z) < 2.6;
  /** (2026-12-29) at the patio's bar: Run the bar (src/game/bar), in the game itself (this page alone has none) */
  const nearBar = () => { if (!VV_SHUT || !embed) return false; const [u, v] = F.toFrame(player.x, player.z); return u > PATIO_BAR.u0 - 1.5 && u < PATIO.u1 && v > PATIO_BAR.v0 - 0.3 && v < PATIO_BAR.v1 + 0.3; };
  const avail: [string | null, string | null] = [null, null];
  const available = (): [string | null, string | null] => { avail[0] = player.seat ? 'Stand' : nearCar() ? 'Drive' : nearBar() ? 'Run the bar' : nearSeat() ? 'Sit' : life.guardOffer() ? 'Show ID' : null; avail[1] = life.second(); return avail; };
  const doAction = (which: 1 | 2): string | null => {
    const [a] = available();
    if (which === 2) return life.doSecond();
    if (which !== 1 || !a) return null;
    if (a === 'Stand') { player.stand(true); return 'stand'; }
    if (a === 'Run the bar') { window.dispatchEvent(new Event('ocu:bar')); return 'bar'; }
    if (a === 'Show ID') { life.showId(); return 'show-id'; }
    if (a === 'Sit') { const s = nearSeat(); if (s) { player.sit(s, true); hud.fadeHint(); return 'sit'; } return null; }
    if (a === 'Drive' && embed?.onDrive) { embed.onDrive(); return 'drive'; }
    if (a === 'Drive') { hud.toast(`To drive, open ${BAR_NAME} from the game.`, 4.5); return 'drive'; }
    return null;
  };
  /** the Car button (the owner, 2026-11-16: the bar's exit goes to the lot "accurately and seamlessly"): a tap walks
   *  you out to your car's door on a path, through the door and across the lot, with no fade and no jump; a second tap
   *  while that walk is on (or a long press) skips the rest of it */
  //  (2026-11-23 repair) "on the Car button's walk" is strict: it's the path that tap started, by identity, so a
  //  place(), a seat, a tap-to-go or any other goTo that replaces the path ends it, and a stale flag can never turn a
  //  first tap into a skip
  let carPath: P2[] | null = null, toCarAt = 0;
  const onCarWalk = () => carPath !== null && player.path === carPath;
  /** (test hook) the last few Car-button calls: skip, on the walk, a path, ms since the walk started, the queue */
  const carLog: { t: number; skip: boolean; onWalk: boolean; path: boolean; sinceMs: number; queued: string; did: string }[] = [];
  const walkToCar = (skip: boolean) => {
    const on = onCarWalk(), since = Math.round(performance.now() - toCarAt);
    const log = (did: string) => { carLog.push({ t: Math.round(performance.now()), skip, onWalk: on, path: !!player.path, sinceMs: since, queued: input.actions.join(','), did }); if (carLog.length > 24) carLog.shift(); };
    // (a second tap skips; one within 0.6 s of the first is the same tap seen twice, or a double tap, and is ignored)
    if (!skip && on && since < 600) { log('ignored'); return true; }
    if (skip || on) { log('skip'); carPath = null; player.place(lot.door.x, lot.door.z); player.yaw = site.yourStall.face + Math.PI; player.heading = player.yaw; player.resetCamEase(); showPath(null); return true; }
    carPath = null;
    const p = player.goTo(lot.door.x, lot.door.z); showPath(p);
    if (!p) hud.toast('No way through to your car from here.');
    else { carPath = player.path; toCarAt = performance.now(); hud.toast('Walking to your car · tap Car again to skip', 2.5); }
    log(p ? 'walk' : 'no-path');
    return !!p;
  };
  let preparingUltra = false;
  const setView = (v?: BarView | string) => {
    // (owner, 2026-12-08 ~8 PM PT) no view given (V, the gamepad): first and third person swap; from the top view, back
    // to the person view you had
    const nv: BarView = (['first', 'third', 'overhead'].includes(String(v)) ? v : view === 'overhead' ? player.view : nextView(view)) as BarView;
    if ((nv === 'overhead') !== (view === 'overhead')) {
      blend.begin(camera,reduced);
      if (nv === 'overhead') {
        overhead.moveTo({ target:new THREE.Vector3(player.x,0.5,player.z) });
        overhead.snap(); // one move from the current camera, not two competing eases
      }
    }
    view = nv; if (nv !== 'overhead') player.view = nv;
    bin.setOverhead(nv === 'overhead');
    barHud.setView(nv); avDirty = true;
    cutNow = setOverheadCut();
    return view;
  };
  barHud.setView(view); bin.setOverhead(view === 'overhead'); hud.setMotion(reduced);
  barHud.setUltra(ultraUnlocked);
  // (Show ID opens a modal card that takes the focus itself)
  hud.onAct = (w) => { if (doAction(w) !== 'show-id') canvas.focus(); };
  hud.onView = (v) => setView(v);
  barHud.onPersonView = (v) => { setView(v); };
  const switchQuality = (qq: Quality) => {
    if (qq === quality) return;
    const rebuild = PRESET[qq].people !== PRESET[quality].people;
    // every switch behind a still, labelled sheet, painted first (S3a: the live count moves and bodies are rebuilt
    // behind it); your avatar's close-up at Ultra too, never mid-walk
    const ultraNow = qq === 'ultra' && (rebuild || !lod0Ready);
    preparingUltra = true; barHud.busy(ultraNow ? 'Preparing Ultra…' : `Switching to ${LABEL[qq]}…`);
    requestAnimationFrame(() => requestAnimationFrame(() => { if (embed?.dead) return; applyQuality(qq, rebuild); if (wantsLod0(qq)) buildLod0(); barHud.busy(null); preparingUltra = false; }));
  };
  hud.onQuality = (q0) => { const qq = asQuality(q0); if (!qq) return; if (qq === 'ultra' && !ultraUnlocked) { hud.toast(ULTRA_LOCKED, 4); return; } switchQuality(qq); };
  hud.onMotion = (rm) => { reduced = rm; player.reducedMotion = rm; calmCloth(rm); nightCity.still(rm); overhead.reducedMotion = rm; hud.setMotion(rm); };
  hud.onPause = (on) => { input.enabled = !on && view !== 'overhead'; if (on) life.fillSheets(); };
  const ray = new THREE.Raycaster();
  ray.layers.enable(ROOM_TAPS);
  const tapMeshes = () => [...worldMeshes, ...streets.near.meshes].filter((m) => m.visible && (m as THREE.Mesh).isMesh && !((m as THREE.Mesh).material as THREE.Material).transparent && !/plants|signs|neon|screens|lamps|exit|wordmark|blade/.test(m.name));
  const tapScreen = (sx: number, sy: number, menus = true) => {
    const ndc = new THREE.Vector2((sx / canvas.clientWidth) * 2 - 1, -(sy / canvas.clientHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let seat: Seat | null = null, sd = 0.45;
    const o = ray.ray.origin, d = ray.ray.direction, v = new THREE.Vector3();
    for (const s of venue.seats) {
      if (life.crowd?.seatTaken(s.id)) continue;
      v.set(s.x - o.x, s.y + 0.15 - o.y, s.z - o.z); const t = v.dot(d); if (t < 0.3 || t > 60) continue;
      const dist = v.addScaledVector(d, -t).length(); if (dist < sd * (1 + t * 0.02)) { sd = dist; seat = s; }
    }
    if (seat) return tapGo(seat.ax, seat.az, seat);
    const hits = ray.intersectObjects(tapMeshes(), false);
    // S2a: a tap on something with things to do opens its radial menu (the bar, a screen, a table, the jukebox...)
    if (menus && life.tap(ray.ray, sx, sy, (hits[0]?.distance ?? Infinity) + 0.6)) return null;
    let gx: number, gz: number;
    const h = hits.find((x) => !(view === 'overhead' && x.point.y > 1.0 && x.face && x.face.normal.y > 0.6)) ?? hits[0];
    if (h && h.face && h.face.normal.y < 0.6) { const back = h.point.clone().addScaledVector(d, -0.5); gx = back.x; gz = back.z; }
    else if (h) { gx = h.point.x; gz = h.point.z; }
    else { if (d.y >= -1e-3) return null; const t = (0.0 - o.y) / d.y; gx = o.x + d.x * t; gz = o.z + d.z * t; }
    lastTapHit = h ? { name: h.object.name, x: h.point.x, y: h.point.y, z: h.point.z } : null;
    return tapGo(gx, gz, null, h ? h.point : undefined, o);
  };
  let lastTapHit: { name: string; x: number; y: number; z: number } | null = null;
  /** the last tap's snap to a free cell inside (for tapLook): from the tapped point to the cell, metres */
  let lastSnap: { from: P2; to: P2 | null; d: number } | null = null;
  /** the nearest free cell inside the unit to (x, z), within maxR metres, and (given a viewer at eye) on the viewer's
   *  side of the point; null if there's none */
  const nearestFreeIndoor = (x: number, z: number, maxR: number, eye?: { x: number; z: number }): P2 | null => {
    const R = Math.ceil(maxR / 0.5) + 1, ci = grid.ix(x), cj = grid.iz(z);
    let best: P2 | null = null, bd = maxR * maxR;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= grid.nx || j >= grid.nz || !grid.free[j * grid.nx + i]) continue;
      const cx = grid.cx(i), cz = grid.cz(j), dd = (cx - x) ** 2 + (cz - z) ** 2;
      if (dd > bd) continue;
      // (2026-12-08, the bar at the west end) "your side": within 60 degrees of the way back toward you, not just the
      // half-plane, so a tap on the bar screen nearest the staff nook comes back to the customer side, not round the
      // partition into the nook
      if (eye) { const ex = eye.x - x, ez = eye.z - z, dx = cx - x, dz = cz - z; if (dx * ex + dz * ez < 0.5 * Math.hypot(dx, dz) * Math.hypot(ex, ez)) continue; }
      const [u, v] = F.toFrame(cx, cz);
      if (!def.indoor(u, v)) continue;
      // a tap seen from the floor never snaps into the staff nook behind the bar's south end (u past the counter's
      // customer edge, south of the partition): that's the staff's side, not yours
      if (eye && u > BAR.edge && v < BAR.part[1]) continue;
      bd = dd; best = [cx, cz];
    }
    return best;
  };
  const indoorAt = (x: number, z: number) => { const f = F.toFrame(x, z); return def.indoor(f[0], f[1]); };
  env.rainShelter = indoorAt;
  /** walk to a tapped point. A point inside the unit that isn't free floor (the back bar, the counter, the lane), or a
   *  tap whose ray met something inside the unit, goes to the nearest free cell that is also inside, within 4 m of the
   *  tapped point (for a tap on the screen, one on your side of the point if there is one); with none, the tap is
   *  refused with Lot 57's toast. (On the screen, a tap on an upright face is already the point 0.5 m back toward you
   *  along the ray, as Lot 57's tap is.) 4 m, not the review's 3 m: the tapped points on the back bar and the screens
   *  over it lie 3.09 to 3.25 m from the nearest free cell on the customer side (the 2.5 m-deep bar and the stools'
   *  clearance), and 3 m refused three of the review's own seven taps (measured,
   *  tests/out/sportsbar/logs/s1-r2-tap-3m-probe.log).
   *  Lot 57's path() alone snaps to the nearest free cell of any kind, which from the back bar is the courtyard beyond
   *  the north wall (S1's tap on the bottle wall walked you out of the front door and round the building) */
  const TAP_SNAP_M = 4;
  const tapGo = (x: number, z: number, seat: Seat | null, hit?: { x: number; z: number }, eye?: { x: number; z: number }) => {
    let tx = x, tz = z;
    if (VV_SHUT && (indoorAt(x, z) || seat && indoorAt(seat.x, seat.z))) { const v = F.toFrame(player.x, player.z)[1]; [tx, tz] = L(...(v < 8 ? MAIN_OUT : BACK_OUT)); seat = null; }
    else if (!seat) {
      const inT = indoorAt(x, z), inH = hit ? indoorAt(hit.x, hit.z) : false;
      if ((inT || inH) && !(inT && grid.isFree(x, z))) {
        const ox = inT ? x : hit!.x, oz = inT ? z : hit!.z;
        const c = (eye ? nearestFreeIndoor(ox, oz, TAP_SNAP_M, eye) : null) ?? nearestFreeIndoor(ox, oz, TAP_SNAP_M);
        lastSnap = c ? { from: [ox, oz], to: c, d: Math.hypot(c[0] - ox, c[1] - oz) } : { from: [ox, oz], to: null, d: -1 };
        if (!c) { showPath(null); hud.toast("Can't get there from here.", 2); hud.fadeHint(); return null; }
        tx = c[0]; tz = c[1];
      } else lastSnap = null;
    }
    const p = player.goTo(tx, tz, seat ? { seat } : null);
    showPath(p); if (!p) hud.toast("Can't get there from here.", 2);
    hud.fadeHint(); return p;
  };

  // ------------------------------------------------------------------------------------------ the loop
  let frames = 0, simMs = 0, frameMs = 0, lastT = performance.now(), acc = 0, edgeT = 0, hintT = 6, simTime = 0;
  const frameStats = { calls: 0, tris: 0 };
  const firstVisit = (() => { try { return !localStorage.getItem('sportsbar.seen'); } catch { return true; } })();
  if ((!firstVisit && !q.has('hint')) || q.get('hint') === '0') hud.hint(false);
  // (owner, 2026-12-08) the "Tap a person to interact" bubble under the nearest chat bubble: not with ?hint=0 (the checks' shots)
  if (q.get('hint') === '0') barHud.talkHintOff = true;
  // (owner, 2026-12-08 ~8 PM PT) the Accessibility page's Hints: off keeps the how-to bubble and "Tap a person to
  // interact" down; kept on this device
  const hintsKept = (() => { try { return localStorage.getItem('sportsbar.hints'); } catch { return null; } })();
  if (hintsKept === 'off') { hud.hint(false); barHud.talkHintOff = true; }
  barHud.setHints(hintsKept !== 'off' && q.get('hint') !== '0');
  barHud.onHints = (on) => {
    barHud.setHints(on); barHud.talkHintOff = !on;
    if (!on && hud.hintVisible) hud.hint(false);
    try { localStorage.setItem('sportsbar.hints', on ? 'on' : 'off'); } catch { /* a convenience */ }
  };
  // (owner, 2026-12-09: "Make walking faster an option while inside too") the faster pace (the stick at its edge, Shift)
  // works inside too, as a brisk walk (BRISK, 2.2 m/s; 3 m/s jogging outside); Accessibility's Faster inside turns it
  // off (the edge then walks inside, as before); on by default, kept on this device
  const paceKept = (() => { try { return localStorage.getItem('sportsbar.pace'); } catch { return null; } })();
  player.briskInside = paceKept !== 'off'; barHud.setPace(player.briskInside);
  barHud.onPace = (on) => { player.briskInside = on; barHud.setPace(on); try { localStorage.setItem('sportsbar.pace', on ? 'on' : 'off'); } catch { /* a convenience */ } };
  if (!coarse) { const el = document.getElementById('hint'); if (el) el.textContent = 'W A S D to walk (Shift: faster) · drag to look · click to go · E to act · V for 1st or 3rd person'; }
  try { localStorage.setItem('sportsbar.seen', '1'); } catch { /* a convenience */ }
  const _follow = new THREE.Vector3(), _dir = new THREE.Vector3();
  const avFill = { value: new THREE.Color(0, 0, 0) };
  // In Low the room rim is normally off. Keep a quiet edge on the dark
  // suit via the existing uniform, without changing another guest's fill.
  const suitRim = { value: 0 };
  const shownAct: [string | null, string | null] = [null, null];
  hud.setActions(null, null);
  let fixedCam: { p: THREE.Vector3; t: THREE.Vector3 } | null = null;
  let frozen = false;
  const lookTip = new LookTip();
  /** on the Car button's walk, the third-person camera follows the way you walk (its look turns toward your body's
   *  heading over about half a second), so the walk out of the door and across the lot is seen from behind you; a drag
   *  to look (or the stick) takes the camera back */
  let lookTouched = 0;
  // The look follows a walk you didn't steer: the Car button's walk in third person (as before), and (2026-12-01) any
  // walk you tapped, in first or third person. Until then a tapped walk kept the look where it was: from your car to
  // the door you walked sideways staring at the wall you got out facing, and arrived inside facing the side windows.
  // Moving the look yourself holds it for 1.5 s (lookTouched), as it did.
  const followWalk = (dt: number) => {
    if (player.seat || lookTouched > 0 || view === 'overhead') return;
    const car = onCarWalk() && view === 'third';
    if (!car && !player.path) return;
    let d = player.heading - player.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    player.yaw += d * (1 - Math.exp(-dt * 2.2));
    if (car) player.pitch += (-0.12 - player.pitch) * (1 - Math.exp(-dt * 2));
  };
  /** (blackout.ts) the rooms are shut to you: at a doorway you stop on its step, as at a closed door */
  const keepOut = () => {
    const [u, v] = F.toFrame(player.x, player.z);
    if (u < 0 || u > UNIT.u1 || v < -0.42 || v > northWallV(u) + 0.42) return;
    if (!def.indoor(u, v) && Math.min(Math.abs(u - 10.9), Math.abs(u - 17.1), Math.abs(u - 7.75)) > 1.1) return;      // (along the wall between the doors its own collider holds you)
    const [x, z] = L(u, v < 8 ? -0.43 : northWallV(u) + 0.43);
    player.x = x; player.z = z; if (player.path) { player.path = null; showPath(null); }
  };
  const simStep = (stick: { x: number; y: number; run: boolean }) => {
    player.step(stick); if (VV_SHUT) keepOut(); followWalk(STEP);
    if (lastCall.left()) { setAccess(false); refreshDynamic(); }
    // the arrival's look eases level while you walk (a path counts): -2 degrees outside, -8 inside on an upright phone
    if (levelLook && view !== 'overhead' && !player.seat && (Math.hypot(stick.x, stick.y) > 0.2 || !!player.path)) {
      const want = vis.state === 'inside' || player.indoors ? (innerHeight > innerWidth ? -0.14 : -0.06) : -0.035;
      player.pitch += (want - player.pitch) * Math.min(1, STEP * 1.4);
    }
  };
  /** your avatar's level of detail and caster, only when the view, the preset or the build changes */
  const applyAvatar = (hideThird: boolean) => {
    const p = person; if (!p) return;
    // S2b: a game's view shows your avatar over your shoulder (darts, shuffleboard), except the pool table's overhead
    // view, which hides it (it stands just under that camera: a dark shape at the frame's edge, at every preset)
    const third = life.gameCamOn ? !life.gameHidesYou : view !== 'first' && !(view === 'third' && hideThird), low = quality === 'low';
    const close = view === 'third' && third && wantsLod0(quality) && lod0Ready;
    if (p.group.userData.realChad) {
      p.group.visible = third || !low;
      p.group.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        withFillRim(m.material as THREE.Material, avFill, suitRim);
        setHiddenCaster(m, !third && !low);
        m.castShadow = !low && m.name !== 'Lenses';
        m.receiveShadow = true;
        if (m.castShadow) {
          m.userData.maps = 1;
          m.onBeforeShadow = vis.before;
          m.onAfterShadow = vis.after;
        }
      });
      return;
    }
    p.setLod(close ? 0 : 1);
    const lod1 = p.group.getObjectByName('lod1') as THREE.Mesh | undefined;
    // (2026-12-08) LOD 0 too: third person at HD and Ultra shows your LOD 0, and it alone had no fill and no rim (the
    // crowd never draws a guest at LOD 0), so indoors at night your back, lit only by the pendants ahead of you, was a
    // black silhouette beside guests lit by their fill. The blocky figure's LOD 0 is one mesh with the same coarse-level
    // material as its LOD 1 (blocky/person.ts), so the wrap is the same shader the crowd's bodies already use: no draw
    // call or program more. (The realistic builder's LOD 0 has no mesh named 'lod0': nothing to wrap there.)
    for (const n of ['lod0', 'lod1', 'lod2']) { const m = p.group.getObjectByName(n) as THREE.Mesh | undefined; if (m) withFillRim(m.material as THREE.Material, avFill); }
    p.group.visible = true;
    p.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = false; m.receiveShadow = !m.userData.noShadow && !m.userData.noRecv; m.layers.set(0); } });
    if (!lod1) return;
    if (low) { setHiddenCaster(lod1, false); if (!third) p.group.visible = false; return; }
    // HD and Ultra: your avatar casts with its LOD 1 body in every state, shown or as a hidden caster
    lod1.parent!.visible = true;
    setHiddenCaster(lod1, !third || close);
    lod1.castShadow = true; lod1.userData.maps = 1; lod1.onBeforeShadow = vis.before; lod1.onAfterShadow = vis.after;
  };
  const updateAvatar = (dt: number, hide: boolean) => {
    const p = person!; if (!p) return;
    p.group.position.set(player.x, player.seat ? Math.max(-0.1, player.seat.y - 0.47) : player.y, player.z);
    p.group.rotation.y = player.heading;
    const sp = player.speed;
    p.play(player.seat ? 'sit' : sp > 0.15 ? 'walk' : 'idle');
    // (the animator times its own steps from how the body moves over the ground; the floor is for a seated body's feet)
    p.group.userData.floor = grid.height(player.x, player.z);
    p.group.userData.seatKind = player.seat?.kind;
    p.group.userData.previousStep = player.previousStep;
    p.group.userData.booth = player.seat?.booth;
    p.update(dt);
    // S4: your avatar's own fill, as the crowd's (the room's light inside while open, a little at night outside)
    { const kq = quality === 'low' ? 1 : 0.55; if (indoorAt(player.x, player.z) && open) avFill.value.setRGB(0.34 * kq, 0.29 * kq, 0.24 * kq); else avFill.value.setRGB(0.12 * night, 0.11 * night, 0.1 * night); }
    if (p.group.userData.realChad) {
      suitRim.value = quality === 'low' ? .31 + .55 * night : RIM_GAIN.value;
      if (quality === 'low' && !indoorAt(player.x, player.z)) avFill.value.setRGB(.055 + .235 * night, .06 + .215 * night, .08 + .235 * night);
    }
    p.signature?.(!hide && !life.gameCamOn && view === 'third');
    const gameShow = !life.gameCamOn ? '' : life.gameHidesYou ? 'hide' : 'show';
    if (avDirty || avLast.view !== view || avLast.lod0 !== lod0Ready || avLast.quality !== quality || avLast.hide !== hide || avLast.game !== gameShow) {
      avDirty = false; avLast.view = view; avLast.lod0 = lod0Ready; avLast.quality = quality; avLast.hide = hide; avLast.game = gameShow;
      applyAvatar(hide);
    }
  };
  // the doors' centres in local metres, worked out once (updateDoors runs every frame)
  const doorAt = venue.doors.map((d) => L(d.centre[0], d.centre[1]));
  const updateDoors = (dt: number) => {
    let moved = false;
    for (let i = 0; i < venue.doors.length; i++) {
      const d = venue.doors[i], c = doorAt[i], want = !d.collider.on && ((!(VV_SHUT && d.id !== 'gate') && Math.hypot(player.x - c[0], player.z - c[1]) < 2.6) || life.someoneNear(c[0], c[1], 2.2)) ? 1 : 0;
      if (d.open !== want) { d.open = reduced ? want : clamp(d.open + Math.sign(want - d.open) * dt * 2.2, 0, 1); moved = true; }
    }
    if (moved || view === 'overhead') venue.poseDoors(cutNow);
  };
  const render = () => {
    const cards = life.crowd?.cards;
    groundChad(person?.group, cards?.blobs, cards?.blobCount ?? 0, quality === 'low' && !renderer.shadowMap.enabled, driverLamps);
    renderer.info.reset();
    // the shadow maps once a frame: the frame's first render draws them and clears the flag
    renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled;
    if (barLook.retroOn) barLook.renderRetro(camera, mine.group);
    else if (composer) {
      // GTAO changes the swap count. Always start the RenderPass on the target with depth and scene MSAA.
      composer.readBuffer = composer.renderTarget2;
      composer.writeBuffer = composer.renderTarget1;
      composer.render();
    } else renderer.render(scene, camera);
    frameStats.calls = renderer.info.render.calls; frameStats.tris = renderer.info.render.triangles;
    if (barLook.retroOn) barLook.catchUp(); else env.renderFlare();         // S4: no lens flare in the Retro look
  };
  /** the exposure eases between inside and outside (the owner's seamless exit): inside stays at S4's 1.0; outside it
   *  steps down a little by day (the sunlit lot) and up a little after dark, over about half a second, so the door's
   *  threshold has no jump in brightness. Reduced motion jumps it */
  let exposure = 1;
  const exposureTarget = () => (vis.state === 'inside' || view === 'overhead' ? 1 : lerp(0.93, 1.08, night));
  const easeExposure = (dt: number) => {
    const t = exposureTarget();
    exposure = reduced ? t : exposure + (t - exposure) * (1 - Math.exp(-dt / 0.45));
    renderer.toneMappingExposure = exposure;
  };
  /** the patio's heaters: their flames flicker on HD and Ultra (Low keeps them steady) */
  const flicker = (t: number) => {
    CLUB.t.value = reduced ? 3 : t; CLUB.on.value = open ? 1 : 0;
    const base = mats.flame.userData.base as number | undefined; if (base === undefined) return;
    mats.flame.emissiveIntensity = quality === 'low' || reduced ? base : base * (0.86 + 0.09 * Math.sin(t * 17.3) + 0.05 * Math.sin(t * 41.9 + 1.3));
  };
  // the cheetah on the roof while the place is shut (cheetah.ts)
  const cheetah = VV_SHUT ? new RoofCheetah((() => {
    const p = (u: number, v: number, y: number) => { const [x, z] = L(u, v); return new THREE.Vector3(x, y, z); };
    // (owner: "diagonally from the building ... onto the other side") one walk, corner to corner over the roof: a few steps along the
    // storefront's parapet, then a black steel walkway that climbs over the middle, so the street and the lot both see him all the
    // way, down onto the lot's far corner
    const a: [number, number] = [2.6, 0.12], b: [number, number] = [28.6, northWallV(28.6) - 0.14], N = 14, arch = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return p(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 6.3 + (5.4 - 6.3) * t + 2.5 * Math.sin(Math.PI * t)); });
    return [[p(0.6, 0.12, 6.3), ...arch]];
  })()) : null;
  if (cheetah) { cheetah.group.userData.group = 'venue'; scene.add(cheetah.group); if (cheetah.walkway) { cheetah.walkway.userData.group = 'venue'; scene.add(cheetah.walkway); } }
  /** (2026-12-08) the head of whom you're talking with, for the camera's conversation framing (one scratch vector) */
  const talkV = new THREE.Vector3();
  const placeCamera = (dt: number) => {
    const base = innerHeight > innerWidth ? 78 : 62, fov = cheetah && !fixedCam && !reduced && view !== 'overhead' ? cheetah.fov(base) : base;
    if (Math.abs(camera.fov - fov) > 0.01) camera.fov = fov;
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    let hide = view === 'first';
    if (fixedCam) { camera.position.copy(fixedCam.p); camera.lookAt(fixedCam.t); hide = false; }
    else if (view === 'overhead') { overhead.update(camera, dt); hide = false; }
    else { player.camDt = dt; player.talkAt = life.crowd?.social.talkPartner(talkV) ? talkV : null; const c = player.camera(camera); hide = c.hide; if (view === 'third' && !c.hide) overRoof(camera, ownCollider); }
    if (blend.active) {
      if (reduced || fixedCam) blend.snap(); else blend.update(camera,dt);
      if (!blend.active && view !== 'overhead') {
        cutNow = setOverheadCut();
        venue.poseDoors(cutNow);
      }
    }
    if (!fixedCam && life.gameCamera(camera, dt)) hide = false;       // S2b: a game's own view on your turn (gamecams.ts)
    return hide;
  };
  /** How near the lens draws. At 5 cm the depth buffer has no steps left for the hills and the far skyline, two
   *  kilometres out: they cut through each other in stripes. At 30 cm they don't. So 30 cm while you walk outside, and
   *  5 cm where something of yours or somebody can be that near: the way in and out of the car (your own arm), indoors,
   *  and beside a wall, a car or a person (a little at a time, from half a metre: the picture's corner is 1.7 times as
   *  far from the lens as its middle). */
  const NEAR_IN = 0.05, NEAR_OUT = 0.3, nearOf = () => {
    const x = camera.position.x, z = camera.position.z;
    if (embed?.crossing?.active || indoorAt(x, z)) return NEAR_IN;
    if (view === 'overhead') return NEAR_OUT;
    const d = Math.min(set.clearance(x, z, 0.8), lotFolk.clearance(x, z), life.crowd ? life.crowd.clearance(x, z) : Infinity, visitors ? visitors.clearance(x, z) : Infinity);
    return Math.min(NEAR_OUT, Math.max(NEAR_IN, d / 1.8));
  };
  const setNear = () => { const n = nearOf(); if (Math.abs(camera.near - n) > 1e-3) { camera.near = n; camera.updateProjectionMatrix(); } };
  let crew: ReturnType<typeof offerCrew> | undefined;
  embed?.onDispose(() => crew?.dispose());
  let warmup: ReturnType<typeof warmLot> | null = null;
  // While parked outside, one a tick after the frame's own passes (lot-warmup.ts): the reflection filter and the room
  // cube's program variants (HD and Ultra), the flare, the Retro pass (Low), then the lot's people.
  // (2026-12-20) The lot's people were built one a frame from the first walking frame on, and your avatar got its fill
  // and rim there, a new program key. On Low, where the crowd is cards and no other body has that program, two
  // programs linked inside the first walking frame: with the Retro pass's own, 105 ms of a 208 ms frame at Low 375 on
  // the suite's software GPU (tests/_park-trace.mjs --quality=low --style=retro). Now the bodies are built one a
  // parked tick, the avatar's materials get what its first frame gives them, and one compile over the scene follows.
  let folkTicks = 0;
  const folkAhead = () => {
    if (!lotFolk.ready && folkTicks++ < 60) { lotFolk.update(0, player.x, player.z); more.unshift(folkAhead); return; }
    const p = person;
    if (p?.group.userData.realChad) p.group.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) withFillRim(m.material as THREE.Material, avFill, suitRim);
    });
    if (p) for (const n of ['lod0', 'lod1', 'lod2']) { const m = p.group.getObjectByName(n) as THREE.Mesh | undefined; if (m) withFillRim(m.material as THREE.Material, avFill); }
    barLook.wear(scene);   // (Low: the bodies above in the look they are drawn with, or the compile makes programs Low never draws)
    compileVenue(renderer, scene, camera);
  };
  const more: (() => void)[] = [() => barLook.warmBake(), () => barLook.warmCube(), () => { if (!barLook.retroOn) env.compileFlare(); }, () => barLook.warmRetro(), folkAhead];
  let resting = false;                          // (under Run the bar)
  const frame = (now: number) => {
    if (embed?.dead || embed?.crossing?.resumeAtDoor()) return;
    requestAnimationFrame(frame);
    if (embed?.crossing && !embed.crossing.canDrawLot(now, !!warmup?.done)) {
      carDoor.prime();   // (before the warm-up's compile: the door's programs too)
      warmup ??= warmLot(renderer, scene, camera, mats, () => (barLook.retroOn ? null : composer), more);
      const drives = embed.rolling();
      if (!embed.crossing.drew(now)) { if (!drives) env.skyStep(); warmup.step(drives ? embed.share : embed.crossing.held ? 14 : embed.crossing.door < 1 ? 4 : 12, embed.crossing.held, drives); }   // (parked and still: a larger slice; the head turn keeps 4 ms; the drive's sky one piece a tick)
      lastT = now;
      return;
    }
    if (frozen || renderer.getContext().isContextLost()) { lastT = now; return; }
    if (!frames) buffer.activate(onResize);
    while (firstReflection) {
      firstReflection = false;
      if (composer) {
        const msaa = guard.checkTarget(composer.renderTarget2), post = guard.checkTarget(composer.renderTarget1);
        if ((!msaa || !post) && quality !== 'low') {
          // The drive renderer is already retired. Use the usual guard fallback
          // immediately so a bad target can't surface for two frames on entry.
          stepDown(guard.take() ?? 'target', true);
          continue;
        }
      }
      barLook.bakeStaged(cubeAt, night);     // (one cube face a frame from the next frame: look.ts, 2026-12-20)
    }
    // Optional only after the actual walk-in handoff. No UI on a parked preview.
    if (embed && !crew && frames >= 4 && !embed.crossing?.active) {
      crew = offerCrew({ renderer, get car() { return mine.group; }, driver: choice, get reduced() { return reduced; } });
    }
    if (document.documentElement.dataset.bar) { if (!resting) { resting = true; sound.rest(true); } lastT = now; return; } if (resting) { resting = false; sound.rest(false); }     // Run the bar (src/game/bar) is over the room: it waits
    if (crew?.active(nearCar() && !hud.paused && !embed?.crossing?.active)) { lastT = now; return; }
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    frameBody(dt, now);
  };
  /** one frame after its time step (the frame loop, and stepFrames() for the checks: a fixed step, a held stick) */
  const frameBody = (dt: number, now: number, stickNow?: { x: number; y: number; run: boolean }) => {
    if (!hud.paused) visitors?.advance(dt, player, parkingCall);
    const tf = performance.now();
    const look = input.poll(dt); bin.pollPad();
    for (let i = 0; i < input.actions.length; i++) handleAction(input.actions[i]);
    input.actions.length = 0;
    for (let i = 0; i < bin.extra.length; i++) handleAction(bin.extra[i]);
    bin.extra.length = 0;
    for (let i = 0; i < input.taps.length; i++) if (!hud.paused) tapScreen(input.taps[i].x, input.taps[i].y);
    input.taps.length = 0;
    const g = bin.takeOver();
    if (view === 'overhead' && !hud.paused) {
      if (g.panX || g.panY) overhead.pan(g.panX, g.panY, canvas.clientHeight);
      if (g.zoom !== 1) overhead.zoom(g.zoom);
      if (g.twist) overhead.rotate(g.twist);
      for (let i = 0; i < g.taps.length; i++) tapScreen(g.taps[i].x, g.taps[i].y);
    }
    if (!hud.paused && !preparingUltra) {
      player.look(look.dyaw, look.dpitch);
      if (Math.abs(look.dpitch) > 0.002) levelLook = false;
      if (Math.abs(look.dyaw) + Math.abs(look.dpitch) > 1e-4) lookTouched = 1.5; else lookTouched = Math.max(0, lookTouched - dt);
      // (2026-12-28) someone waits on your answer and the panel lies over their face: the look tips down until it is clear
      lookTip.step(player, dt, lookTouched >= 1.5, view === 'first', view === 'first' ? life.speech.underPanel() : 0, camera.projectionMatrix.elements[5] * innerHeight / 2, life.talking());
      const ts = performance.now();
      acc += dt; let n = 0;
      while (acc >= STEP && n < 6) { simStep(stickNow ?? input.stick); acc -= STEP; n++; }
      if (n === 6) acc = 0;
      simMs = performance.now() - ts;
      simTime += dt;
      if (Math.hypot(input.stick.x, input.stick.y) > 0.2 || Math.abs(look.dyaw) > 0.02) { if (hintT > 0 && hud.hintVisible) { hintT = 0; hud.fadeHint(); } }
      if (!player.path) dots.count = 0;
      edgeT -= dt;
      if (player.lastBlock === 'edge' && edgeT <= 0) { hud.toast("That's as far as you can walk"); edgeT = 4; }
      if (player.gaveUp) { hud.toast(`${THING[player.gaveUp.by] ?? 'Something'} is in the way. Stopped here.`, 3.5); player.gaveUp = null; showPath(null); }
    }
    if (hintT > 0) { hintT -= dt; if (hintT <= 0 && hud.hintVisible) hud.fadeHint(); }
    if (live && !hud.paused) { runGameClock(now); const t = gameNow(); clock.day = t.day; clock.hour = t.hour; }
    // the blade sign cycles +1 to +5 slowly while open
    bladeT += dt; if (open && bladeT > 4) { bladeT = 0; bladeN = (bladeN % 5) + 1; mats.bladeSign.draw(bladeN, null); }
    updateDoors(dt);
    let hide = placeCamera(dt);
    if (cheetah) { cheetah.haze = quality === 'low' ? 0.05 : 0.2; const v = F.toFrame(player.x, player.z)[1]; cheetah.update(hud.paused ? 0 : dt, camera, v > 9 ? 1 : 0, view !== 'overhead' && !embed?.crossing?.active, reduced); }
    embed?.crossing?.walk(camera, lot.door, dt);
    setNear();
    if (embed?.crossing?.active && insideBody(camera, player.x, player.z)) hide = true;
    if (embed?.crossing) { STEP_LOOK.k = STEP_U.walk.value = embed.crossing.sky; if (gtao) gtao.blendIntensity = 1 - STEP_LOOK.k; STEP_LOOK.glare = embed.crossing.active ? embed.crossing.glare : 0; }
    STEP_LOOK.world = env;
    carDoor.update(dt, player.x, player.z, lot.door.x, lot.door.z);
    updateAvatar(dt, hide);
    life.update(dt, hide);
    fans.update(dt);
    lotFolk.update(hud.paused ? 0 : dt, camera.position.x, camera.position.z);
    // what's drawn: the state from the camera (the rule runs once a frame, after the camera moves)
    const np = nearPoint();
    if (vis.update(camera, view, quality, np)) avDirty = true;
    glassLight(night > 0.5 || vis.state === 'inside');                         // the chat boxes: less light behind them at night and indoors
    if (!onCarWalk()) carPath = null;
    easeExposure(dt); flicker(simTime);
    parked.update(np.x, np.z);
    if (view === 'overhead') cutNow = setOverheadCut();
    env.compactRain = quality !== 'ultra';
    env.update(dt, simDate); if (live && !frames) env.catchUp();
    if (live) followClock();
    // (every frame: the drive writes the same uniforms until the step out)
    LOT_NEON.level.value = lotLevel(env.daylight); LOT_NEON.still.value = reduced ? 1 : 0; LOT_NEON.clock.value = (now / 1000) % 3600; nightCity.update(env, scene, camera, (now / 1000) % 3600, quality === 'low');
    env.follow(_follow.set(view === 'overhead' ? overhead.target.x : player.x, player.y, view === 'overhead' ? overhead.target.z : player.z), camera, now / 1000, dt);
    streams.update(simTime, camera, night > 0.25, streamCars(quality), barLook.streamLook);
    barLook.update(dt, camera.aspect, open && night > 0.2 && life.gameNightNow(), reduced);
    sound.update(dt);                                                         // S4: the sound (audio.ts)
    const av = available();
    if (av[0] !== shownAct[0] || av[1] !== shownAct[1]) { shownAct[0] = av[0]; shownAct[1] = av[1]; hud.setActions(av[0], av[1]); }
    hud.tick(dt);
    if (frames) barLook.bakeStep();
    else if (embed?.crossing) { warmup?.rest(); uploadAhead(renderer, scene, camera); }   // (the first frame after Get out: its maps before its draws, lot-warmup.ts)
    // HD and Ultra: the lamps' light on the ground lies over the aisle's asphalt too (1.6 cm: seen from close by, that one
    // covered it up to a straight line beside your car), and comes up as you leave the car (at the swap the asphalt is as the drive shows it)
    mats.pool.opacity = night * 0.5 * lerp(quality === 'low' ? 0.04 * night : POOL_AT_CAR, 1, (1 - (embed?.crossing?.byCar ?? 0)) ** 2);   // (Low too, 2026-12-28: since the sheet lies over the asphalt its grain and grey were there at the swap)
    // the sky's light by the car after dark (CabinStep.ts), for this frame's draw only: the page keeps its own from frame to frame
    const sky = env.hemi.intensity;
    if (embed?.crossing && quality !== 'low') env.hemi.intensity *= stepSky(night, embed.crossing.byCar);
    barLook.stepShare = stepShare(env.daylight, env.sunHeight);
    if (embed?.crossing?.active && quality !== 'low') lightCar(mine.group, 'walk', carLightAt(embed.crossing.progress, night), night, PLACE.bar);   // (StepLight.ts)
    STEP_HOLD.aim('walk', camera);
    render();
    unlightCar();
    env.hemi.intensity = sky;
    if (embed?.crossing) { const c = embed.crossing; if (c.returning && c.active && c.progress === THRESHOLD) { if (quality !== 'low') restComposer(composer); STEP_HOLD.take(renderer.domElement, 'drive'); } else STEP_HOLD.shown('walk', dt); }   // (StepHold.ts)
    // The guard used to read pixels back at once, which waits for the GPU to finish the frame. On the first walking frame that
    // frame holds every first draw and pipeline compile: 13 s of main thread at Ultra on the suite's software GPU
    // (anaheim-park, 2026-12-17), a long stall on a phone too. Not during the step out of the car or back into it;
    // the first check comes on the first frame after the step ends (soon() left it due). (2026-12-20: the routine read
    // now goes through a pixel buffer and a fence and is collected on a later frame, renderguard.ts.)
    // Only the read is held back during the step; a problem already flagged is still acted on (codex/drive-lots 8129c63ea).
    if (!preparingUltra) {
      if (!embed?.crossing?.active) guard.afterRender(now, () => { renderer.setRenderTarget(null); renderer.render(scene, camera); }, render);
      const bad = guard.take(); if (bad) stepDown(bad);
    }
    frameMs = performance.now() - tf;
    if (!frames && renderer.getContext().isContextLost()) return;
    if (warmup) { warmup.finish(); warmup = null; }
    // Keep the title visible until this canvas really has pixels, including with reduced motion.
    if (frames === 0) { loadStep(1, 'Ready'); doneLoading(reduced); }
    frames++;
    embed?.crossing?.drawn();
  };
  /** (2026-12-09) the render guard saw this preset fail here: one preset down (Ultra to HD, HD to Low), said in a toast */
  const stepDown = (why: GuardReason, immediate = false) => {
    if (quality === 'low') { console.warn('render guard at Low:', why); return; }
    const from = quality, next: Quality = quality === 'ultra' ? 'hd' : 'low';
    guard.log.steps.push({ from, reason: why, t: Math.round(performance.now()) });
    console.warn(`render guard: ${LABEL[from]} failed (${why}); switching to ${LABEL[next]}`);
    if (immediate) applyQuality(next, PRESET[from].people !== PRESET[next].people);
    else switchQuality(next);
    hud.toast(`${LABEL[from]} graphics couldn't draw on this device (${REASON_TEXT[why]}), so we switched to ${LABEL[next]}.`, 6);
  };
  const handleAction = (a: BarAction) => {
    if (a === 'pause') { hud.pause(!hud.paused); return; }
    if (hud.paused) return;
    if (life.action(a)) return;
    if (view === 'overhead' && (a === 'act' || a === 'act2')) { overhead.step(a === 'act' ? 1 : -1); return; }
    if (a === 'act') doAction(1); else if (a === 'act2') doAction(2);
    else if (a === 'view') setView();
    else if (a === 'overhead') setView('overhead');
    else if (a === 'car') walkToCar(false); else if (a === 'carSkip') walkToCar(true);
    else if (a === 'stand') { if (player.seat) player.stand(true); }
  };
  // the clock as the life layer reads it, one object filled in place (it's read several times a frame)
  const lifeClock = { day: 0, hour: 0, live: false, open: false, night: 0, share: 0 };
  await stage();
  // (in the game the games' pointer listeners on window are tracked, so they come off with the venue)
  const attach = life.attachSteps({ scene, camera, F, def, venue, mats, grid, set, player, hud, barHud, person: () => person, view: () => view, quality: () => quality, reduced: () => reduced,
    voiceGain: () => sound.ctx?.state === 'running' ? sound.mix.room : 0,
    you: { name: choice.name, opts: personOpts, car: choice.car }, clock: () => { lifeClock.day = clock.day; lifeClock.hour = clock.hour; lifeClock.live = live; lifeClock.open = open; lifeClock.night = night; lifeClock.share = share; return lifeClock; }, worldMeshes, shadowHooks: { before: vis.before, after: vis.after }, input, walkToCar: () => walkToCar(false), canvas,
    // S3a: the crowd's own needs from the page
    renderer, overheadTarget: () => overhead.target, visState: () => vis.state, avatarDrawn: () => (avLast.view === 'first' || avLast.hide || (life.gameCamOn && life.gameHidesYou) ? 0 : wantsLod0(quality) && lod0Ready && view === 'third' ? 2 : view === 'overhead' || view === 'third' ? 1 : 0) });
  while (!track(() => attach.next()).done) await turn();
  // Low: a guest who has just come wears the look in their first frame (catchUp dressed them after it: that one frame drew
  // them in the physically based material, whose program Low has no other use for)
  life.crowd.restyle = (o) => barLook.wear(o);
  // S4's repair: the screens life.ts draws the broadcast on (bar-screens-tv, made in attach) take the unlit material at
  // HD and Ultra too (the old bar-screens mesh, bound above, is hidden behind them)
  { const tv = scene.getObjectByName('bar-screens-tv') as THREE.Mesh | undefined; if (tv) barLook.bind([tv]); }
  await turn();
  life.crowd.paintFirst();
  await turn();
  await run(paintLater(() => barLook.relieve(quality))[1], turn);
  await turn();
  applyQuality(quality, false);
  await turn();
  // (2026-12-21) Chad's "Fan Club" (fans.ts): the button shows only when you play Chad
  const fans = track(() => new BarFans({
    life, player, camera, canvas, scene, isChad: choice.character === 'chad', avatar: () => person, view: () => view,
    walkable: (x, z) => grid.isFree(x, z), open: () => open, paused: () => hud.paused, reduced: () => reduced,
    busy: () => hud.orderOpen || barHud.anySheet() || barHud.radialOpen || life.chat.open || life.idCard.open,
    volume: () => (hud.paused ? 0 : sound.mix.effects), top: (x) => barHud.topAt(x),
  }));
  embed?.onDispose?.(() => { fans.button.dispose(); fans.sound.dispose(); });
  // S4: the sound, made in code (audio.ts); it starts on the first tap or key
  track(() => sound.attach({ life, F, camera, quality: () => quality, indoor: indoorAt, open: () => open, night: () => night, dance: () => open && night > 0.2 && life.gameNightNow(), freeway: streams.paths }));
  // S4's repair: leaving the venue releases what S4's look and sound made (look.ts, audio.ts dispose()). The page today
  // is left only by closing it (pagehide, not kept in the back-forward cache); the live game's mount layer calls the
  // same release when it takes the venue down. The rest of the page's release paths are unchanged
  const releaseVisit = () => {
    retroRoom?.dispose();
    retroRoom = undefined;
    lotFolk.dispose();
    sound.dispose();
    if (composer) composer.passes = composer.passes.filter((p) => p !== barLook.grade);   // the grade out of the chain first
    barLook.dispose();
  };
  s4Release = releaseVisit;
  track(() => addEventListener('pagehide', (e) => { if (!(e as PageTransitionEvent).persisted) releaseVisit(); }));

  // ------------------------------------------------------------------------------------------ measuring (the budgets)
  /** the scene drawn once from the camera: one plain render between info resets, the maps not updating, no composer */
  const measurePass = () => {
    renderer.shadowMap.needsUpdate = false;
    renderer.info.reset(); renderer.render(scene, camera);
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  };
  /** each shadow map: one render with only that light's map updating, less the pass */
  const measureMaps = (pass: { calls: number; tris: number }) => {
    const lights: [string, THREE.Light][] = [];
    if (renderer.shadowMap.enabled && env.sun.castShadow) lights.push(['sun', env.sun]);
    poolSpots.forEach((l, i) => { if (l && l.castShadow) lights.push([`pool-${i + 1}`, l]); });
    const auto = new Map(lights.map(([, l]) => [l, l.shadow!.autoUpdate]));
    const out: Record<string, { calls: number; tris: number; frozen?: boolean }> = {};
    for (const [name, l] of lights) {
      for (const [, o] of lights) o.shadow!.autoUpdate = o === l;
      renderer.shadowMap.needsUpdate = true;
      renderer.info.reset(); renderer.render(scene, camera);
      out[name] = { calls: renderer.info.render.calls - pass.calls, tris: renderer.info.render.triangles - pass.tris, frozen: auto.get(l) === false };
    }
    for (const [, l] of lights) l.shadow!.autoUpdate = auto.get(l)!;
    renderer.shadowMap.needsUpdate = false;
    return out;
  };
  /** GTAO's own normal pass (Ultra), as it draws it: its visibility rule and its normal material, maps not updating */
  const measureAo = () => {
    if (!gtao) return null;
    const g = gtao as unknown as { overrideVisibility(): void; restoreVisibility(): void; normalMaterial: THREE.Material };
    renderer.shadowMap.needsUpdate = false;
    const prev = scene.overrideMaterial; g.overrideVisibility(); scene.overrideMaterial = g.normalMaterial;
    renderer.info.reset(); renderer.render(scene, camera);
    scene.overrideMaterial = prev; g.restoreVisibility();
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  };
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
  /** what's drawn, by mesh, counted as the renderer counts it: hidden objects skipped, three.js's frustum test where
   *  the object has one, instanced meshes by their instances, a hidden caster as 1 call and 0 triangles */
  const breakdown = () => {
    camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
    const rows: { name: string; group: string; calls: number; tris: number; n: number }[] = [];
    const walk = (o: THREE.Object3D, grp: string) => {
      if (!o.visible) return;
      const g2 = (o.userData.group as string | undefined) ?? grp;
      const m = o as THREE.Mesh;
      if ((m.isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints) && o.layers.test(camera.layers)) {
        const geo = m.geometry, mat = m.material as THREE.Material;
        const inst = (m as THREE.InstancedMesh).isInstancedMesh ? instancesInView(m as THREE.InstancedMesh) : 1;
        const ok = mat && (Array.isArray(mat) ? true : mat.visible) && inst > 0 && (!o.frustumCulled || frustum.intersectsObject(o));
        if (ok) {
          const name = o.name || o.parent?.name || o.type;
          const group = name.startsWith('parked-') ? name : g2;
          if (m.userData.hiddenCaster) rows.push({ name, group, calls: 1, tris: 0, n: 1 });
          else if (m.isMesh) {
            const c = (geo.index ? geo.index.count : geo.attributes.position.count), cnt = Math.min(c, geo.drawRange.count, m.userData.eyeCorners ?? Infinity);
            // a double-sided transparent material is drawn in two passes (back faces, then front) unless forceSinglePass
            const mm = m.material as THREE.Material, twice = !Array.isArray(m.material) && mm.transparent && mm.side === THREE.DoubleSide && !mm.forceSinglePass ? 2 : 1;
            rows.push({ name, group, calls: (Array.isArray(m.material) ? geo.groups.length : 1) * twice, tris: Math.round((cnt / 3) * inst) * twice, n: inst });
          }
          else rows.push({ name, group, calls: 1, tris: 0, n: inst });
        }
      }
      for (const c of o.children) walk(c, g2);
    };
    walk(scene, 'other');
    const groups: Record<string, { calls: number; tris: number }> = {};
    for (const r of rows) { const k = r.group.startsWith('parked-') ? 'parked-' + r.group.split('-')[1] : r.group; groups[k] ??= { calls: 0, tris: 0 }; groups[k].calls += r.calls; groups[k].tris += r.tris; }
    const total = rows.reduce((a, r) => ({ calls: a.calls + r.calls, tris: a.tris + r.tris }), { calls: 0, tris: 0 });
    return { total, groups, rows: rows.sort((a, b) => b.tris - a.tris) };
  };
  const visReport = () => {
    const drawn = (o: THREE.Object3D) => { for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const sets = [streets.near.group, streets.far.group].map((g) => g.children.filter(drawn).map((m) => ({ name: m.name, instances: (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1 })));
    const trees = treeGroup.children.filter(drawn).map((m) => ({ name: m.name, instances: (m as THREE.InstancedMesh).count }));
    // (2026-12-09, parked.ts) detailed: the nearest cars' models; far: the rest (the phone model at HD and Ultra, its
    // far level at Low); stand-ins: none any more (the boxes are gone at every mode)
    const paintN = (far: boolean) => parked.group.children.filter((m) => m.name.endsWith('-paint') && m.name.includes('-far-') === far).reduce((a, m) => a + (m as THREE.InstancedMesh).count, 0);
    const parkedDetailed = paintN(false), parkedFar = paintN(true), parkedStandins = 0;
    const lod1 = person?.group.getObjectByName('lod1') as THREE.Mesh | undefined;
    return {
      state: vis.state, view, quality,
      parked: { near: parked.near, count: parked.count, detailed: parkedDetailed, far: parkedFar, farLevel: parked.farDetail === 'lod' ? 'far level' : 'phone', standins: parkedStandins },
      yourCar: vis.yours, streets: { near: sets[0], far: sets[1] }, trees,
      casters: renderer.shadowMap.enabled ? vis.members([world, streets.near.group, streets.far.group, treeGroup, parked.group, mine.group, standin, ...(person ? [person.group] : []), ...life.peopleRoots(), life.items.group]) : null,
      people: life.visPeople(),
      avatar: person ? { lod: person.stats().lod, caster: lod1 ? { name: lod1.name, hidden: !!lod1.userData.hiddenCaster, castShadow: lod1.castShadow, visible: drawn(lod1) } : null, lod0CastShadow: (() => { let c = false; const g0 = person!.group.children.find((g) => g.getObjectByName('hair-cap') || g.getObjectByName('lod0')); g0?.traverse((m) => { if ((m as THREE.Mesh).isMesh && m.castShadow) c = true; }); return c; })() } : null,
      poolSpots: poolSpots.map((l) => (l ? { castShadow: l.castShadow, updating: l.shadow.autoUpdate, drawn: l.shadow.map !== null } : null)),
      poolTris: venue.pool.map((p) => [p.table, p.light].reduce((a, m) => a + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0)),
      walls: Object.fromEntries(Object.entries(venue.walls).map(([id, w]) => [id, w.full.some((o) => o.visible) ? 'full' : 'cut'])), roof: ceiling.visible && roof.geometry.drawRange.count > venue.hostRoofCorners,
    };
  };

  // ------------------------------------------------------------------------------------------ test hooks
  const lookAtPoint = (tx: number, ty: number, tz: number) => {
    const e = player.eyePos(new THREE.Vector3());
    player.yaw = Math.atan2(tx - player.x, tz - player.z); player.heading = player.yaw;
    player.pitch = Math.atan2(ty - e.y, Math.hypot(tx - player.x, tz - player.z)); levelLook = false;
  };
  const POSES: Record<string, () => void> = {
    door: () => { setView('first'); const p = L(...DOOR_START); player.place(p[0], p[1]); const t = L(29.8, 9.65); lookAtPoint(t[0], 2.2, t[1]); },
    'tv-east': () => { setView('third'); const p = L(25.5, 6.4); player.place(p[0], p[1]); const t = L(3.6, 8.2); lookAtPoint(t[0], 1.5, t[1]); },
    stall: () => { setView('third'); player.place(lot.spawn.x, lot.spawn.z); const t = L(6.4, 16.5); lookAtPoint(t[0], 1.5, t[1]); },
    // (2026-12-08, the storefront) the storefront head-on from the walk, as the owner's ref frames it
    // (2026-12-09, the mirror) on the walk in front of the door, looking a little east of it (the ref's framing mirrored:
    // the patio on the left, the mural and the hedge wall on the right)
    storefront: () => { setView('third'); const dc = (MAIN_DOOR.u0 + MAIN_DOOR.u1) / 2, p = L(dc, -6.4); player.place(p[0], p[1]); const t = L(dc - 0.95, 0.2); lookAtPoint(t[0], 2.9, t[1]); },
    // (2026-12-09, the mirror) from just inside the patio's east end (by the gate) looking west down its length
    patio: () => { setView('third'); const p = L(PATIO.u0 + 1.0, -2.75); player.place(p[0], p[1]); const t = L(PATIO.u1 - 1.0, -2.75); lookAtPoint(t[0], 1.0, t[1]); },
    // the target the unit's centre (u 15 since the building's 30 m), 35 m away at 55 degrees, facing +v (setView's own move to your position is replaced)
    // (owner, 2026-12-08) the back door from the lot, where the owner's screenshot stood: the guard beside it
    backdoor: () => { setView('third'); const p = L(9.6, 23.5); player.place(p[0], p[1]); const t = L(8.4, 16.5); lookAtPoint(t[0], 1.3, t[1]); },
    'backdoor-near': () => { setView('third'); const p = L(9.0, 19.3); player.place(p[0], p[1]); const t = L(GUARD_AT[0], GUARD_AT[1]); lookAtPoint(t[0], 1.4, t[1]); },
    overhead: () => { const c = L(15, 8); setView('overhead'); overhead.moveTo({ target: new THREE.Vector3(c[0], 0, c[1]), yaw: F.yawFromFrame(0, 1), pitch: (55 * Math.PI) / 180, dist: 35 }); overhead.snap(); },
  };
  const simulate = (n: number, stick: { x: number; y: number; run: boolean }, untilStop = false) => {
    const path: number[] = [], blocks: Record<string, number> = {};
    player.lastGaveUp = null;
    for (let i = 0; i < n; i++) {
      if (untilStop && !player.path) break;
      simStep(stick);
      const g = F.toGame(player.x, player.z);
      path.push(+g[0].toFixed(4), +g[1].toFixed(4));
      if (player.lastBlock) blocks[player.lastBlock] = (blocks[player.lastBlock] ?? 0) + 1;
    }
    return { path, blocks, end: hooks.pos() };
  };
  const shiftCollider = (c: Record<string, unknown>) => {
    const [ox, oz] = F.origin, out: Record<string, unknown> = { ...c };
    if (c.k === 'circ') { out.x = (c.x as number) + ox; out.z = (c.z as number) + oz; }
    else if (c.k === 'seg') { out.ax = (c.ax as number) + ox; out.az = (c.az as number) + oz; out.bx = (c.bx as number) + ox; out.bz = (c.bz as number) + oz; }
    else out.pts = (c.pts as number[]).map((v, i) => v + (i % 2 ? oz : ox));
    return out;
  };
  const frameRing = (r: P2[]) => r.map(([x, z]) => F.toFrame(x, z).map((v) => +v.toFixed(3)));
  const gate = venue.colliders.find((c) => c.tag === 'gate')!;
  let ctxInfo = () => ({ lost: 0, restored: 0, isLost: false });
  /** the walk from the host stand to your car (walkBegin, walkStep): what each step saw */
  const walkLog = { steps: 0, camJumpMax: 0, camJumpAt: -1, playerStepMax: 0, states: [] as { step: number; state: string }[], camPrev: new THREE.Vector3(), started: false, fadeSeen: false };
  const shoelace = (r: P2[]) => { let a = 0; for (let i = 0; i < r.length; i++) { const [x0, z0] = r[i], [x1, z1] = r[(i + 1) % r.length]; a += x0 * z1 - x1 * z0; } return Math.abs(a) / 2; };
  /** the frame as drawn, read back: mean luma (0-255), the share of near-black pixels (luma < 10) and the luma's spread */
  const readFrame = () => {
    const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, buf = new Uint8Array(w * h * 4);
    renderer.setRenderTarget(null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    let sum = 0, sum2 = 0, black = 0, n = 0;
    for (let i = 0; i < buf.length; i += 4 * 7) { const y = 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2]; sum += y; sum2 += y * y; if (y < 10) black++; n++; }
    const mean = sum / n;
    return { w, h, mean: +mean.toFixed(1), black: +(black / n).toFixed(4), spread: +Math.sqrt(Math.max(0, sum2 / n - mean * mean)).toFixed(1) };
  };
  /** a body's leg and arm joints (world, local metres), its place and facing, and a speed: the walk-cycle check's input */
  const legsOf = (g: THREE.Object3D, speed: number) => {
    g.updateMatrixWorld(true);
    const out: Record<string, number[]> = {}, v = new THREE.Vector3();
    for (const n of ['hips', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR', 'armL', 'handL', 'armR', 'handR']) {
      const b = g.getObjectByName(n); if (!b) continue; b.getWorldPosition(v); out[n] = [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
    }
    return { j: out, x: +g.position.x.toFixed(4), y: +g.position.y.toFixed(4), z: +g.position.z.toFixed(4), heading: +g.rotation.y.toFixed(4), speed: +speed.toFixed(3) };
  };
  const hooks = {
    /** your car's driver's door (preview/car-doors.ts state, plus a butterfly's hold beside the car) */
    carDoor: () => carDoor.state(),
    posedDoor: (a: number | null) => { carDoor.pose(a); return carDoor.state(); },
    /** whether your own body is drawn (third person, or a crossing's step) */
    /** whether your own body is drawn and in the camera's view (repair round: the group's visible flag alone is set in
     *  first person too) */
    avatarShown: () => {
      if (!person?.group.visible || player.view !== 'third') return false;
      const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      return f.containsPoint(new THREE.Vector3(player.x, player.y + 1, player.z));
    },
    /** the leaf's least distance over its travel to a person standing at the spawn point (and where you stand now) */
    doorClear: () => { const s = lot.spawn; return { spawn: s ? carDoor.clearOf(s.x, s.z) : null, here: carDoor.clearOf(player.x, player.z) }; },
    /** a neighbour parked close on the driver's side (a stand-in box, drawn, and its collider): the bay's limit again */
    neighbour: (gap: number | null = 0.9) => {
      const was = scene.getObjectByName('test-neighbour');   // (one at a time; null takes it away)
      if (was) { set.all.splice(set.all.indexOf(was.userData.col), 1); set.rebuild(); was.removeFromParent(); }
      if (gap === null) return carDoor.neighbour();
      const g = mine.group, yaw = g.rotation.y, c = Math.cos(yaw), sn = Math.sin(yaw);
      // the car's left (-x in its frame) at 1.0 m half-width + gap + the neighbour's own 0.95 m half-width
      const off = 1.0 + gap + 0.95, x = g.position.x - off * c, z = g.position.z + off * sn;
      const col = box(x, z, 1.9, 4.6, yaw, 'car', true, false); set.add(col); set.rebuild();
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.25, 4.6), new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.6 }));
      m.position.set(x, 0.625, z); m.rotation.y = yaw; m.name = 'test-neighbour'; m.userData.col = col; scene.add(m);
      return carDoor.neighbour();
    },
    ready: false, frames: 0, buildMs: 0,
    /** (2026-12-21) everyone here, and the regulars' pool: who they are and how they look (tests/crowd-variety.mjs) */
    guests() { return life.crowd ? life.crowd.people() : []; },
    /** (2026-12-21) a drawn guest's face through its moods, as the shader takes it: brow, eyes, mouth, under (the checks) */
    guestMoods() {
      const p = (life.crowd?.npcs.find((n) => n.p && n.mode === 'live' && n.draw !== 'card' && n.draw !== 'off'))?.p; if (!p) return null;
      const v = (p.group.userData.faceU as { a: { value: { x: number; y: number; z: number; w: number } } }).a.value, at = () => [v.x, v.y, v.z, v.w], run = (s: number, f: () => boolean) => { for (let t = 0; t < s; t += 0.05) { p.update(0.05); if (f()) return at(); } return at(); };
      p.setExpression('hearts', 0); const rest = [guestOf(p.options)!.face.eyes, guestOf(p.options)!.face.mouth];
      const calm = () => v.y === rest[0] && v.z === rest[1], before = run(2, calm);
      p.setExpression('hearts', 1); const hearts = at(); p.setExpression('hearts', 0);
      const shut = run(8, () => v.y !== rest[0]), blink = shut[1] !== rest[0];
      run(1, calm); p.say('', 1); const talk = run(1, () => v.z !== rest[1]); p.say('', 0);
      return { before, hearts, blink, talk, after: run(2, calm) };
    },
    regulars() { return life.crowd ? life.crowd.regularsList() : []; },
    /** (cast) the avatar's character (null: the archetype look) and its skin tone; and which of the eight characters anyone here is (null, everyone: they're their own people) */
    // (cast r2) each person's `face`: a point a metre in front of them (the face-on crowd frames)
    cast() { const pool = life.crowd ? life.crowd.castPool() : []; return { avatar: castOf(personOpts), choice: choice.character, skin: personOpts.look.skin, hair: personOpts.look.hair, height: personOpts.body.height, pool, notCast: pool.filter((x) => !x).length, people: pool.length, where: life.crowd ? life.crowd.npcs.filter((n) => n.p && n.p.group.visible).map((n) => ({ ...G(n.x, n.z), cast: castOf(n.opts), draw: n.draw, lod: n.p!.stats().lod, face: G(n.x + Math.sin(n.p!.group.rotation.y), n.z + Math.cos(n.p!.group.rotation.y)) })) : [], you: person ? { lod: person.stats().lod, tris: person.stats().tris } : null }; },
    attribution: (slice as { attribution: string }).attribution,
    lastCall() { return lastCall.active; },
    viewTransition() { return blend.active; },
    setClock(day: number | string, hour: number) { driveSky = undefined; live = false; clock = { day: C.parseDay(day), hour: clamp(hour, 0, 23.99) }; applyClock(); return hooks.clock(); },
    liveClock() { driveSky = undefined; live = true; applyClock(); return hooks.clock(); },
    /** the sky's light as it is set now, with the lamps' share (tests/walk-light.mjs) */
    light() { return { ...env.reading(), night: +night.toFixed(3), neon: +LOT_NEON.level.value.toFixed(3), clock: C.fmtClock(clock), programs: (renderer.info.programs ?? []).map((p) => p.name) }; },
    /** the steady crowd's rule (steady.ts): the guest target for a number of players (roadmap: no players today) */
    crowdTarget(players = 0) { return crowdTarget(players); },
    clock() { return { day: clock.day, hour: clock.hour, label: C.fmtClock(clock), open, level, share: +share.toFixed(3), night: +night.toFixed(3), business: Sch.businessDay(S, clock.day, clock.hour) }; },
    setQuality(q0: Quality | 'high') { const qq = asQuality(q0); if (!qq || !PRESET[qq]) throw new Error('quality: low, hd (or high) or ultra'); if (qq === 'ultra' && !ultraUnlocked) throw new Error('ultra is locked'); const rebuild = PRESET[qq].people !== PRESET[quality].people; applyQuality(qq, rebuild); if (wantsLod0(qq)) buildLod0(); avDirty = true; return quality; },
    stats() {
      const pass = measurePass(), maps = measureMaps(pass), ao = measureAo();
      // the frame's own count again (the measuring renders above don't touch the last frame's figures)
      return {
        ...life.crowdStats(),
        pass, frame: { ...frameStats }, maps, ao,
        drawCalls: frameStats.calls, calls: frameStats.calls, triangles: frameStats.tris, simMs: +simMs.toFixed(3), frameMs: +frameMs.toFixed(1),
        quality, view, state: vis.state, frames, open, crowd: level, share: +share.toFixed(3),
        parkedCars: parked.count, seats: venue.seats.length, colliders: set.all.filter((o) => o.on).length,
        textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: renderer.info.programs?.length ?? 0,
        avatar: person ? { lod: person.stats().lod, tris: person.stats().tris, calls: person.stats().calls, buildMs: person.stats().buildMs } : null,
        pixelRatio: renderer.getPixelRatio(), rescues: player.rescues, gtao: !!gtao,
      };
    },
    go(x: number, z: number) { const [lx, lz] = toL(x, z); player.seat = null; showPath(null); carPath = null; const ok = player.place(lx, lz); return ok ? G(player.x, player.z) : null; },
    tap(x: number, z: number) { const [lx, lz] = toL(x, z); const p = tapGo(lx, lz, null); return p ? { waypoints: p.map(([a, b]) => G(a, b)), length: +p.reduce((s, c, i) => (i ? s + Math.hypot(c[0] - p[i - 1][0], c[1] - p[i - 1][1]) : 0), 0).toFixed(2) } : null; },
    tapSeat(id: number) { const st = venue.seats[id]; if (!st) return null; const p = tapGo(st.ax, st.az, st); return p ? { waypoints: p.map(([a, b]) => G(a, b)), length: +p.reduce((sum, c, i) => (i ? sum + Math.hypot(c[0] - p[i - 1][0], c[1] - p[i - 1][1]) : 0), 0).toFixed(2) } : null; },
    tapScreen(x: number, y: number) { const p = tapScreen(x, y); return p ? { waypoints: p.length, goal: player.pathGoal?.seat ? `seat ${player.pathGoal.seat.id}` : 'ground' } : null; },
    /** look from where you stand at a point (game x, height, game z), place the camera as a frame would, and tap the
     *  screen's centre: what the tap's ray met and where it sends you */
    tapLook(x: number, y: number, z: number) {
      const [lx, lz] = toL(x, z); fixedCam = null; lookAtPoint(lx, y, lz); placeCamera(0); camera.updateMatrixWorld();
      lastTapHit = null; lastSnap = null;
      const p = tapScreen(canvas.clientWidth / 2, canvas.clientHeight / 2, false);
      const hit = lastTapHit as { name: string; x: number; y: number; z: number } | null;
      const sn = lastSnap as { from: P2; to: P2 | null; d: number } | null;
      const snap = sn ? { from: F.toFrame(sn.from[0], sn.from[1]).map((v) => +v.toFixed(3)), to: sn.to ? F.toFrame(sn.to[0], sn.to[1]).map((v) => +v.toFixed(3)) : null, d: +sn.d.toFixed(3) } : null;
      const hf = hit ? F.toFrame(hit.x, hit.z) : null;
      const goal = p ? p[p.length - 1] : null, gf = goal ? F.toFrame(goal[0], goal[1]) : null;
      return { hit: hit && hf ? { name: hit.name, u: +hf[0].toFixed(3), v: +hf[1].toFixed(3), y: +hit.y.toFixed(3) } : null, path: p ? p.length : null, goal: gf ? { u: +gf[0].toFixed(3), v: +gf[1].toFixed(3), indoor: def.indoor(gf[0], gf[1]) } : null, snap, toast: hud.toastText };
    },
    /** every visible mesh a ray from a to b (game x, height, game z) meets, nearest first, up to the segment's end */
    rayHits(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
      const [lax, laz] = toL(ax, az), [lbx, lbz] = toL(bx, bz);
      const o = new THREE.Vector3(lax, ay, laz), d = new THREE.Vector3(lbx - lax, by - ay, lbz - laz), len = d.length(); d.normalize();
      const rc = new THREE.Raycaster(o, d, 0, len);
      const shown = (m: THREE.Object3D) => { for (let q2: THREE.Object3D | null = m; q2; q2 = q2.parent) if (!q2.visible) return false; return true; };
      return rc.intersectObjects(scene.children, true).filter((h) => (h.object as THREE.Mesh).isMesh && shown(h.object)).slice(0, 8).map((h) => ({ name: h.object.name, d: +h.distance.toFixed(3) }));
    },
    act() { const did = doAction(1); return { did, now: [...available()] }; },
    actions() { return [...available()]; },
    view(v?: BarView) { return setView(v); },
    /** (tests) the cheetah on the roof, and the lens's angle */
    cheetah() { return cheetah ? { ...cheetah.report(), fov: +camera.fov.toFixed(2) } : null; },
    /** (tests) turn to look at a point of the page's own metres */
    lookTo(x: number, y: number, z: number) { lookAtPoint(x, y, z); },
    /** (2026-12-08) the settings sheet: open or not, its page, the rows' titles and grey lines, Resume's box */
    settings() { return { ...barHud.settingsState(), view, quality }; },
    look(yawDeg: number, pitchDeg: number) { levelLook = false; player.yaw = (yawDeg * Math.PI) / 180; player.pitch = (pitchDeg * Math.PI) / 180; if (!player.seat) player.heading = player.yaw; return true; },
    walk(sx: number, sy: number, seconds: number, run = false) { return simulate(Math.round(seconds / STEP), { x: sx, y: sy, run }); },
    sim(seconds: number, untilStop = false) { return simulate(Math.round(seconds / STEP), { x: 0, y: 0, run: false }, untilStop); },
    pos() { const gu = player.lastGaveUp, [u, v] = F.toFrame(player.x, player.z); return { ...G(player.x, player.z), lx: +player.x.toFixed(3), lz: +player.z.toFixed(3), u: +u.toFixed(3), v: +v.toFixed(3), y: +player.y.toFixed(3), heading: +player.heading.toFixed(3), yaw: +player.yaw.toFixed(3), sitting: player.seat ? player.seat.id : null, view, moving: !!player.path, speed: +player.speed.toFixed(3), indoors: player.indoors, gaveUp: gu ? { by: gu.by, ...G(gu.x, gu.z), left: +gu.left.toFixed(2) } : null }; },
    /** the game's venue passport reads this once a second (src/game/Game.ts venuePoll): the bar's named spots, what you're
     *  doing and how many orders you've placed; the stamps and the time are the game's */
    passport() {
      const x = player.x, z = player.z, [u, v] = F.toFrame(x, z), within = (a: number, b: number, c: number, d: number) => u > a && u < b && v > c && v < d;
      const nearStall = def.parking.stalls.some((s) => Math.hypot(s.x - x, s.z - z) < 6);
      const inside = def.indoor(u, v);
      const spot = within(25.9, 29.8, 3.3, 16.0) ? 'bar' : v < 0.3 && u > PATIO.u0 - 0.1 && u < PATIO.u1 ? 'patio'
        : within(8.9, 17.4, 4.3, 9.5) || within(DARTS.u0, DARTS.u1, 11.5, 15.8) || within(sbU(3.2), sbU(9.9), 1.0, 1.9) ? 'games'
        : BOOTH_US.some((b0) => within(b0, b0 + 2.15, 0.75, 2.35)) ? 'booths' : nearStall ? 'lot' : !inside && v >= 0.3 ? 'front' : null;
      return { spot, sitting: !!player.seat, moving: !!player.path || player.speed > 0.2, talking: !!life.crowd?.social.youIn, orders: life.log.filter((l) => /^order \d+: .* at (the bar|a table)/.test(l.what)).length, paused: hud.paused, ...G(x, z) };
    },
    colliders() { return exportColliders(set).map((c) => shiftCollider(c as Record<string, unknown>)); },
    region() { const r = grid.exportRegion(); return { ...r, x0: r.x0 + F.origin[0], z0: r.z0 + F.origin[1] }; },
    seats() { return venue.seats.map((s) => ({ id: s.id, kind: s.kind, at: s.at, y: s.y, ...G(s.x, s.z), approach: G(s.ax, s.az) })); },
    randomFree(n: number, seed = 1) {
      const r = rand(seed), out: { x: number; z: number }[] = [];
      for (let k = 0; out.length < n && k < n * 400; k++) {
        const x = lerp(grid.x0, grid.x0 + grid.nx * 0.5, r()), z = lerp(grid.z0, grid.z0 + grid.nz * 0.5, r());
        if (grid.isFree(x, z) && player.clearance(x, z) >= RADIUS + 0.02) out.push(G(x, z));
      }
      return out;
    },
    render() { render(); return { calls: frameStats.calls, triangles: frameStats.tris }; },
    freeze(on: boolean) { frozen = on; return frozen; },
    /** (2026-12-21) Chad's "Fan Club" (fans.ts): its state (places in game coordinates), the press (as the button and F),
     *  the people who could be fans now, the gate (a mode's block), and a spot near the most of them */
    fans() { const r = fans.report(); return { ...r, phone0: r.phone0 ? { ...r.phone0, ...G(r.phone0.x, r.phone0.z) } : null, you: { ...G(player.x, player.z), y: +player.y.toFixed(3) }, fans: r.fans.map((f) => ({ ...f, ...G(f.x, f.z), place: f.place ? G(f.place.x, f.place.z) : null })), people: life.crowd.npcs.filter((n) => n.fan || n.p?.group.userData.hearts).map((n) => ({ id: n.id, hearts: !!n.p?.group.userData.hearts, fan: n.fan ?? null })) }; },
    fanPress() { return fans.press(); },
    fanEligible() { return fans.eligibleNow().map((e) => ({ ...e, ...G(e.x, e.z) })); },
    /** (for the checks) the cooldown's last `s` seconds only, so a check needn't wait the 40 s out */
    fanCool(s = 0.05) { const c = fans.club; if (c && c.phase === 'cool') c.coolLeft = Math.min(c.coolLeft, s); return c?.coolLeft ?? null; },
    /** (for the checks) who each of these people is built from (the cast); the bar's staff aren't guests at all */
    fanCast(ids: number[]) { return ids.map((id) => { const n = life.crowd.byId(id); return n ? { id, name: n.name, cast: castOf(n.opts), woman: womanOf(n.opts).woman, age: womanOf(n.opts).age, staff: false } : { id, cast: null, staff: null }; }); },
    /** (for the checks) where these people are now (game coordinates) and whether they're seated */
    fanWhere(ids: number[]) { return ids.map((id) => { const n = life.crowd.byId(id); return n ? { id, ...G(n.x, n.z), seated: life.crowd.seatedAt(n), seat: life.crowd.placeIsSeat(n) } : { id, x: NaN, z: NaN, seated: false }; }); },
    fanGate(reason: string, on: boolean) { fanClubGate.block(reason, on); return fanClubGate.enabled; },
    fanStage(min = 4) {
      const el = fans.eligibleNow();
      let best: { x: number; z: number; k: number; room: number; yaw: number } | null = null;
      for (const a of el) for (let i = 0; i < 24; i++) {
        const ang = (i / 12) * Math.PI * 2, rr = i < 12 ? 3.0 : 5.0, x = a.x + Math.sin(ang) * rr, z = a.z + Math.cos(ang) * rr;
        if (!grid.isFree(x, z) || life.crowd.bodyNear(x, z, 1.2, null)) continue;
        const near = el.filter((e) => Math.hypot(e.x - x, e.z - z) < 16);
        if (near.length < Math.min(min, el.length)) continue;
        let cx = 0, cz = 0; for (const e of near) { cx += e.x; cz += e.z; } cx /= near.length; cz /= near.length;
        const yaw = Math.atan2(cx - x, cz - z);
        const room = arcPlaces({ x, z }, yaw, FAN.max, (px, pz) => grid.isFree(px, pz) && !life.crowd.bodyNear(px, pz, 0.55, null)).length;
        const k = near.length * 10 + room * 3 - Math.hypot(cx - x, cz - z) * 0.5;
        if (!best || k > best.k) best = { x, z, k, room, yaw };
      }
      if (!best) return null;
      player.seat = null; player.path = null; player.place(best.x, best.z); player.yaw = best.yaw; player.heading = best.yaw;
      return { ...G(player.x, player.z), yaw: +best.yaw.toFixed(3), room: best.room, near: el.filter((e) => Math.hypot(e.x - best!.x, e.z - best!.z) < 18).length };
    },
    /** (2026-12-21, the walking check) the page frozen, n frames of a fixed step with the stick held (none: still), every
     *  figure drawn sampled after each frame (engine/figure-probe.ts); `every` samples one frame in that many */
    stepFrames(n: number, dt = 1 / 30, stick: { x: number; y: number; run?: boolean } | null = null, every = 1) {
      frozen = true;
      const st = stick ? { x: stick.x, y: stick.y, run: !!stick.run } : { x: 0, y: 0, run: false }, out: { t: number; figs: FigureSample[] }[] = [];
      let t = performance.now();
      const who = new Map<THREE.Object3D, string>(), seated = new Map<THREE.Object3D, () => number>();
      for (let i = 0; i < n; i++) {
        t += dt * 1000; frameBody(dt, t, st);
        if (i % 15 === 0) { who.clear(); seated.clear(); life.crowd?.figureNames(who, seated); if (person) who.set(person.group, 'you'); }
        if ((i + 1) % every === 0) out.push({ t: +((i + 1) * dt).toFixed(4), figs: sampleFigures(scene, camera, life.crowd ? life.crowd.flatFigures() : [], who, seated) });
      }
      return { dt, quality, samples: out };
    },
    /** (Vega & Vinnie's) the inside and the patio, m2, and their ratio (the owner: the inside is 3 to 4 times the patio) */
    areas() { const inside = shoelace(site.unitInner), patio = patioArea(); return { inside: +inside.toFixed(1), patio: +patio.toFixed(1), ratio: +(inside / patio).toFixed(3), patioBox: PATIO, lot: +shoelace(site.lot).toFixed(1), lotMapped: +shoelace(site.lotMapped).toFixed(1), lotBed: +shoelace(site.lotBed).toFixed(1), stalls: def.parking.stalls.length }; },
    /** where outside.ts put the photos' pieces (game x, z), and which stalls it painted as accessible */
    outside() { return { ...OUTSIDE, adaStalls: outside.ada.map((i) => ({ i, ...G(def.parking.stalls[i].x, def.parking.stalls[i].z) })), yourStall: G(site.yourStall.x, site.yourStall.z), door: G(lot.door.x, lot.door.z) }; },
    exposure() { return { now: +renderer.toneMappingExposure.toFixed(3), target: +exposureTarget().toFixed(3) }; },
    context() { return ctxInfo(); },
    /** draw one frame now and read it back (mean luma, near-black share, spread) */
    readFrame() { render(); return readFrame(); },
    /** (2026-12-09) the render guard: what it checked and saw, the step-downs, the toast, the quality now */
    renderHealth() { return { quality, ...guard.log, steps: [...guard.log.steps], toast: hud.toastText, floatTargets: guard.floatTargets() }; },
    /** (test hook) a small quad at the middle of the view that writes NaN into the HDR frame (as the cones did on the
     *  owner's iPhone), to prove the guard catches a black frame; false takes it away */
    poisonFrame(on = true) {
      const old = scene.getObjectByName('nan-poison'); if (old) { scene.remove(old); (old as THREE.Mesh).geometry.dispose(); ((old as THREE.Mesh).material as THREE.Material).dispose(); }
      if (!on) return false;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.04), new THREE.ShaderMaterial({ uniforms: { uNeg: { value: -1 } }, vertexShader: 'void main() { gl_Position = vec4( position.xy * 2.0, 0.0, 1.0 ); }', fragmentShader: 'uniform float uNeg; void main() { gl_FragColor = vec4( vec3( sqrt( uNeg ) ), 1.0 ); }', depthTest: false, toneMapped: false }));
      const q0 = quality; m.onBeforeRender = () => { (m.material as THREE.ShaderMaterial).uniforms.uNeg.value = quality === q0 ? -1 : 1; };   // (only at the preset it was put in: the step-down is the cure)
      m.name = 'nan-poison'; m.frustumCulled = false; m.renderOrder = 99; scene.add(m); guard.soon(); return true;
    },
    /** (2026-12-09) the view drawn once into a half-float target and read back: non-finite pixels (NaN, Inf), pixels over
     *  100, the brightest value and the box the non-finite ones lie in (a NaN there is what bloom spreads to black) */
    hdrProbe() {
      const s = renderer.getDrawingBufferSize(new THREE.Vector2()), rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType });
      renderer.shadowMap.needsUpdate = renderer.shadowMap.enabled; renderer.setRenderTarget(rt); renderer.render(scene, camera);
      const buf = new Uint16Array(s.x * s.y * 4); renderer.readRenderTargetPixels(rt, 0, 0, s.x, s.y, buf); renderer.setRenderTarget(null); rt.dispose();
      let nan = 0, inf = 0, big = 0, max = 0; const box = [1e9, 1e9, -1, -1];
      for (let i = 0; i < buf.length; i++) { if (i % 4 === 3) continue; const e = (buf[i] >> 10) & 31, m = buf[i] & 1023; const v = THREE.DataUtils.fromHalfFloat(buf[i]);
        if (e === 31) { if (m) nan++; else inf++; const p = (i >> 2), x = p % s.x, y = (p / s.x) | 0; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); } else { if (v > 100) big++; if (v > max) max = v; } }
      return { w: s.x, h: s.y, nan, inf, big, max, box };
    },
    /** the walk from the host stand to your car as the Car button makes it: you stand by the host stand facing the
     *  door, the page's own loop is held, and the Car button's action runs (walkStep advances it) */
    walkBegin(o: { view?: 'first' | 'third'; from?: [number, number]; faceDoor?: boolean } = {}) {
      frozen = true; fixedCam = null; life.closeRadial();
      setView(o.view ?? 'third');
      const [fu, fv] = o.from ?? [7.3, 3.5], p = L(fu, fv); player.seat = null; player.place(p[0], p[1]);
      // (2026-12-08, two doors) facing the door nearest your car (the back door, for the lot's stalls)
      const dn = venue.doors.filter((x) => x.id !== 'gate').map((x) => L(x.centre[0], x.centre[1])).sort((a, b) => Math.hypot(a[0] - lot.door.x, a[1] - lot.door.z) - Math.hypot(b[0] - lot.door.x, b[1] - lot.door.z))[0];
      const d = dn; player.yaw = Math.atan2(d[0] - player.x, d[1] - player.z); player.heading = player.yaw; player.pitch = -0.08; player.resetCamEase();
      walkLog.fadeSeen = false;
      handleAction('car');
      const path = player.path ? (player.path as unknown as { length?: number }) : null;
      placeCamera(STEP); camera.updateMatrixWorld(); vis.update(camera, view, quality, nearPoint(), true); exposure = exposureTarget(); renderer.toneMappingExposure = exposure;
      Object.assign(walkLog, { steps: 0, camJumpMax: 0, camJumpAt: -1, playerStepMax: 0, states: [{ step: 0, state: vis.state }], started: true });
      walkLog.camPrev.copy(camera.position);
      return { from: G(player.x, player.z), to: G(lot.door.x, lot.door.z), walking: !!player.path, pathPoints: path?.length ?? null, state: vis.state, toCar: onCarWalk() };
    },
    /** n steps of the walk (each a sim step, the doors, the camera, the avatar, the visibility rule and the exposure,
     *  as the frame runs them), then one frame drawn and read back */
    walkStep(n: number, o: { read?: boolean; stick?: { x: number; y: number; run?: boolean }; batch?: boolean } = {}) {
      // (2026-12-09) `stick`: held on the stick for the n steps (the walk-cycle frames); `batch`: the avatar updated once
      // for the n steps, as a slow phone's frame does (the frame loop runs up to 6 sim steps, then one avatar update)
      const stick = { x: o.stick?.x ?? 0, y: o.stick?.y ?? 0, run: !!o.stick?.run };
      for (let i = 0; i < n; i++) {
        const px = player.x, pz = player.z;
        updateDoors(STEP); simStep(stick);
        const hide = placeCamera(STEP); if (!o.batch) updateAvatar(STEP, hide); else if (i === n - 1) updateAvatar(STEP * n, hide);
        if (vis.update(camera, view, quality, nearPoint())) { avDirty = true; walkLog.states.push({ step: walkLog.steps, state: vis.state }); }
        easeExposure(STEP);
        const cj = camera.position.distanceTo(walkLog.camPrev), ps = Math.hypot(player.x - px, player.z - pz);
        if (cj > walkLog.camJumpMax) { walkLog.camJumpMax = cj; walkLog.camJumpAt = walkLog.steps; }
        walkLog.playerStepMax = Math.max(walkLog.playerStepMax, ps);
        walkLog.camPrev.copy(camera.position); walkLog.steps++;
        const cover = document.getElementById('fade');
        if (cover && Number(getComputedStyle(cover).opacity)>0) walkLog.fadeSeen = true;
      }
      if (!onCarWalk()) carPath = null;                                    // (as the frame loop does)
      parked.update(nearPoint().x, nearPoint().z);
      // the action buttons as the frame loop sets them (a frozen walk frame showed a stale "Drive")
      { const av = available(); if (av[0] !== shownAct[0] || av[1] !== shownAct[1]) { shownAct[0] = av[0]; shownAct[1] = av[1]; hud.setActions(av[0], av[1]); } }
      env.update(STEP * n, simDate); env.follow(_follow.set(player.x, player.y, player.z), camera, performance.now() / 1000, STEP * n);
      const t0 = performance.now(); render(); const ms = performance.now() - t0; frames++;
      const read = o.read === false ? null : readFrame();
      const [u, v] = F.toFrame(player.x, player.z), [cu, cv] = F.toFrame(camera.position.x, camera.position.z);
      // what's pressed against the lens: of 33 level rays across the view from the camera, the share that meet a wall,
      // glass or a closed door within 0.45 m; the camera's clearance to the nearest; the distance to the nearest door
      let near = 0; const hf = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect), cy = (camera.getWorldDirection(_dir), Math.atan2(_dir.x, _dir.z));
      for (let k = 0; k < 33; k++) { const a = cy - hf + (2 * hf * k) / 32; if (set.ray(camera.position.x, camera.position.z, camera.position.x + Math.sin(a) * 0.45, camera.position.z + Math.cos(a) * 0.45, (c) => c.tall && c.tag !== 'pole' && c.tag !== 'tree') < 1) near++; }
      const doorD = Math.min(...venue.doors.map((d) => { const c = L(d.centre[0], d.centre[1]); return Math.hypot(c[0] - player.x, c[1] - player.z); }));
      return { step: walkLog.steps, pos: G(player.x, player.z), u: +u.toFixed(2), v: +v.toFixed(2), cam: { u: +cu.toFixed(2), v: +cv.toFixed(2), y: +camera.position.y.toFixed(2), clear: +player.tallClear(camera.position.x, camera.position.z).toFixed(3), nearShare: +(near / 33).toFixed(3) }, doorD: +doorD.toFixed(2), actions: [...shownAct], state: vis.state, walking: !!player.path, toCar: onCarWalk(), exposure: +renderer.toneMappingExposure.toFixed(3), renderMs: +ms.toFixed(1), calls: renderer.info.render.calls, read, nearCar: nearCar() };
    },
    carLog() { return carLog.slice(); },
    /** (test hook) the sun's map's triangles with the casters whose names match each pattern switched off in turn,
     *  and the casters' names and their draw ranges, to see what fills the map */
    sunBy(patterns: string[]) {
      const casters: THREE.Mesh[] = []; scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.castShadow) casters.push(m); });
      const sun = () => measureMaps(measurePass()).sun?.tris ?? 0;
      const base = sun(), out: Record<string, number> = {};
      for (const pt of patterns) { const re = new RegExp(pt), off = casters.filter((m) => re.test(m.name || m.parent?.name || '')); for (const m of off) m.castShadow = false; out[pt] = base - sun(); for (const m of off) m.castShadow = true; }
      const names: Record<string, number> = {}; for (const m of casters) { const k = (m.name || m.parent?.name || '?').replace(/[0-9]+/g, '#'); const g = m.geometry; const n = (g.drawRange.count !== Infinity ? g.drawRange.count : g.index ? g.index.count : g.attributes.position.count) / 3; names[k] = (names[k] ?? 0) + Math.round(n); }
      return { base, drop: out, names };
    },
    /** (test hook) each shadow map's casters as drawn into it (after culling and the draw ranges the shadow hooks set):
     *  triangles by caster name, per light, from one render with only that light's map updating */
    mapBy() {
      const rec = new Map<THREE.Camera, Map<string, number>>(), wrapped: [THREE.Mesh, THREE.Object3D['onBeforeShadow']][] = [];
      scene.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh || !m.castShadow) return;
        const prev = m.onBeforeShadow; wrapped.push([m, prev]);
        const fn = (r: unknown, ob: unknown, c: unknown, sc: THREE.Camera, g: THREE.BufferGeometry, dm: unknown, grp: { start: number; count: number } | null) => {
          (prev as unknown as (...a: unknown[]) => void).call(m, r, ob, c, sc, g, dm, grp);
          const total = g.index ? g.index.count : g.attributes.position.count;
          let st = g.drawRange.start, en = Math.min(total, g.drawRange.start + g.drawRange.count);
          if (grp) { st = Math.max(st, grp.start); en = Math.min(en, grp.start + grp.count); }
          const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
          const tris = Math.max(0, Math.floor((en - st) / 3)) * inst, k = (m.name || m.parent?.name || '?').replace(/[0-9]+/g, '#');
          let t = rec.get(sc); if (!t) { t = new Map(); rec.set(sc, t); } t.set(k, (t.get(k) ?? 0) + tris);
        };
        m.onBeforeShadow = fn as unknown as THREE.Object3D['onBeforeShadow'];
      });
      try {
        const maps = measureMaps(measurePass()), out: Record<string, { total: number; by: [string, number][] }> = {};
        const lights: [string, THREE.Light][] = [];
        if (renderer.shadowMap.enabled && env.sun.castShadow) lights.push(['sun', env.sun]);
        poolSpots.forEach((l, i) => { if (l && l.castShadow) lights.push([`pool-${i + 1}`, l]); });
        for (const [n, l] of lights) { const t = rec.get(l.shadow!.camera); out[n] = { total: maps[n]?.tris ?? 0, by: t ? [...t.entries()].sort((a, b) => b[1] - a[1]) : [] }; }
        return out;
      } finally { for (const [m, prev] of wrapped) m.onBeforeShadow = prev; }
    },
    /** (2026-12-09, the walk cycle) your avatar's leg and arm joints now (world, local metres), its body's place and
     *  facing, and the player's speed: the walk-cycle check reads the feet, knees and hands from it */
    avatarLegs() { const p = person; return p ? legsOf(p.group, player.speed) : null; },
    /** (the walk cycle, the people sharing the animator) n frames of the lot's people (unrendered, 1/60 s each, or `per`
     *  steps a frame), the joints of each walker on a path read after each frame, by walker */
    walkerSample(n: number, per = 1) {
      const out: ReturnType<typeof legsOf>[][] = [], ids = new Map<THREE.Object3D, number>();
      for (let i = 0; i < n; i++) {
        lotFolk.update(STEP * per, camera.position.x, camera.position.z);
        for (const w of lotFolk.walkers()) { if (!ids.has(w.g)) { ids.set(w.g, out.length); out.push([]); } out[ids.get(w.g)!][i] = legsOf(w.g, w.speed); }
      }
      return out;
    },
    /** (2026-12-09, the walk cycle) n sim steps with the stick held, unrendered, the avatar updated every step (or every
     *  `per` steps, a slow phone's frame), its joints read after each update */
    gaitSample(stick: { x: number; y: number; run?: boolean }, n: number, per = 1) {
      const st = { x: stick.x, y: stick.y, run: !!stick.run }, out: ReturnType<typeof hooks.avatarLegs>[] = [];
      for (let i = 0; i < n; i++) {
        updateDoors(STEP); simStep(st);
        const hide = placeCamera(STEP);
        if ((i + 1) % per === 0) { updateAvatar(STEP * per, hide); out.push(hooks.avatarLegs()); }
      }
      return out;
    },
    walkLog() { return { steps: walkLog.steps, camJumpMax: +walkLog.camJumpMax.toFixed(3), camJumpAt: walkLog.camJumpAt, playerStepMax: +walkLog.playerStepMax.toFixed(3), states: walkLog.states, fadeSeen: walkLog.fadeSeen }; },
    /** (2026-12-08) the third-person camera's conversation framing: the blend (0-1), whom it frames (their head), your
     *  head, the camera, and where the two heads land on the screen (CSS px; front: in front of the camera) */
    talkCam() {
      const r3 = (v: THREE.Vector3) => ({ x: +v.x.toFixed(3), y: +v.y.toFixed(3), z: +v.z.toFixed(3) });
      const scr = (v: THREE.Vector3) => { const p = v.clone().project(camera); return { x: +((p.x + 1) / 2 * innerWidth).toFixed(1), y: +((1 - p.y) / 2 * innerHeight).toFixed(1), front: p.z < 1 }; };
      const you = new THREE.Vector3(); if (person) person.eyes(you); else you.set(player.x, player.y + 1.55, player.z);
      const t = player.talkAt;
      const filled = (n: string) => { const m = person?.group.getObjectByName(n) as THREE.Mesh | undefined; return m ? !!(m.material as THREE.Material).userData.filled : null; };
      return { blend: +player.talkBlend.toFixed(3), view, frames: hooks.frames, avatarLod: person ? person.stats().lod : null, filled: { lod0: filled('lod0'), lod1: filled('lod1') }, them: t ? r3(t) : null, themScreen: t ? scr(t) : null, you: r3(you), youScreen: scr(you), cam: r3(camera.position), camToYou: +Math.hypot(camera.position.x - player.x, camera.position.z - player.z).toFixed(3) };
    },
    /** (2026-12-09) Faster inside on or off (Accessibility's switch), and its state */
    pace(on?: boolean) { if (on !== undefined) barHud.onPace(on); return { briskInside: player.briskInside, pressed: document.querySelector('#segPace [aria-pressed=true]')?.getAttribute('data-p') ?? null }; },
    reducedMotion(on: boolean) { hud.onMotion(on); return { reduced, bobOff: player.reducedMotion, transitionsOff: document.body.classList.contains('rm') }; },
    bobRange() { const ys: number[] = []; const e = new THREE.Vector3(); for (let i = 0; i < 60; i++) { player.step({ x: 0, y: 0.75, run: false }); ys.push(player.eyePos(e).y - player.y); } return +(Math.max(...ys) - Math.min(...ys)).toFixed(4); },
    camera(p?: [number, number, number, number, number, number] | null) { if (p === null) { fixedCam = null; return null; } if (p) { const a = toL(p[0], p[2]), b = toL(p[3], p[5]); fixedCam = { p: new THREE.Vector3(a[0], p[1], a[1]), t: new THREE.Vector3(b[0], p[4], b[1]) }; placeCamera(0); camera.updateMatrixWorld(); } return { p: G(camera.position.x, camera.position.z), y: camera.position.y, near: camera.near }; },
    /** (for the checks) how near the lens draws now (m), and where the staff on shift and the people from the car's side of the lot are */
    lens() { const c = camera.position; return { near: camera.near, clear: life.crowd ? life.crowd.clearance(c.x, c.z) : null, staff: (life.crowd?.staff ?? []).filter((s) => s.body.on).map((s) => ({ role: s.role, ...G(s.body.x, s.body.z), inside: indoorAt(s.body.x, s.body.z) })), visitors: visitors?.report().people.map((v) => ({ id: v.id, x: v.x, z: v.z })) ?? [] }; },
    toast() { return hud.toastText; },
    hint(on: boolean) { hud.hint(on); return hud.hintVisible; },
    hud() { const r = (id: string) => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: b.x, y: b.y, w: b.width, h: b.height, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && b.width > 0, text: e.textContent }; }; return { credit: r('credit'), crowd: r('crowd'), place: r('place'), act: r('act'), car: r('car'), viewBtn: r('viewBtn') }; },
    lotWorld() {
      return visitors && { cars: parked.placements(), ...visitors.report(),
        weather: env.weather, wet: env.wet, hour: clock.hour, streaks: !!env.rainLines?.visible,
        driver: { ...G(mine.group.position.x, mine.group.position.z), face: mine.group.rotation.y } };
    },
    yourCar() { return { stall: G(site.yourStall.x, site.yourStall.z), door: G(lot.door.x, lot.door.z), spawn: G(lot.spawn.x, lot.spawn.z), face: site.yourStall.face }; },
    breakdown() { return breakdown(); },
    // ---- the bar's own hooks
    frame() { return { O: site.frameCheck.computed.O, A: site.frameCheck.computed.A, B: site.frameCheck.computed.B, check: site.frameCheck }; },
    layout() {
      return {
        front: { walk: frameRing(venue.region.front), ramp: venue.layout.rampLow, planters: FRONT.planters, bikes: FRONT.bikes, frontWalk: venue.layout.frontRing },
        patio: { fence: [[PATIO.out.u0, southWallV(PATIO.out.u0)], [PATIO.out.u0, PATIO.out.v0], [PATIO.out.u1, PATIO.out.v0], [PATIO.out.u1, southWallV(PATIO.out.u1)]], inner: [[PATIO.u0, PATIO.v0], [PATIO.u1, PATIO.v0]], zones: PZONES },
        aisle416: { line: lot.aisle.map(([x, z]) => F.toFrame(x, z)), ribbon: frameRing(lot.aisleRibbon), width: FRONT.aisle.w },
        building: { host: frameRing(site.host.map(([x, z]) => toL(x, z))), unitOuter: site.unitOuter, unitInner: site.unitInner, rest: site.restRing },
        trees: TREES, lanePath: def.staffPath, handoff: HANDOFF, lane: (venue.layout as { lane: P2[][] }).lane, zones: ZONES, slots: venue.slots.map((s) => ({ id: s.id, zone: s.zone, group: s.group ?? null, kind: s.kind, at: s.at, r: s.r, stand: s.stand })),
        furniture: furniture(), lot: site.lot, stalls: def.parking.stalls.map((s) => ({ ...G(s.x, s.z), face: s.face, row: s.row, mine: s.mine, low: !!s.low })), sightStalls, fillBias: +site.fillBias.toFixed(4),
      };
    },
    // the camera first, then buildAll (its LOD 1 queue picks the nearest people from where the camera now is), then the
    // rule; a radial menu pinned to the old view closes
    pose(name: string) { const f = POSES[name]; if (!f) throw new Error('poses: ' + Object.keys(POSES).join(', ')); life.closeRadial(); hooks.setClock('Sat', 21); fixedCam = null; f(); blend.snap(); placeCamera(0); camera.updateMatrixWorld(); life.crowd.buildAll(); vis.update(camera, view, quality, nearPoint(), true); cutNow = setOverheadCut(); updateAvatar(0, view === 'first'); return { pose: name, state: vis.state, view, camera: { ...G(camera.position.x, camera.position.z), y: +camera.position.y.toFixed(2) } }; },
    vis() { return visReport(); },
    parkedColliders() { return parked.colliders.map((c) => ({ ax: c.ax, az: c.az, hx: c.hx, hz: c.hz, c: c.c, s: c.s })); },
    lotFolk() { return { ready: lotFolk.ready, folk: lotFolk.report() }; },
    // The lot normally builds one body per frame. Fully populate it at a
    // fixed instant for repeatable quality-switch memory measurements.
    buildLotFolk() {
      for (let n = lotFolk.count; n > 0 && !lotFolk.ready; n--) lotFolk.update(0, camera.position.x, camera.position.z);
      return lotFolk.ready;
    },
    /** S4: the look at this mode (look.ts), the Retro style's state (O15) and the Ultra entitlement (O29) */
    lookInfo() { return { ...barLook.report(), retroModule: 'lot57/retro.ts (Lot 57 P1d, through engine/retro.ts); RS1 (src/game/render/style.ts) not merged', pixelRatio: renderer.getPixelRatio(), scale: PRESET[quality].scale, composer: composer ? composer.passes.map((p, i) => (p === barLook.grade ? 'Grade' : p === gtao ? 'GTAO' : p === bloom ? 'Bloom' : i === 0 ? 'Render' : 'Output') + (p.enabled ? '' : ' (off)')) : null, entitlement: { unlocked: ultraUnlocked, by: entitlement.by }, ultraButton: document.querySelector('#segQ [data-q="ultra"]')?.textContent ?? null }; },
    bakeCube() { return barLook.bake(cubeAt, night, true); },
    /** S4's repair: release S4's look and sound as leaving the venue does, and report the renderer's memory before and
     *  just after (then one plain draw: at Low that uploads the standard materials' own maps the toon look had kept off
     *  the GPU, as the page would if it stayed; a test hook, the last call of a check) */
    releaseS4() { renderer.renderLists.dispose(); const before = { ...renderer.info.memory, programs: renderer.info.programs?.length ?? 0 }; releaseVisit(); const ctxState = sound.ctx ? 'open' : 'closed'; const after = { ...renderer.info.memory, programs: renderer.info.programs?.length ?? 0 }; renderer.render(scene, camera); return { before, after, afterDraw: { ...renderer.info.memory }, look: barLook.disposed, sound: ctxState, inScene: ['dance-lights', 'pendant-cones', 'pendant-dust'].filter((n) => !!scene.getObjectByName(n)) }; },
    /** S4's repair: the people's rim and fill gains, to see what they do to a near body (null leaves one as it is;
     *  the next change of graphics sets the rim back to the mode's) */
    peopleLight(rim: number | null, fill: number | null) { if (rim !== null) RIM_GAIN.value = rim; if (fill !== null) FILL_GAIN.value = fill; return { rim: RIM_GAIN.value, fill: FILL_GAIN.value }; },
    /** S4's repair: where a point in the frame's (u, v) at height y lands on the screen, in CSS pixels (the shots'
     *  pixel counts read the hero screen's centre circle through it), and whether it's in front of the camera */
    project(u: number, v: number, y: number) { const [x, z] = L(u, v), p = new THREE.Vector3(x, y, z).project(camera); return { x: +((p.x + 1) / 2 * innerWidth).toFixed(1), y: +((1 - p.y) / 2 * innerHeight).toFixed(1), front: p.z < 1 }; },
    /** S4's performance pass: the light streams' update timed over n calls at this mode's car count, at night (ms a call) */
    timeStreams(n = 200) { const t0 = performance.now(); for (let k = 0; k < n; k++) streams.update(simTime + k * 0.016, camera, true, streamCars(quality), barLook.streamLook); const ms = (performance.now() - t0) / n; streams.update(simTime, camera, night > 0.25, streamCars(quality), barLook.streamLook); return { cars: streamCars(quality), ms: +ms.toFixed(4) }; },
    /** S4's repair: the light streams' chains in the frame's (u, v) and their height, every 60 m (for framing the patio) */
    streamPath() { return streams.paths.map((p) => p.pts.filter((_, i) => i % 10 === 0).map((q, i) => { const [u, v] = F.toFrame(q[0], q[1]); return [+u.toFixed(1), +v.toFixed(1), +p.ys[i * 10].toFixed(1)]; })); },
    /** S4: the sound: start it (as a tap would), its state and levels; the mix's sliders by bus */
    audio(on = true) { if (on) sound.start(); return sound.report(); },
    setMix(bus: 'room' | 'screens' | 'music' | 'effects', v: number) { sound.setMix(bus, v); return sound.report().mix; },
    /** S1's check budget for the pass without people or items, at this preset and state */
    budget() { return { noPeople: NO_PEOPLE[quality][vis.state], budget: def.budgets[quality], alloc: ALLOC[quality] }; },
    /** the street sets as built, whatever the camera sees (every batch, the light streams at this preset's night count):
     *  calls and triangles of the near set, the far set and both, against this preset's allocation rows */
    streetBuilt() {
      const count = (g: THREE.Object3D) => {
        let calls = 0, tris = 0;
        g.traverse((o) => {
          const m = o as THREE.Mesh; if (!m.isMesh && !(o as THREE.Line).isLine) return;
          calls++; if (!m.isMesh) return;
          const geo = m.geometry, c = geo.index ? geo.index.count : geo.attributes.position.count;
          const inst = m === streams.head || m === streams.tail ? streamCars(quality) : (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
          tris += Math.round(c / 3) * inst;
        });
        return { calls, tris };
      };
      const near = count(streets.near.group), far = count(streets.far.group);
      return { quality, near, far, all: { calls: near.calls + far.calls, tris: near.tris + far.tris }, alloc: ALLOC[quality] };
    },
    // the street sets and the bridge rule, for S1's checks
    streetSets() {
      const near = streets.near, far = streets.far;
      const drawn = [...streets.drawnSegs.entries()].filter(([, d]) => d.near).map(([id, d]) => ({ id, w: d.w, area: Math.round(d.area), ys: d.ys }));
      return { counts: streets.counts(), nearIds: near.ids, farIds: far.ids, nearMeshes: near.meshes.map((m) => m.name), farMeshes: far.meshes.map((m) => m.name), farMode: far.mode, drawn, streams: { head: streams.head.count, tail: streams.tail.count, cars: streamCars(quality), perPath: [...streams.perPath], paths: streams.paths.map((p) => ({ length: Math.round(p.L), yMin: +Math.min(...p.ys).toFixed(2), yMax: +Math.max(...p.ys).toFixed(2) })) } };
    },
    bridges() {
      const ids = [222, 232, 358, 360, 361, 362, 365, 424, 425, 438, 560, 561, 562];
      const heights = Object.fromEntries(ids.map((id) => { const p = streets.net.pieces.get(id); return [id, p ? { L: Math.round(p.L), br: p.br, tn: p.tn, w: p.w, hMin: +Math.min(...[0, 0.25, 0.5, 0.75, 1].map((t) => streets.net.height(id, t * p.L))).toFixed(2), hMax: +Math.max(...[0, 0.25, 0.5, 0.75, 1].map((t) => streets.net.height(id, t * p.L))).toFixed(2), onSpan: p.br.length ? +streets.net.height(id, ((p.br[0][0] + p.br[0][1]) / 2) * p.L).toFixed(2) : null } : null]; }));
      // no built pier meets a drawn ribbon beneath it (lower by CLEAR or more)
      let meets = 0;
      for (const pr of streets.piers) for (const p of streets.net.pieces.values()) { if (p.id === pr.seg || p.w <= 0) continue; const j = projectOn(p.pts, p.cum, pr.x, pr.z); if (j.d < p.w / 2 + 0.9 && !streets.net.inTunnel(p, j.t) && streets.net.height(p.id, j.t) <= TOP - 5.5) meets++; }
      return { piers: streets.piers.length, piersNear: streets.piers.filter((p) => p.near).length, leftOut: streets.leftOut.length, leftOutNear: streets.leftOut.filter((p) => p.near).length, under: [...new Set(streets.leftOut.map((p) => p.under))].sort((a, b) => a - b), meets, connectors: streets.connectorSpread(), heights };
    },
    crossings() { return streets.crossings(); },
    trees() { return def.trees.map((t, i) => ({ kind: t.kind, ...G(t.x, t.z), frame: TREES[i].at })); },
    /** a stand-in body moved along the lane path end to end: its least clearance to any collider but the gate */
    laneWalk() { set.rebuild(); return laneTest(def.staffPath!, F, set, (c) => c === gate); },
    lanePoint(s: number) { const p = pathAt(def.staffPath!, s); const [x, z] = L(p.at[0], p.at[1]); return { ...G(x, z), frame: p.at, length: pathLength(def.staffPath!) }; },
    doors() { return venue.doors.map((d) => ({ id: d.id, open: +d.open.toFixed(2), locked: d.collider.on, ...G(...L(d.centre[0], d.centre[1])) })); },
    /** turn your avatar's caster's castShadow off (or back on) for the next renders, to measure its own share */
    avatarCaster(on: boolean) { const lod1 = person?.group.getObjectByName('lod1') as THREE.Mesh | undefined; if (lod1) lod1.castShadow = on; return !!lod1; },
    overheadState() { return { target: G(overhead.target.x, overhead.target.z), yaw: overhead.yaw, pitch: overhead.pitch, dist: overhead.dist }; },
    /** S3b: the overhead camera over a frame point at a distance (the guests' pool match screenshot) */
    overheadAt(u: number, v: number, dist: number) { const [x, z] = L(u, v); overhead.target.set(x, 0.5, z); overhead.dist = dist; overhead.clamp(); return hooks.overheadState(); },
    startAt() { return { door: G(...L(DOOR_START[0], DOOR_START[1])) }; },
    guestVisit: (s = 0) => life.visits.report(frozen ? s : 0),
    /** (2026-12-16) the greeting and the party guest (engine/onfoot-social.ts); frozen, their clocks run `s` first. The
     *  talking groups' centres and the party guest's place are in game coordinates, as go() takes them */
    social: (s = 0) => { const r = life.socialReport(frozen ? s : 0); return { ...r, circles: r.circles.map((c) => ({ ...c, ...G(c.x, c.z) })), partyAt: r.partyAt ? { ...r.partyAt, ...G(r.partyAt.x, r.partyAt.z) } : null }; },
    frozen() { return frozen; },
    /** S1's walk test on the real grid: from just inside the front door, every slot's stand point has a reachable
     *  free cell within `within` metres, H is reached, and no reachable cell lies in the lane or the flap; then again
     *  with the lane and the flap put back in the region, so that only the colliders close them */
    walkTest(within = 0.6) {
      const lanes = venue.region.cut, inLane = (x: number, z: number) => lanes.some((r) => pointInRing(x, z, r));
      const bfs = (g: WalkGrid) => {
        const [sx, sz] = L(DOOR_START[0], DOOR_START[1]), st = g.nearestFree(sx, sz, 2); if (!st) return null;
        const seen = new Uint8Array(g.nx * g.nz), todo = [g.idx(st[0], st[1])]; seen[todo[0]] = 1;
        while (todo.length) {
          const k = todo.pop()!, i = k % g.nx, j = (k / g.nx) | 0;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= g.nx || jj >= g.nz) continue;
            const q2 = jj * g.nx + ii; if (seen[q2] || !g.free[q2]) continue;
            if (di && dj && (!g.free[j * g.nx + ii] || !g.free[jj * g.nx + i])) continue;
            seen[q2] = 1; todo.push(q2);
          }
        }
        return seen;
      };
      const nearestReached = (g: WalkGrid, seen: Uint8Array, x: number, z: number) => {
        let best = Infinity; const R = Math.ceil(1.5 / 0.5), ci = g.ix(x), cj = g.iz(z);
        for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= g.nx || j >= g.nz || !seen[j * g.nx + i]) continue; best = Math.min(best, Math.hypot(g.cx(i) - x, g.cz(j) - z)); }
        return best;
      };
      const seen = bfs(grid)!;
      const worst: { id: string; d: number }[] = [];
      for (const sl of venue.slots) { const d = nearestReached(grid, seen, sl.sx, sl.sz); worst.push({ id: sl.id, d: +d.toFixed(3) }); }
      const [hx, hz] = L(HANDOFF[0], HANDOFF[1]), dH = nearestReached(grid, seen, hx, hz);
      let laneCells = 0, reached = 0; for (let k = 0; k < seen.length; k++) if (seen[k]) { reached++; if (inLane(grid.cx(k % grid.nx), grid.cz((k / grid.nx) | 0))) laneCells++; }
      // the lane and the flap back in the region: only the colliders (the counter, the back bar, the gate) close them
      const g2 = new WalkGrid(grid.x0, grid.z0, grid.x0 + grid.nx * 0.5, grid.z0 + grid.nz * 0.5);
      for (const r of rings) g2.fillPoly(g2.region, r);
      g2.computeFree(set);
      const seen2 = bfs(g2)!; let lane2 = 0; for (let k = 0; k < seen2.length; k++) if (seen2[k] && inLane(g2.cx(k % g2.nx), g2.cz((k / g2.nx) | 0))) lane2++;
      const bad = worst.filter((w) => w.d > within);
      return { slots: worst.length, within, worst: worst.sort((a, b) => b.d - a.d).slice(0, 5), bad, handoff: +dH.toFixed(3), reached, laneCells, laneCellsWithLaneInRegion: lane2, offset: { x0: grid.x0 + F.origin[0], z0: grid.z0 + F.origin[1] } };
    },
    /** walk through a door on the stick (Lot 57's step, unrendered), running the camera and the visibility rule after
     *  every step as the frame does: where the camera was (inside the door's line or out) and the state, step by step,
     *  and what vis() lists just before and just after the crossing */
    cross(door: DoorId, v: 'first' | 'third' = 'first') {
      const d = venue.doors.find((x) => x.id === door)!;
      setView(v); hooks.setClock('Sat', 12);
      // start 1.2 m inside the door, facing out along its outward normal
      const out: P2 = door === 'back' ? [0, 1] : [0, -1];
      const a = L(d.centre[0] - out[0] * 1.2, d.centre[1] - out[1] * 1.2); player.place(a[0], a[1]);
      const [ox, oz] = F.dirToLocal(out[0], out[1]); player.yaw = Math.atan2(ox, oz); player.heading = player.yaw; player.pitch = -0.05;
      const side = () => { const [u, vv] = F.toFrame(camera.position.x, camera.position.z); return def.indoor(u, vv) && camera.position.y < 3.6 ? 'in' : 'out'; };
      const stepsOut: { side: string; state: string }[] = [];
      let before: ReturnType<typeof visReport> | null = null, after: ReturnType<typeof visReport> | null = null, prev = '';
      for (let i = 0; i < 400; i++) {
        updateDoors(STEP); simStep({ x: 0, y: 0.75, run: false });
        const hide = placeCamera(STEP); updateAvatar(STEP, hide);
        vis.update(camera, view, quality, nearPoint());
        const sd = side(); stepsOut.push({ side: sd, state: vis.state });
        if (prev === 'in' && sd === 'out') after = visReport();
        if (sd === 'in') before = visReport();
        prev = sd;
        const [u, vv] = F.toFrame(player.x, player.z); if ((u - d.centre[0]) * out[0] + (vv - d.centre[1]) * out[1] > 2.5) break;
      }
      const flips = stepsOut.map((s2, i) => (i && s2.state !== stepsOut[i - 1].state ? i : -1)).filter((i) => i >= 0);
      const crossings = stepsOut.map((s2, i) => (i && s2.side !== stepsOut[i - 1].side ? i : -1)).filter((i) => i >= 0);
      return { steps: stepsOut.length, flips, crossings, mismatched: stepsOut.filter((s2) => (s2.side === 'in') !== (s2.state === 'inside')).length, before, after, end: hooks.pos() };
    },
    /** diagnostics: switch GTAO's pass off or on, and list the casters whose bounding sphere reaches over a point */
    /** diagnostics: GTAO on or off, shadow casting off by mesh name, meshes hidden by name, and what lies under a
     *  screen point (x, y in 0..1 from the top left): every mesh the ray meets, nearest first */
    debug(o: { gtao?: boolean; gtaoSet?: { ao?: Record<string, number>; pd?: Record<string, number>; blend?: number }; castOff?: string; hide?: string; pick?: [number, number] } = {}) {
      if (gtao && o.gtao !== undefined) gtao.enabled = o.gtao;
      // (S4's fifth pass) GTAO's settings tried on the live pass, for tuning its grain; the next mode switch rebuilds it
      if (gtao && o.gtaoSet) { if (o.gtaoSet.ao) gtao.updateGtaoMaterial(o.gtaoSet.ao); if (o.gtaoSet.pd) gtao.updatePdMaterial(o.gtaoSet.pd); if (o.gtaoSet.blend !== undefined) gtao.blendIntensity = o.gtaoSet.blend; }
      const off: string[] = [], hidden: string[] = [];
      if (o.castOff) scene.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m.castShadow && new RegExp(o.castOff!).test(m.name)) { m.castShadow = false; off.push(m.name); } });
      if (o.hide) scene.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m.visible && new RegExp(o.hide!).test(m.name)) { m.visible = false; hidden.push(m.name); } });
      let hits: unknown[] | null = null;
      if (o.pick) {
        camera.updateMatrixWorld();
        const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(o.pick[0] * 2 - 1, 1 - o.pick[1] * 2), camera);
        const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        hits = rc.intersectObjects(scene.children, true).slice(0, 8).map((h) => {
          const m = h.object as THREE.Mesh, mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
          let shown = true; for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!p.visible) shown = false;
          const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
          const s = g.boundingSphere!.clone().applyMatrix4(m.matrixWorld);
          const col = (g.attributes.color && h.face) ? [g.attributes.color.getX(h.face.a), g.attributes.color.getY(h.face.a), g.attributes.color.getZ(h.face.a)].map((v) => +v.toFixed(3)) : null;
          return { name: m.name, d: +h.distance.toFixed(3), y: +h.point.y.toFixed(3), shown, inFrustum: !m.frustumCulled || fr.intersectsSphere(s), normalY: h.face ? +h.face.normal.y.toFixed(2) : null, side: mat.side, offset: mat.polygonOffset ? [mat.polygonOffsetFactor, mat.polygonOffsetUnits] : null, color: col, matColor: mat.color ? '#' + mat.color.getHexString() : null, drawCount: g.drawRange.count };
        });
      }
      return { gtao: gtao ? gtao.enabled : null, off, hidden, hits, cam: { x: +camera.position.x.toFixed(2), y: +camera.position.y.toFixed(2), z: +camera.position.z.toFixed(2), aspect: +camera.aspect.toFixed(3) } };
    },
    /** your car as it is built now (tests/door-card.mjs: its door card's materials, and what a rebuild lets go) */
    yourCarGroup() { return mine.group; },
    /** your car's whole body as built (every mesh, whatever the camera sees): triangles and meshes */
    yourCarTris() { let tris = 0, calls = 0; mine.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; calls++; }); return { tris: Math.round(tris), calls, car: carId, quality: PRESET[quality].people }; },
    /** O3: the people builder's costs and build times on this machine: a person built at LOD 2, LOD 1 and LOD 0 at
     *  each quality (one synchronous call each, timed), and stats() at each level; disposed afterwards */
    peopleCosts(which: string = 'npc') {
      const out: Record<string, unknown>[] = [];
      for (const quality2 of ['phone', 'high'] as const) {
        const opts = which === 'driver' ? { ...personOpts } : seededGuest(4242, 'bar');
        const t0 = performance.now(); const p = buildPerson({ ...opts, quality: quality2, lod: 2 as const }); const t2 = performance.now() - t0;
        const s2 = p.stats();
        let t = performance.now(); p.setLod(1); const t1 = performance.now() - t; const s1 = p.stats();
        t = performance.now(); p.setLod(0); const t0b = performance.now() - t; const s0 = p.stats();
        out.push({ who: which, quality: quality2, lod2: { ms: Math.round(t2), tris: s2.tris, calls: s2.calls }, lod1: { ms: Math.round(t1), tris: s1.tris, calls: s1.calls }, lod0: { ms: Math.round(t0b), tris: s0.tris, calls: s0.calls } });
        p.dispose();
      }
      return out;
    },
    /** the parked cars as data: the count, and by kind the instances and their colours (sorted) */
    parkedList() {
      const kinds: Record<string, { n: number; colours: string[] }> = {};
      const placements: string[] = [], matrix = new THREE.Matrix4();
      for (const m of parked.group.children) {
        const im = m as THREE.InstancedMesh; if (!im.isInstancedMesh || !im.name.endsWith('-paint')) continue;
        const k = im.name.split('-')[1]; kinds[k] ??= { n: 0, colours: [] };
        const c = new THREE.Color();
        for (let i = 0; i < im.count; i++) {
          kinds[k].n++; im.getMatrixAt(i, matrix);
          if (im.instanceColor) { im.getColorAt(i, c); kinds[k].colours.push(c.getHexString()); }
          placements.push([k, c.getHexString(), ...matrix.elements].join(','));
        }
      }
      for (const k of Object.values(kinds)) k.colours.sort();
      return { count: parked.count, quality: parked.quality, kinds, placements: placements.sort() };
    },
    buildAll() { if (wantsLod0(quality)) buildLod0(); return life.crowd.buildAll(); },
    /** a change of graphics as the pause sheet makes it: the switch sheet painted first, the switch behind it; resolves
     *  when it's done, with the sheet's text */
    switchSheet(qq: Quality) { if (qq === 'ultra' && !ultraUnlocked) throw new Error('ultra is locked'); const shown: string[] = []; const o = barHud.busy.bind(barHud); barHud.busy = (t: string | null) => { if (t) shown.push(t); o(t); }; switchQuality(qq); return new Promise((res) => { const w = () => { if (!preparingUltra) { barHud.busy = o; res({ quality, sheet: shown }); } else requestAnimationFrame(w); }; w(); }); },
  };
  Object.assign(hooks, life.hooks());
  Object.defineProperty(hooks, 'frames', { get: () => frames });
  window.__onfoot = hooks as unknown as Record<string, unknown>;

  // in the game: what dispose releases (embed.ts)
  building.length = 0;
  const em = embed;
  if (em) em.cleanup = () => {
    warmup?.finish();
    removeEventListener('resize', onResize);
    releaseVisit();
    if (s4Release === releaseVisit) s4Release = () => {};
    // The driving renderer is returning now. Free the offscreen targets
    // explicitly, even if the browser delays dropping the old canvas.
    if (composer) releaseVenueComposer(composer, gtao, bloom, barLook.grade);
    env.parkSky();
    em.release(renderer, scene, [visitors, person, parked, life.crowd], [hud, barHud, bin]);
  };
  { const t = document.querySelector('#place b'); if (t) t.textContent = BAR_NAME.toUpperCase(); }
  // a lost WebGL context (iOS drops it in the background): the venue's own canvas, in the game too (the venue draws on
  // its own renderer and canvas, not the game's, so the game's onContextRestored never fires for it). On the restore,
  // what was only ever drawn on the GPU is drawn again: the sky's PMREM environment, HD and Ultra's reflection cube and
  // the shadow maps (three re-creates programs, buffers and canvas textures itself)
  const onLost = (e: Event) => { e.preventDefault(); ctxLost++; };
  const onRestored = () => {
    ctxRestored++;
    try {
      env.restore();
      env.restoreShadows();
      barLook.bake(cubeAt, night, true);
      renderer.shadowMap.needsUpdate = true;
      for (const l of poolSpots) if (l) l.shadow.needsUpdate = true;
    } catch (err) { console.warn('context restore', err); }
    // (2026-12-09) a context lost at HD or Ultra (on a phone, usually memory): one preset down, with a toast
    if (quality !== 'low') guard.flag('context');
  };
  let ctxLost = 0, ctxRestored = 0;
  if (embed) { embed.listen(canvas, 'webglcontextlost', onLost); embed.listen(canvas, 'webglcontextrestored', onRestored); }
  else { canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onRestored); }
  ctxInfo = () => ({ lost: ctxLost, restored: ctxRestored, isLost: renderer.getContext().isContextLost() });
  // you have parked (Embed.place): your car, its door and you at the place you stopped at, the people who are in the lot now
  const placeCar = () => {
    const now = embed?.lotArrival; if (!now || embed.crossing?.presented) return;
    const p = driverDoor(now, F.origin), stall = Object.assign(site.yourStall, p.stall);
    Object.assign(lot.door, p.door); Object.assign(lot.spawn, p.spawn);
    for (const o of [mine.group, standin]) { o.position.set(stall.x, 0, stall.z - 0.15); o.rotation.y = stall.face; o.updateMatrixWorld(true); }
    moveTo(ownCollider, box(stall.x, stall.z - 0.15, 2.05, 4.7, stall.face, 'car', false, false));
    sightStalls = markSightStalls(def.parking.stalls, [lot.spawn.x, lot.spawn.z], L(LOT_SIGN.u0, LOT_SIGN.v), L(LOT_SIGN.u1, LOT_SIGN.v));
    const kerb = curbRing(now); if (kerb) { rings.push(kerb); grid.fillPoly(grid.region, kerb); }
    lotFolk.keepClear(lot.spawn);
    set.rebuild(); grid.computeFree(set); refreshDynamic();
    // (set() goes to the running clock: the drive's own time of day back after it. The clock has run on while you drove in)
    if (live) clock = C.liveClock();
    if (embed.weather) { env.set('live', embed.weather, true); env.setVenueTime(simDate, driveSky); }
    if (live) { followClock(); placeLine(); }
    visitors?.at(now);
    carDoor.prime(true);
    player.place(lot.spawn.x, lot.spawn.z); aimStart();
    parked.update(player.x, player.z, true);
  };
  if (embed) { embed.onPlace = placeCar; if (ahead && !embed.ahead) placeCar(); }
  hud.show();
  loadStep(0.98, 'Drawing the lot…');
  hooks.buildMs = Math.round(performance.now() - t0);
  canvas.focus();
  requestAnimationFrame((t) => { lastT = t; frame(t); });
  const waitReady = () => { if (frames >= 2) hooks.ready = true; else if (!embed?.dead) requestAnimationFrame(waitReady); };
  waitReady();
}

/** our street trees, instanced (the game's own palms and shade trees): palm trunks, palm crowns, tree trunks and
 *  canopies, each bounding sphere computed once after placing (as Lot 57's plantTrees does, L11) */
function plantTrees(trees: { x: number; z: number; y: number; s: number; kind: string }[], quality: Quality) {
  const g = new THREE.Group(); g.name = 'trees'; g.userData.group = 'trees';
  const r = rand(77);
  const palmT: THREE.Matrix4[] = [], palmC: THREE.Matrix4[] = [], shadeT: THREE.Matrix4[] = [], shadeC: THREE.Matrix4[] = [];
  for (const t of trees) {
    const base = new THREE.Matrix4().makeTranslation(t.x, t.y, t.z).multiply(new THREE.Matrix4().makeRotationY(r() * 6.28));
    if (t.kind === 'palm') {
      const h = 9 + r() * 4;
      palmT.push(base.clone().multiply(new THREE.Matrix4().makeScale(1, h, 1)));
      palmC.push(base.clone().multiply(new THREE.Matrix4().makeTranslation(0, h, 0)).multiply(new THREE.Matrix4().makeScale(1.05, 1.05, 1.05)));
    } else {
      const s = 0.9 + r() * 0.2;
      shadeT.push(base.clone().multiply(new THREE.Matrix4().makeScale(s, s, s)));
      shadeC.push(base.clone().multiply(new THREE.Matrix4().makeScale(s, s, s)));
    }
  }
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, ms: THREE.Matrix4[], name: string) => {
    if (!ms.length) return;
    const im = new THREE.InstancedMesh(geo, mat, ms.length); im.name = name;
    ms.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true; im.receiveShadow = true; im.userData.cast = true; im.computeBoundingSphere(); g.add(im);
  };
  const low = quality === 'low';
  inst(Props.palmTrunk(), Props.mats.bark(), palmT, 'palm-trunks');
  inst(Props.palmCrown(low ? 0 : 1), Props.mats.frond(), palmC, 'palm-crowns');
  inst(Props.treeTrunk(), Props.mats.trunk(), shadeT, 'tree-trunks');
  inst(Props.treeCanopy(low ? 1 : 3), Props.mats.foliage(), shadeC, 'tree-canopies');
  return g;
}

/**
 * Mount Vega & Vinnie’s in host (J1): the game passes the page's markup (html), your car and paint, the quality, the
 * clock and onDrive; the page's own boot below passes nothing (the markup is there, the options are the address).
 */
export function mount(host: HTMLElement, o: MountOptions = {}) {
  setLoadBase(o.loadFrom ?? 0);
  return mountPage(host, o, (page) => main(page, o));
}

if (!(globalThis as { __onfootEmbed?: boolean }).__onfootEmbed) mount(document.body).ready.catch((e) => { window.__onfootError = String((e as Error)?.stack ?? e); const st = document.getElementById('status'); if (st) st.textContent = 'Something went wrong building the page: ' + String((e as Error)?.message ?? e); });

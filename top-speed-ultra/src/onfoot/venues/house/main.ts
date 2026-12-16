// The Orangewood Studio on foot, level 1 (PROJECT_OC_HOUSE.md §16.2, slice 2): you get out in Mara's forecourt, the
// shop is open by day (Mara at the counter, an idle and two lines) and shuttered at night with its side door lit, and
// after your first 5 active miles Mara has the key: a short scene, once, then the stair to your room on the roof.
// Drive takes you back to your car (the game's CabinStep), and you go on along Dupont.
//
// Built on the walking engine as Lot 57's page is (src/onfoot/main.ts): its street world, materials, player, input,
// HUD and frame (lot57/*), its block with Diamond Boulevard across Dupont (the same yard and lot you drive past), and
// the house from def.ts (./build.ts). No crowd here: a home is quiet. Nothing in it is sold; nothing is live.
import * as THREE from 'three';
import { Environment } from '../../../game/env/Environment';
import { configureTextures } from '../../../game/textures';
import * as Props from '../../../game/road/props';
import { buildPerson, Person } from '../../people';
import type { PersonOptions } from '../../people/params';
import { makeMats, setNight, setUltraMaps } from '../../lot57/mats';
import { packVenueBatch } from '../../engine/venue-batches';
import { Kit, P2, rand } from '../../lot57/geom';
import { buildStreets, DATA_ATTRIBUTION } from '../../lot57/data';
import { buildVenue, Tree } from '../../lot57/venue';
import { buildLot, ParkedCars, yourCar, yourCarId, Stall } from '../../lot57/lot';
import { buildTrees } from '../../lot57/trees';
import { truckWheel } from '../../lot57/wheels';
import { ColliderSet, Collider, exportColliders, rayHit } from '../../lot57/collide';
import { RADIUS } from '../../lot57/walkgrid';
import { Player, STEP, View } from '../../lot57/player';
import { Input, Action } from '../../lot57/input';
import { Hud, loading, doneLoading } from '../../lot57/hud';
import { readDriver, driverPerson, eyeHeight } from '../../lot57/driver';
import { castPerson, CastId } from '../../cast';
import * as C from '../../lot57/clock';
import { ORIGIN, toLocal, toGame } from '../../lot57/coords';
import { Embed, MountOptions, mountPage, optionsToParams } from '../../embed';
import { Look } from '../../lot57/look';
import { driverDoor } from '../../engine/lot-arrival';
import { lotVisitors } from '../../engine/lot-visitors';
import type { LotArrival } from '../../../game/anaheim/VenueLots';
import { buildHouse, HouseGrid, HouseMats, whereIs, loc, frame } from './build';
import { HOUSE_NAME, SHOP_NAME, L, V, HALF_W, DEPTH, MARA, HINTS, KEY_MILES, FACE_SHOP, SHOP_HOURS, carStall, shopOpen, toGame as frameToGame } from './def';

type Quality = 'low' | 'hd' | 'ultra';
const PRESET: Record<Quality, { shadows: number; maxPR: number; scale: number; lights: number; people: 'phone' | 'high'; tex: number }> = {
  low: { shadows: 1024, maxPR: 2, scale: 1, lights: 0, people: 'phone', tex: 512 },
  hd: { shadows: 2048, maxPR: 2, scale: 1, lights: 4, people: 'high', tex: 1024 },
  ultra: { shadows: 4096, maxPR: 2, scale: 1, lights: 6, people: 'high', tex: 1024 },
};
let q = new URLSearchParams(location.search);
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const sysReduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const asQuality = (v: string | null) => (v === 'high' ? 'hd' : v) as Quality | null;
const readQuality = () => (['low', 'hd', 'ultra'].includes(asQuality(q.get('quality')) ?? '') ? asQuality(q.get('quality')) : coarse ? 'low' : 'hd') as Quality;
let quality: Quality = readQuality();
let reduced = q.get('motion') === 'reduced' || sysReduced;
let embed: Embed | null = null;
const track = <T>(f: () => T): T => (embed ? embed.track(f) : f());

declare global { interface Window { __onfoot?: Record<string, unknown>; __onfootError?: string } }

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** what held a tap-to-go walk, in words */
const THING: Record<string, string> = {
  car: 'A parked car', gate: 'The stair gate', door: 'The door', counter: 'The counter', wall: 'A wall', pole: 'A pole', post: 'A post',
  bollard: 'A bollard', tyres: 'A stack of tyres', glass: 'The window', rail: 'The rail', shelf: 'A rack', tank: 'The compressor',
  bed: 'The bed', bench: 'The couch', table: 'A table', chair: 'A chair', plant: 'A plant', building: 'A building', edge: 'The edge of the forecourt',
};

// ------------------------------------------------------------------------------------------------ saved on this device
/** the first-visit hints, each once (§16.2): which have been shown */
const SEEN = 'house.seen', KEY_SCENE = 'house.key';
type Seen = { drive?: number; stairs?: number };
const readSeen = (): Seen => { try { return JSON.parse(localStorage.getItem(SEEN) ?? '{}') ?? {}; } catch { return {}; } };
const markSeen = (k: keyof Seen) => { try { const s = readSeen(); s[k] = Date.now(); localStorage.setItem(SEEN, JSON.stringify(s)); } catch { /* a convenience */ } };
const sceneSeen = () => { try { return !!localStorage.getItem(KEY_SCENE); } catch { return false; } };
const markScene = () => { try { localStorage.setItem(KEY_SCENE, String(Date.now())); } catch { /* a convenience */ } };

/** the house's own three materials (build.ts HouseMats) */
function houseMats(): HouseMats & { shopU: { value: number }; setNight(k: number, open: boolean): void } {
  const shopU = { value: 0 };
  const shop = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  shop.onBeforeCompile = (sh) => {
    sh.uniforms.uShop = shopU;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uShop;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uShop * vec3(1.0, 0.97, 0.9);');
  };
  shop.customProgramCacheKey = () => 'house-shop';
  const lit = new THREE.MeshStandardMaterial({ color: 0x2c3a44, roughness: 0.12, metalness: 0.55, emissive: 0xffc27a, emissiveIntensity: 0 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xa9bcc4, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
  return {
    shop, lit, glass, shopU,
    setNight(k: number, open: boolean) { shopU.value = open ? 0.34 + 0.2 * k : 0; lit.emissiveIntensity = 0.05 + 1.25 * k; },
  };
}

async function main(registerRestore?: MountOptions['onContextRestored']) {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  configureTextures(PRESET[quality].tex, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 2600);
  const env = new Environment(scene, renderer);
  const indoorAt = (x: number, z: number) => { const w = whereIs(x, z); return w === 'studio' || w === 'shop'; };
  env.rainShelter = (x, z) => indoorAt(x, z);
  env.set('live', embed?.weather ?? 'clear', true);
  // (as Lot 57's page: the sky's ground disc dimmed with the daylight, so nothing keeps a daylight bounce at night)
  const envInternals = env as unknown as { envScene?: THREE.Scene; envDirty?: boolean; envT?: number };
  const envGround = envInternals.envScene?.children.find((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry?.type === 'CircleGeometry') as THREE.Mesh | undefined;
  const envGroundHex = envGround ? (envGround.material as THREE.MeshBasicMaterial).color.getHex() : 0;
  const dimEnvGround = () => {
    if (!envGround) return;
    (envGround.material as THREE.MeshBasicMaterial).color.setHex(envGroundHex).multiplyScalar(0.03 + 0.97 * env.daylight ** 1.5);
    envInternals.envDirty = true; envInternals.envT = 0;
  };
  env.sun.shadow.camera.layers.enable(1);

  // ------------------------------------------------------------------------------------------ build the world
  const steps: [string, number][] = [['Painting the textures', 0.08], ['Laying out Orangewood and Dupont', 0.24], ['Diamond Boulevard across the street', 0.42], ["Mara's shop and your stair", 0.56], ['Baking the night lights', 0.7], ['Mapping where you can walk', 0.8], ['Your driver', 0.88], ['Mara', 0.95]];
  let si = 0; const stage = async () => { loading(steps[si][1], steps[si][0] + '…'); si++; await nextFrame(); await nextFrame(); };
  const t0 = performance.now();
  await stage();
  const mats = makeMats({ title: 'Pursuit · best runs', rows: [], empty: 'No runs on this device yet. Go drive.' });
  mats.ground.map!.repeat.set(400, 400); mats.ground.normalMap!.repeat.set(400, 400);
  const hm = houseMats();
  await stage();
  const kit = new Kit();
  // the real footprint at the spot and the parking areas in the forecourt are left out: the house draws its own
  const dropHouse = (x: number, z: number) => { const [a, b] = frame(x, z); return a > -HALF_W - 1 && a < HALF_W + 1 && b > -42 && b < DEPTH + 1; };
  const streets = buildStreets(kit, mats, dropHouse);
  await stage();
  const venue = buildVenue(kit, mats);
  const lot = buildLot(kit, mats);
  await stage();
  const house = buildHouse(kit, mats, hm);
  const treeTris = buildTrees(kit, mats, [...venue.trees, ...lot.trees]);
  await stage();
  const world = new THREE.Group(); world.name = 'world'; scene.add(world);
  const worldMeshes = kit.finish(world, kit.emitters, true);
  for (const m of worldMeshes) packVenueBatch(m.geometry, true);
  world.add(house.sign);
  if (house.key) world.add(house.key);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), mats.ground);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; ground.name = 'ground'; world.add(ground);
  // Diamond Boulevard's string lights and trucks across Dupont (as on its own page), the lamp glows and pools
  const bulbGeoLow = new THREE.OctahedronGeometry(0.06, 0), bulbGeoHigh = new THREE.SphereGeometry(0.05, 6, 4);
  const bulbs = new THREE.InstancedMesh(quality === 'low' ? bulbGeoLow : bulbGeoHigh, mats.bulb, venue.bulbs.length);
  venue.bulbs.forEach((p, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  bulbs.name = 'bulbs'; bulbs.computeBoundingSphere(); world.add(bulbs);
  const glowGeo = new THREE.BufferGeometry(); glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(venue.bulbs.flatMap((p) => [p.x, p.y, p.z]), 3));
  const glow = new THREE.Points(glowGeo, mats.glow); glow.name = 'bulb-glow'; glow.renderOrder = 5; world.add(glow);
  const wheel = truckWheel(0);
  const tyres = new THREE.InstancedMesh(wheel.tyre, mats.tyre, venue.wheels.length), rims = new THREE.InstancedMesh(wheel.rim, mats.rim, venue.wheels.length);
  venue.wheels.forEach((w, i) => { const m4 = new THREE.Matrix4().makeRotationY(w.side > 0 ? 0 : Math.PI).setPosition(w.x, w.y, w.z); tyres.setMatrixAt(i, m4); rims.setMatrixAt(i, m4); });
  for (const [im, n] of [[tyres, 'truck-tyres'], [rims, 'truck-rims']] as [THREE.InstancedMesh, string][]) { im.name = n; im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); world.add(im); }
  const wireGeo = new THREE.BufferGeometry(); wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(venue.wires, 3));
  const wires = new THREE.LineSegments(wireGeo, mats.wire); wires.name = 'wires'; world.add(wires);
  const lampPts = kit.emitters.filter((e) => e.ch === 1 && (e.down ?? 0) > 1.5).map((e) => [e.x, e.y + 0.05, e.z]);
  const lampGeo = new THREE.BufferGeometry(); lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPts.flat(), 3));
  const lampGlow = new THREE.Points(lampGeo, mats.lampGlow); lampGlow.name = 'lamp-glow'; lampGlow.renderOrder = 5; world.add(lampGlow);
  {
    const P: number[] = [], UV: number[] = [];
    for (const [x, y, z] of lampPts) {
      const r = 0.95 * y, h = (indoorAt(x, z) || y > L.floorY + 1) ? 0.02 + (y > L.floorY + 1 ? L.floorY : 0) : 0.17;
      P.push(x - r, h, z - r, x - r, h, z + r, x + r, h, z + r, x - r, h, z - r, x + r, h, z + r, x + r, h, z - r);
      UV.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    pg.computeBoundingSphere();
    const pools = new THREE.Mesh(pg, mats.pool); pools.name = 'lamp-pools'; pools.renderOrder = 4; world.add(pools);
  }
  const trees: Tree[] = [...venue.trees, ...lot.trees, ...streets.palms.map((p) => ({ x: p.x, z: p.z, y: 0.15, s: p.h, kind: 'palm' as const }))];
  plantTrees(world, trees, quality);

  // your car in the forecourt (the game's pose; on the page's own, the stall), the cars in Diamond Boulevard's lot
  const st = carStall();
  const arrival: LotArrival = embed?.lotArrival ?? { site: 'lot57', x: st.x, z: st.z, face: st.psi + Math.PI, time: 12 * 3600, count: 0, elapsed: 0 };
  const pose = driverDoor(arrival, [ORIGIN.x, ORIGIN.z]);
  const myStall: Stall = { ...lot.mine, ...pose.stall, mine: true };
  const door = pose.door;
  const carQuality = (qq: Quality) => (qq === 'ultra' ? 'high' : 'phone') as 'phone' | 'high';
  const nearCars = (qq: Quality) => (qq === 'low' ? 8 : qq === 'hd' ? 16 : 30);
  let parked = new ParkedCars(lot.stalls, carQuality(quality), nearCars(quality), quality === 'ultra', arrival);
  world.add(parked.group);
  const choice = readDriver(q);
  const mine = yourCar(myStall, yourCarId(choice.car), embed?.paint, PRESET[quality].people);
  world.add(mine.group);
  const visitors = embed?.lotArrival ? lotVisitors(arrival, [ORIGIN.x, ORIGIN.z], scene) : null;
  await stage();

  // ------------------------------------------------------------------------------------------ colliders, walk grid
  const set = new ColliderSet();
  set.add(...house.colliders, ...house.shut, mine.collider);
  // the grid round the house and its forecourt (the stair and the studio's floors come from HouseGrid.height)
  let gx0 = Infinity, gz0 = Infinity, gx1 = -Infinity, gz1 = -Infinity;
  for (const [a, b] of [[-HALF_W - 4, -46], [HALF_W + 4, -46], [HALF_W + 4, DEPTH + 4], [-HALF_W - 4, DEPTH + 4]]) { const [x, z] = loc(a, b); gx0 = Math.min(gx0, x); gz0 = Math.min(gz0, z); gx1 = Math.max(gx1, x); gz1 = Math.max(gz1, z); }
  const grid = new HouseGrid(Math.floor(gx0), Math.floor(gz0), Math.ceil(gx1), Math.ceil(gz1));
  for (const r of house.region) grid.fillPoly(grid.region, r);
  const refreshDynamic = () => { set.all = set.all.filter((o) => !o.dyn || house.shut.includes(o) || o === house.gate); for (const c of parked.colliders) set.all.push(c); set.rebuild(); grid.computeFree(set, true, []); };
  set.rebuild(); grid.computeFree(set);
  await stage();

  // ------------------------------------------------------------------------------------------ you
  const personOpts = driverPerson(choice);
  let person: Person | null = null, avatarKey = -1;
  const buildAvatar = (qq: Quality) => {
    if (person) { scene.remove(person.group); person.dispose(); }
    person = buildPerson({ ...personOpts, quality: PRESET[qq].people, lod: 1 });
    scene.add(person.group); avatarKey = -1;
    return person;
  };
  buildAvatar(quality);
  const player = new Player(set, grid, () => false);
  player.eye = eyeHeight(personOpts);
  player.reducedMotion = reduced;
  player.person = person;
  const startAt = q.get('at')?.split(',').map(Number);
  if (startAt && startAt.length >= 2) { const [lx, lz] = toLocal(startAt[0], startAt[1]); player.place(lx, lz); }
  else player.place(pose.spawn.x, pose.spawn.z);
  player.yaw = q.has('yaw') ? (Number(q.get('yaw')) * Math.PI) / 180 : FACE_SHOP;
  player.heading = player.yaw;
  player.pitch = q.has('pitch') ? (Number(q.get('pitch')) * Math.PI) / 180 : 0.02;
  player.view = q.get('view') === 'third' ? 'third' : 'first';
  await stage();

  // ------------------------------------------------------------------------------------------ Mara
  // (one of the six existing characters in Mara's colours: friends are the existing cast only, §18; not you)
  const maraId: CastId = choice.character === 'kate-morgan' ? 'leila-farahani' : 'kate-morgan';
  const maraOpts: PersonOptions = castPerson(maraId, 7357);
  maraOpts.name = 'mara';
  maraOpts.outfit = maraOpts.outfit.map((g, i) => (i === 0 ? { ...g, color: 0xe8701a } : g));
  const mara = buildPerson({ ...maraOpts, quality: 'phone', lod: 1 });
  mara.group.name = 'mara';
  scene.add(mara.group);
  const maraAt = { x: 0, z: 0, face: 0, shown: false, where: 'counter' as 'counter' | 'door' | 'away' };
  const placeMara = (where: 'counter' | 'door' | 'away') => {
    maraAt.where = where; maraAt.shown = where !== 'away'; mara.group.visible = maraAt.shown;
    const [a, b] = where === 'door' ? L.sideStep : L.mara;
    const [x, z] = loc(a, b); maraAt.x = x; maraAt.z = z;
    maraAt.face = Math.atan2(-V[0], -V[1]);
    mara.group.position.set(x, 0, z); mara.group.rotation.y = maraAt.face;
    mara.play('idle');
  };
  await stage();

  // ------------------------------------------------------------------------------------------ the key, the clock
  const keyParam = q.get('key'), milesParam = Number(q.get('miles') ?? NaN);
  const house_ = {
    key: embed?.house ? embed.house.key : keyParam === '1' || (Number.isFinite(milesParam) && milesParam >= KEY_MILES),
    miles: embed?.house?.miles ?? (Number.isFinite(milesParam) ? milesParam : 0),
    scene: sceneSeen(),
    scenePlayedNow: false,
  };
  const gateOpen = () => house_.key && house_.scene;
  house.gate.on = !gateOpen();
  if (house.key) house.key.visible = gateOpen();
  let live = !(q.has('day') || q.has('hour'));
  let clock: C.ClockState = live ? C.liveClock() : { day: C.parseDay(q.get('day') ?? 'Sat'), hour: clamp(Number(q.get('hour') ?? 12), 0, 23.99) };
  let simDate = C.anaheimDate(clock.day, clock.hour);
  let open = false, dbOpen = false, night = 0, liveT = 0;
  const look = new Look(renderer, scene, camera, env.sun, env.flare, [env.mountains, env.sky, env.clouds], env);
  look.spotSources = house.spots.filter((s) => s.when !== 'open').map(({ x, y, z }) => ({ x, y, z }));
  const hud = track(() => new Hud());
  const placeName = document.getElementById('placeName');
  const stateMeshes = (prefix: string) => world.children.filter((o) => o.name.startsWith(prefix));
  const nextChange = (day: number, hour: number) => {
    const [a, b] = SHOP_HOURS[((day % 7) + 7) % 7];
    const fmt = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;
    if (shopOpen(day, hour)) return `Shop open till ${fmt(b)}`;
    if (a !== b && hour < a) return `Shop shut · opens ${fmt(a)}`;
    for (let k = 1; k <= 7; k++) { const [a2, b2] = SHOP_HOURS[(day + k) % 7]; if (a2 !== b2) return `Shop shut · opens ${k === 1 ? 'tomorrow' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][(day + k) % 7]} ${fmt(a2)}`; }
    return 'Shop shut';
  };
  const applyClock = (firstTime = false) => {
    simDate = live ? new Date() : C.anaheimDate(clock.day, clock.hour);
    if (live) clock = C.liveClock();
    const wasOpen = open;
    open = shopOpen(clock.day, Math.floor(clock.hour)); dbOpen = C.isOpen(clock.day, clock.hour);
    env.update(1000, simDate); dimEnvGround(); env.update(1000, simDate);
    night = Math.pow(1 - env.daylight, 0.75);
    // (the shared glow channels follow Diamond Boulevard's hours across the street; the shop's light is its own)
    setNight(mats, night, dbOpen);
    hm.setNight(night, open);
    look.setNight(night, true);
    for (const o of stateMeshes('when-open')) o.visible = dbOpen;
    for (const o of stateMeshes('when-closed')) o.visible = !dbOpen;
    for (const o of stateMeshes('shop-open-')) o.visible = open;
    for (const o of stateMeshes('shop-shut-')) o.visible = !open;
    for (const c of house.shut) c.on = !open;
    for (const c of venue.closedOnly) c.on = !dbOpen;
    for (const c of venue.openOnly) c.on = dbOpen;
    placeMara(open ? 'counter' : house_.key && !house_.scene ? 'door' : 'away');
    parked.fill(dbOpen ? 0.5 : 0.08, clock.day * 100 + Math.floor(clock.hour));
    parked.update(player.x, player.z, true);
    refreshDynamic();
    hud.setPlace(C.fmtClock(clock), nextChange(clock.day, clock.hour));
    hud.setClockMode(live, clock.day, clock.hour);
    // shut with you in the front room: you're shown out to the forecourt by the side door
    if (!firstTime && wasOpen && !open && whereIs(player.x, player.z) === 'shop') { const [x, z] = loc(...L.sideStep); player.place(x, z); hud.toast("Mara's shut the shop for the night", 3.5); }
    else if (player.clearance(player.x, player.z) < RADIUS - 0.02) { player.place(player.x, player.z); player.rescues++; }
  };
  applyClock(true);
  const setPlaceName = () => {
    const t = whereIs(player.x, player.z) === 'studio' || house_.key ? HOUSE_NAME.toUpperCase() : SHOP_NAME.toUpperCase();
    if (placeName && placeName.textContent !== t) placeName.textContent = t;
  };
  setPlaceName();

  // ------------------------------------------------------------------------------------------ rendering
  const pointLights: THREE.PointLight[] = [];
  const applyQuality = (qq: Quality, rebuildPeople: boolean) => {
    const P = PRESET[qq];
    quality = qq;
    env.setQuality(P.shadows, 2600);
    renderer.shadowMap.enabled = P.shadows > 0;
    world.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.userData.cast === undefined) m.userData.cast = m.castShadow; if (m.isMesh) m.castShadow = P.shadows > 0 && !!m.userData.cast && (qq === 'ultra' || !m.name.endsWith('venue-plants')); });
    const pr = clamp((devicePixelRatio || 1) * P.scale, 0.5, P.maxPR);
    renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false);
    while (pointLights.length > P.lights) { const l = pointLights.pop()!; scene.remove(l); l.dispose(); }
    while (pointLights.length < P.lights) { const l = new THREE.PointLight(0xffc98a, 0, 12, 2); l.castShadow = false; scene.add(l); pointLights.push(l); }
    if (rebuildPeople) {
      buildAvatar(qq); player.person = person;
      for (const o of [...world.children]) if (o.name === 'trees') world.remove(o);
      plantTrees(world, trees, qq);
    }
    avatarKey = -1;
    for (const m of worldMeshes) {
      const n = m.name;
      if (n.startsWith('ultra-')) m.visible = qq === 'ultra'; else if (n.startsWith('lo-')) m.visible = qq !== 'ultra';
      else if (n.startsWith('phone-')) m.visible = qq === 'low'; else if (n.startsWith('high-')) m.visible = qq === 'hd';
      else if (n.startsWith('hq-')) m.visible = qq !== 'low';
    }
    // (the open and shut states again: a preset switch mustn't show both)
    for (const o of stateMeshes('shop-open-')) o.visible = open;
    for (const o of stateMeshes('shop-shut-')) o.visible = !open;
    setUltraMaps(mats, qq !== 'low', qq === 'ultra');
    bulbs.geometry = qq === 'low' ? bulbGeoLow : bulbGeoHigh;
    if (parked.quality !== carQuality(qq) || parked.farDetail !== (qq === 'ultra')) {
      world.remove(parked.group); parked.dispose();
      parked = new ParkedCars(lot.stalls, carQuality(qq), nearCars(qq), qq === 'ultra', arrival); world.add(parked.group);
      parked.fill(dbOpen ? 0.5 : 0.08, clock.day * 100 + Math.floor(clock.hour)); refreshDynamic();
    }
    parked.near = nearCars(qq); parked.nearDist = qq === 'low' ? 45 : Infinity; parked.update(player.x, player.z, true);
    hud.setQuality(qq);
    look.apply(qq, pr);
    renderer.compile(scene, camera);
  };
  applyQuality(quality, false);
  const onResize = () => {
    const P = PRESET[quality], pr = clamp((devicePixelRatio || 1) * P.scale, 0.5, P.maxPR);
    renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false);
    look.resize(pr);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  };
  addEventListener('resize', onResize);
  // the sun's flare: hidden by walls and buildings (2D colliders, as on Lot 57's page)
  const HEIGHT: Record<string, number> = { wall: 7.6, building: 9, door: 3.4, car: 1.4, glass: 3.6 };
  const flareNear: Collider[] = [];
  env.setFlareOccluders([], [], (o, d) => {
    const flat = Math.hypot(d.x, d.z); if (flat < 1e-3) return false;
    const R = 60, bx = o.x + (d.x / flat) * R, bz = o.z + (d.z / flat) * R;
    const near = set.query(Math.min(o.x, bx) - 1, Math.min(o.z, bz) - 1, Math.max(o.x, bx) + 1, Math.max(o.z, bz) + 1, flareNear);
    for (let i = 0; i < near.length; i++) {
      const c = near[i], h = HEIGHT[c.tag]; if (!h || !c.on) continue;
      const t = rayHit(c, o.x, o.z, bx, bz);
      if (t < 1 && o.y + (d.y / flat) * t * R < h) return true;
    }
    return false;
  });

  // ------------------------------------------------------------------------------------------ input, HUD, actions
  const input = track(() => new Input(canvas, { stick: hud.stick, knob: hud.knob, car: hud.car }));
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 12).rotateX(-Math.PI / 2), mats.dots, 200);
  dots.count = 0; dots.renderOrder = 6; dots.name = 'path-dots'; dots.frustumCulled = false; scene.add(dots);
  const showPath = (p: P2[] | null) => {
    dots.count = 0;
    if (!p) return;
    const m = new THREE.Matrix4();
    for (let i = 1; i < p.length && dots.count < 200; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], D = Math.hypot(bx - ax, bz - az);
      for (let t = i === 1 ? 0.8 : 0; t < D && dots.count < 200; t += 0.8) { const x = ax + ((bx - ax) * t) / D, z = az + ((bz - az) * t) / D; m.makeTranslation(x, grid.height(x, z) + 0.06, z); dots.setMatrixAt(dots.count++, m); }
    }
    dots.instanceMatrix.needsUpdate = true;
  };
  // Mara talks: the key once (it plays by itself when you come up to her), then her two lines in turn on Talk
  let lineI = 0, talkT = 0, stairsHintAt = -1;
  const nearMara = () => maraAt.shown && Math.hypot(player.x - maraAt.x, player.z - maraAt.z) < 3.2 && Math.abs(player.y) < 0.5;
  const nearDoor = () => Math.hypot(door.x - player.x, door.z - player.z) < 1.8 && Math.abs(player.y) < 0.5;
  const say = (text: string, sec = 4) => { hud.caption(MARA.name, text, sec); talkT = sec; mara.play('talk'); };
  const keyScene = () => {
    house_.scene = true; house_.scenePlayedNow = true; markScene();
    say(MARA.key, 5);
    house.gate.on = false;
    if (house.key) house.key.visible = true;
    refreshDynamic();
    hud.toast('You have the key to the studio', 4);
    // the stairs hint, once, when her line is done
    if (!readSeen().stairs && hintsOn) stairsHintAt = 5.2;
  };
  const available = (): [string | null, string | null] => {
    const talk = nearMara() && !(house_.key && !house_.scene) ? 'Talk' : null;
    return talk ? [talk, 'Drive'] : ['Drive', null];
  };
  let driveQueued = false;
  const drive = () => {
    if (!embed?.onDrive) { hud.toast('The studio is on its own page here. Driving off comes from the game.', 4); return 'drive'; }
    if (nearDoor() || reduced) { if (!nearDoor()) { player.place(door.x, door.z); player.yaw = player.heading = Math.atan2(myStall.x - door.x, myStall.z - door.z); } embed.onDrive(); return 'drive'; }
    const p = player.goTo(door.x, door.z, { spot: 'car' });
    showPath(p);
    if (!p) { hud.toast('No way through to your car from here.'); return null; }
    driveQueued = true;
    hud.toast('Walking to your car', 2.5);
    return 'walk';
  };
  const doAction = (which: 1 | 2): string | null => {
    const a = available()[which - 1];
    if (a === 'Drive') return drive();
    if (a === 'Talk') {
      const line = open ? MARA.lines[lineI++ % MARA.lines.length] : MARA.night;
      say(line, 4); return 'talk';
    }
    return null;
  };
  const walkToCar = (skip: boolean) => {
    if (skip || (player.path && player.pathGoal?.spot === 'car')) { player.place(door.x, door.z); player.yaw = player.heading = Math.atan2(myStall.x - door.x, myStall.z - door.z); showPath(null); return true; }
    const p = player.goTo(door.x, door.z, { spot: 'car' }); showPath(p);
    if (!p) hud.toast('No way through to your car from here.');
    else hud.toast('Walking to your car · tap Car again to skip', 3);
    return !!p;
  };
  const setView = (v?: View) => { player.view = v ?? (player.view === 'first' ? 'third' : 'first'); hud.setView(player.view); return player.view; };
  hud.setView(player.view); hud.setMotion(reduced);
  hud.onAct = (w) => { doAction(w); canvas.focus(); };
  hud.onView = (v) => setView(v);
  hud.onQuality = (qq) => { if (qq !== quality) applyQuality(qq, PRESET[qq].people !== PRESET[quality].people); };
  hud.onClock = (c) => { live = c.live; if (!c.live) clock = { day: c.day, hour: c.hour }; applyClock(); };
  hud.onMotion = (rm) => { reduced = rm; player.reducedMotion = rm; hud.setMotion(rm); };
  hud.onPause = (on) => { input.enabled = !on; };
  const ray = new THREE.Raycaster();
  const tapMeshes = () => worldMeshes.filter((m) => m.visible && !(m.material as THREE.Material).transparent && !/-(leaves|bark)$/.test(m.name));
  const tapGo = (x: number, z: number) => {
    const p = player.goTo(x, z, null);
    showPath(p);
    if (!p) hud.toast("Can't get there from here.", 2);
    fadeHint();
    return p;
  };
  const tapScreen = (sx: number, sy: number) => {
    const ndc = new THREE.Vector2((sx / canvas.clientWidth) * 2 - 1, -(sy / canvas.clientHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    const h = ray.intersectObjects(tapMeshes(), false)[0];
    // Mara: walk up to the counter (or to her at the side door)
    if (maraAt.shown) {
      const m = new THREE.Vector3(maraAt.x - o.x, 1.2 - o.y, maraAt.z - o.z), t = m.dot(d);
      if (t > 0.3 && (!h || t < h.distance + 0.3) && m.addScaledVector(d, -t).length() < 0.5) { const [x, z] = maraAt.where === 'door' ? loc(L.sideStep[0], L.sideStep[1] - 1.2) : loc(...L.talk); return tapGo(x, z); }
    }
    let gx: number, gz: number;
    if (h && h.face && h.face.normal.y < 0.6) { const back = h.point.clone().addScaledVector(d, -0.5); gx = back.x; gz = back.z; }
    else if (h) { gx = h.point.x; gz = h.point.z; }
    else { if (d.y >= -1e-3) return null; const t = (0.0 - o.y) / d.y; gx = o.x + d.x * t; gz = o.z + d.z * t; }
    return tapGo(gx, gz);
  };

  // ------------------------------------------------------------------------------------------ the hints (once each)
  const hintEl = document.getElementById('hint');
  const hintsOn = q.get('hint') !== '0';
  let hintT = 0, hintNow: keyof Seen | null = null;
  const showHint = (k: keyof Seen) => {
    if (!hintEl || !hintsOn) return;
    hintEl.textContent = HINTS[k]; hintEl.dataset.hint = k;
    hud.hint(true); hintNow = k; hintT = 7; markSeen(k);
  };
  function fadeHint() { if (hintNow && hud.hintVisible) { hud.fadeHint(); hintNow = null; hintT = 0; } }
  hud.hint(false);
  {
    const seen = readSeen();
    if (!seen.drive) showHint('drive');
    else if (gateOpen() && !seen.stairs) showHint('stairs');
  }

  // ------------------------------------------------------------------------------------------ the loop
  let frames = 0, simMs = 0, frameMs = 0, lastT = performance.now(), acc = 0, edgeT = 0, gateT = 0;
  const stats = { calls: 0, tris: 0 };
  const _eye = new THREE.Vector3(), _follow = new THREE.Vector3(), _mlook = new THREE.Vector3(), liveDate = new Date();
  const shownAct: [string | null, string | null] = [null, null];
  hud.setActions(null, null);
  let fixedCam: { p: THREE.Vector3; t: THREE.Vector3 } | null = null;
  const camQ = q.get('cam')?.split(',').map(Number);
  if (camQ && camQ.length === 6) { const [a, b] = [toLocal(camQ[0], camQ[2]), toLocal(camQ[3], camQ[5])]; fixedCam = { p: new THREE.Vector3(a[0], camQ[1], a[1]), t: new THREE.Vector3(b[0], camQ[4], b[1]) }; }
  const [gateX, gateZ] = loc(L.stair.a0 - 0.05, (L.stair.b0) / 2);
  /** your own steps, and what follows from where you are: the gate, the key scene, Drive at the end of a walk */
  const simStep = (stick: { x: number; y: number; run: boolean }) => {
    player.step(stick);
    if (driveQueued && !player.path) { driveQueued = false; if (nearDoor()) embed?.onDrive?.(); }
  };
  const worldStep = (dt: number) => {
    // the key: Mara has a word as you come up to her, once
    if (house_.key && !house_.scene && nearMara()) keyScene();
    if (talkT > 0) { talkT -= dt; if (talkT <= 0) mara.play('idle'); }
    if (maraAt.shown) {
      // she turns her head to you when you're near (her body stays at the counter)
      const d = Math.hypot(player.x - maraAt.x, player.z - maraAt.z);
      mara.lookAt(d < 6 ? player.eyePos(_mlook) : null);
      mara.update(dt);
    }
    if (stairsHintAt > 0) { stairsHintAt -= dt; if (stairsHintAt <= 0) { stairsHintAt = -1; if (!readSeen().stairs) showHint('stairs'); } }
  };
  const updateAvatar = (dt: number) => {
    const p = person; if (!p) return;
    p.group.position.set(player.x, player.y, player.z);
    p.group.rotation.y = player.heading;
    p.play(player.speed > 0.15 ? 'walk' : 'idle');
    p.group.userData.floor = grid.height(player.x, player.z);
    p.group.userData.previousStep = player.previousStep;
    p.update(dt);
    const third = player.view === 'third', key = (third ? 1 : 0) + (quality === 'low' ? 0 : 4);
    if (key !== avatarKey) {
      avatarKey = key;
      p.group.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.layers.set(third ? 0 : 1); m.castShadow = quality !== 'low' && !m.userData.noShadow; } });
    }
  };
  const render = () => {
    renderer.info.reset();
    look.render();
    stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
    env.renderFlare();
  };
  let resources = renderer.properties, restores = 0;
  const restore = () => {
    if (resources === renderer.properties || renderer.getContext().isContextLost()) return;
    resources = renderer.properties;
    renderer.info.autoReset = false;
    env.restore(); env.restoreShadows();
    look.apply(quality, renderer.getPixelRatio());
    restores++;
  };
  const unregister = registerRestore?.(restore);
  if (!embed) canvas.addEventListener('webglcontextrestored', restore);
  let frozen = false, precompiled = false;
  const handleAction = (a: Action) => {
    if (a === 'pause') { hud.pause(!hud.paused); return; }
    if (hud.paused) return;
    if (a === 'act') doAction(1); else if (a === 'act2') doAction(2);
    else if (a === 'view') setView();
    else if (a === 'car') walkToCar(false); else if (a === 'carSkip') walkToCar(true);
  };
  const frameFn = (now: number) => {
    if (embed?.dead) return;
    requestAnimationFrame(frameFn);
    if (embed?.crossing?.held && !precompiled) { precompiled = true; try { renderer.compile(scene, camera); } catch { /* the first draw compiles them */ } }
    if (embed?.crossing && !embed.crossing.canDrawLot()) { lastT = now; return; }
    if (frozen || renderer.getContext().isContextLost()) { lastT = now; return; }
    if (resources !== renderer.properties) { restore(); lastT = now; }
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    if (!hud.paused) visitors?.advance(dt);
    const tf = performance.now();
    const lk = input.poll(dt);
    for (let i = 0; i < input.actions.length; i++) handleAction(input.actions[i]);
    input.actions.length = 0;
    for (let i = 0; i < input.taps.length; i++) if (!hud.paused) tapScreen(input.taps[i].x, input.taps[i].y);
    input.taps.length = 0;
    if (!hud.paused) {
      player.look(lk.dyaw, lk.dpitch);
      const ts = performance.now();
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 6) { simStep(input.stick); acc -= STEP; n++; }
      if (n === 6) acc = 0;
      simMs = performance.now() - ts;
      if ((Math.hypot(input.stick.x, input.stick.y) > 0.2 || Math.abs(lk.dyaw) > 0.02) && hintNow && hintT < 5) fadeHint();
      if (!player.path) dots.count = 0;
      edgeT -= dt; gateT -= dt;
      if (player.lastBlock === 'edge' && edgeT <= 0) { hud.toast("That's the end of the forecourt"); edgeT = 4; }
      if (house.gate.on && gateT <= 0 && Math.hypot(player.x - gateX, player.z - gateZ) < 1.0 && Math.hypot(input.stick.x, input.stick.y) > 0.2) { hud.toast(house_.key ? 'Mara has your key. She\'s in the shop.' : "The stair gate's locked.", 3); gateT = 5; }
      if (player.gaveUp) { hud.toast(`${THING[player.gaveUp.by] ?? 'Something'} is in the way. Stopped here.`, 3.5); player.gaveUp = null; showPath(null); }
      worldStep(dt);
    }
    if (hintT > 0) { hintT -= dt; if (hintT <= 0) fadeHint(); }
    if (live) { liveT -= dt; if (liveT <= 0) { liveT = 60; applyClock(); } }
    updateAvatar(dt);
    parked.update(player.x, player.z);
    setPlaceName();
    const fov = innerHeight > innerWidth ? 78 : 62;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    let hideAvatar = player.view === 'first';
    if (fixedCam) { camera.position.copy(fixedCam.p); camera.lookAt(fixedCam.t); hideAvatar = false; }
    else { const c = player.camera(camera); hideAvatar = c.hide; }
    embed?.crossing?.walk(camera, door, dt);
    if (person) person.group.visible = !(hideAvatar && player.view === 'third');
    env.compactRain = quality !== 'ultra';
    env.update(dt, live ? (liveDate.setTime(Date.now()), liveDate) : simDate);
    env.follow(_follow.set(player.x, player.y, player.z), camera, now / 1000, dt);
    if (pointLights.length) {
      const eye = player.eyePos(_eye), cands = house.spots;
      const order = cands.map((c, i) => ({ i, d: Math.hypot(c.x - eye.x, c.z - eye.z) + Math.abs(c.y - eye.y) * 2 })).sort((a, b) => a.d - b.d);
      for (let i = 0; i < pointLights.length; i++) {
        const l = pointLights[i], o = order[i];
        if (!o) { l.intensity = 0; continue; }
        const c = cands[o.i], lit = c.when === 'open' ? (open ? 1 : 0) : c.when === 'studio' ? clamp(night * 1.6, 0, 1) : night;
        l.position.set(c.x, c.y, c.z); l.color.setHex(c.c); l.intensity = lit * clamp(c.i / 10, 0.3, 1.2) * 6 * clamp(1.4 - o.d / 20, 0, 1);
      }
    }
    const av = available();
    if (av[0] !== shownAct[0] || av[1] !== shownAct[1]) { shownAct[0] = av[0]; shownAct[1] = av[1]; hud.setActions(av[0], av[1]); }
    hud.tick(dt);
    render();
    frameMs = performance.now() - tf;
    frames++;
    embed?.crossing?.drawn();
  };

  // ------------------------------------------------------------------------------------------ test hooks
  const G = (lx: number, lz: number) => { const [x, z] = toGame(lx, lz); return { x: +x.toFixed(3), z: +z.toFixed(3) }; };
  const Lc = (gx: number, gz: number) => toLocal(gx, gz);
  const simulate = (n: number, stick: { x: number; y: number; run: boolean }, untilStop = false, withWorld = true) => {
    const path: number[] = [], blocks: Record<string, number> = {};
    player.lastGaveUp = null;
    for (let i = 0; i < n; i++) {
      if (untilStop && !player.path) break;
      simStep(stick);
      if (withWorld && i % 2 === 1) worldStep(STEP * 2);
      const g = toGame(player.x, player.z);
      path.push(+g[0].toFixed(4), +g[1].toFixed(4));
      if (player.lastBlock) blocks[player.lastBlock] = (blocks[player.lastBlock] ?? 0) + 1;
    }
    return { path, blocks, end: hooks.pos() };
  };
  const hooks = {
    venue: 'house',
    get contextRestores() { return restores; },
    ready: false,
    frames: 0,
    buildMs: 0,
    attribution: DATA_ATTRIBUTION,
    setClock(day: number | string, hour: number) { live = false; clock = { day: C.parseDay(day), hour: clamp(hour, 0, 23.99) }; applyClock(); return hooks.clock(); },
    liveClock() { live = true; applyClock(); return hooks.clock(); },
    clock() { return { day: clock.day, hour: clock.hour, label: C.fmtClock(clock), open, shop: open, diamondBoulevard: dbOpen, night: +night.toFixed(3) }; },
    setQuality(qq: Quality) { qq = asQuality(qq) ?? qq; if (!PRESET[qq]) throw new Error('quality: low, hd or ultra'); applyQuality(qq, PRESET[qq].people !== PRESET[quality].people); return quality; },
    /** the house's own state: the key, the scene, the gate, Mara, the shop, the hints */
    house() {
      return {
        key: house_.key, miles: house_.miles, keyMiles: KEY_MILES, sceneSeen: house_.scene, scenePlayedNow: house_.scenePlayedNow, gateOpen: !house.gate.on,
        shopOpen: open, mara: { shown: maraAt.shown, where: maraAt.where, ...G(maraAt.x, maraAt.z) }, where: whereIs(player.x, player.z),
        hint: hud.hintVisible ? { which: hintNow, text: hintEl?.textContent ?? '' } : null, seen: readSeen(), place: placeName?.textContent ?? '',
        rollupShown: stateMeshes('shop-shut-').some((o) => o.visible), openShown: stateMeshes('shop-open-').some((o) => o.visible),
      };
    },
    /** where things are, in game coordinates: the talk spot, the gate, the stair's foot and top, the studio's middle */
    spots() {
      const P = (a: number, b: number) => { const [x, z] = frameToGame(a, b); return { x: +x.toFixed(3), z: +z.toFixed(3) }; };
      return { talk: P(...L.talk), sideStep: P(...L.sideStep), gate: P(L.stair.a0 - 0.6, -0.75), stairFoot: P(L.stair.a0 + 0.3, -0.75), stairTop: P(L.stair.a1 - 0.2, -0.75), landing: P(16.1, -0.9), studioDoor: P(16.1, 0.2), studio: P(16.0, 3.4), desk: P(14.9, 4.6), door: G(door.x, door.z), stall: G(myStall.x, myStall.z) };
    },
    stats() {
      return {
        drawCalls: stats.calls, calls: stats.calls, triangles: stats.tris, simMs: +simMs.toFixed(3), frameMs: +frameMs.toFixed(1),
        quality, view: player.view, frames, open, parkedCars: parked.count, colliders: set.all.filter((o) => o.on).length,
        textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: renderer.info.programs?.length ?? 0,
        avatar: person ? (() => { const s = person!.stats(); return { tris: s.tris, calls: s.calls }; })() : null,
        mara: (() => { const s = mara.stats(); return { tris: s.tris, calls: s.calls }; })(),
        pixelRatio: renderer.getPixelRatio(), rescues: player.rescues,
        trees: { tris: quality === 'low' ? treeTris.phone : quality === 'hd' ? treeTris.high : treeTris.ultra },
        look: look.stats(), lights: { point: pointLights.length, lit: pointLights.filter((l) => l.intensity > 0).length },
      };
    },
    timeFrames(n = 5) { return look.timeFrames(n); },
    go(x: number, z: number) { const [lx, lz] = Lc(x, z); showPath(null); const ok = player.place(lx, lz); return ok ? G(player.x, player.z) : null; },
    tap(x: number, z: number) { const [lx, lz] = Lc(x, z); const p = tapGo(lx, lz); return p ? { waypoints: p.map(([a, b]) => G(a, b)), length: +p.reduce((s, c, i) => (i ? s + Math.hypot(c[0] - p[i - 1][0], c[1] - p[i - 1][1]) : 0), 0).toFixed(2) } : null; },
    tapScreen(x: number, y: number) { const p = tapScreen(x, y); return p ? { waypoints: p.length } : null; },
    act(which: 1 | 2 = 1) { const did = doAction(which); return { did, now: [...available()] }; },
    press(label: string) { const a = available(), w = a[0] === label ? 1 : a[1] === label ? 2 : 0; return w ? { did: doAction(w as 1 | 2), now: [...available()] } : { did: null, now: [...a] }; },
    actions() { return available().filter(Boolean) as string[]; },
    caption() { return hud.captionText; },
    view(v?: View) { return setView(v); },
    look(yawDeg: number, pitchDeg: number) { player.yaw = (yawDeg * Math.PI) / 180; player.pitch = (pitchDeg * Math.PI) / 180; player.heading = player.yaw; return true; },
    walk(sx: number, sy: number, seconds: number, run = false) { return simulate(Math.round(seconds / STEP), { x: sx, y: sy, run }); },
    sim(seconds: number, untilStop = false) { return simulate(Math.round(seconds / STEP), { x: 0, y: 0, run: false }, untilStop); },
    pos() { const gu = player.lastGaveUp; return { ...G(player.x, player.z), lx: +player.x.toFixed(3), lz: +player.z.toFixed(3), y: +player.y.toFixed(3), heading: +player.heading.toFixed(3), yaw: +player.yaw.toFixed(3), view: player.view, moving: !!player.path, speed: +player.speed.toFixed(3), where: whereIs(player.x, player.z), gaveUp: gu ? { by: gu.by, ...G(gu.x, gu.z), left: +gu.left.toFixed(2) } : null }; },
    colliders() { return exportColliders(set); },
    region() { const r = grid.exportRegion(); return { ...r, x0: r.x0 + ORIGIN.x, z0: r.z0 + ORIGIN.z }; },
    render() { render(); return { calls: stats.calls, triangles: stats.tris }; },
    freeze(on: boolean) { frozen = on; return frozen; },
    reducedMotion(on: boolean) { hud.onMotion(on); return { reduced, bobOff: player.reducedMotion, transitionsOff: document.body.classList.contains('rm') }; },
    camera(p?: [number, number, number, number, number, number] | null) { if (p === null) { fixedCam = null; return null; } if (p) { const a = Lc(p[0], p[2]), b = Lc(p[3], p[5]); fixedCam = { p: new THREE.Vector3(a[0], p[1], a[1]), t: new THREE.Vector3(b[0], p[4], b[1]) }; } return { p: G(camera.position.x, camera.position.z), y: camera.position.y }; },
    toast() { return hud.toastText; },
    hint(on: boolean) { if (!on) fadeHint(); hud.hint(on); return hud.hintVisible; },
    hud() { const r = (id: string) => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: b.x, y: b.y, w: b.width, h: b.height, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && b.width > 0, text: e.textContent, color: cs.color, background: cs.backgroundColor, transition: cs.transitionDuration }; }; return { hint: r('hint'), place: r('place'), act: r('act'), act2: r('act2'), car: r('car'), caption: r('caption'), toast: r('toast') }; },
    lotWorld() {
      return visitors && { cars: parked.placements(), ...visitors.report(), weather: env.weather, wet: env.wet, hour: clock.hour, streaks: !!env.rainLines?.visible,
        driver: { ...G(mine.group.position.x, mine.group.position.z), face: mine.group.rotation.y } };
    },
    yourCar() { return { stall: G(myStall.x, myStall.z), door: G(door.x, door.z), face: myStall.face }; },
    probe(x: number, z: number) {
      const [lx, lz] = Lc(x, z), rc = new THREE.Raycaster(new THREE.Vector3(lx, 60, lz), new THREE.Vector3(0, -1, 0), 0, 70);
      return rc.intersectObjects(world.children, true).slice(0, 6).map((h) => ({ name: h.object.name || h.object.parent?.name || h.object.type, y: +h.point.y.toFixed(3), visible: h.object.visible }));
    },
    breakdown(n = 30, visibleOnly = false) {
      const out: { name: string; tris: number; n: number }[] = [];
      const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
      scene.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry) return;
        if (visibleOnly && !shown(m)) return;
        const g = m.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3, k = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
        out.push({ name: m.name || m.parent?.name || m.type, tris: Math.round(t * k), n: k });
      });
      return out.sort((a, b) => b.tris - a.tris).slice(0, n);
    },
  };
  Object.defineProperty(hooks, 'frames', { get: () => frames });
  window.__onfoot = hooks as unknown as Record<string, unknown>;

  const em = embed;
  if (em) em.cleanup = () => { unregister?.(); removeEventListener('resize', onResize); em.release(renderer, scene, [visitors, person, mara, parked, look, dots], [hud, input]); };
  hud.show();
  loading(1, 'Ready');
  hooks.buildMs = Math.round(performance.now() - t0);
  doneLoading(reduced);
  canvas.focus();
  requestAnimationFrame((t) => { lastT = t; frameFn(t); });
  const waitReady = () => { if (frames >= 2) hooks.ready = true; else if (!embed?.dead) requestAnimationFrame(waitReady); };
  waitReady();
}

/** instanced palms along Orangewood (the game's own trunk and crown), as on Lot 57's page */
function plantTrees(world: THREE.Group, trees: Tree[], quality: Quality) {
  const g = new THREE.Group(); g.name = 'trees';
  const r = rand(91);
  const palmT: THREE.Matrix4[] = [], palmC: THREE.Matrix4[] = [];
  for (const t of trees) {
    if (t.kind !== 'palm') continue;
    const lean = new THREE.Matrix4().makeRotationZ((r() - 0.5) * 0.08), base = new THREE.Matrix4().makeTranslation(t.x, t.y, t.z).multiply(lean);
    palmT.push(base.clone().multiply(new THREE.Matrix4().makeScale(1, t.s, 1)));
    const cs = 1 + r() * 0.2;
    palmC.push(base.clone().multiply(new THREE.Matrix4().makeTranslation(0, t.s, 0)).multiply(new THREE.Matrix4().makeRotationY(r() * 6)).multiply(new THREE.Matrix4().makeScale(cs, cs, cs)));
  }
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, ms: THREE.Matrix4[], name: string) => {
    if (!ms.length) return;
    const im = new THREE.InstancedMesh(geo, mat, ms.length); im.name = name;
    ms.forEach((mm, i) => im.setMatrixAt(i, mm));
    im.castShadow = true; im.receiveShadow = true; im.userData.cast = true; im.computeBoundingSphere(); g.add(im);
  };
  inst(Props.palmTrunk(), Props.mats.bark(), palmT, 'palm-trunks');
  inst(Props.palmCrown(quality === 'low' ? 0 : 1), Props.mats.frond(), palmC, 'palm-crowns');
  world.add(g);
}

/** Mount the house in host: the game passes the page's markup, your car, the clock, the key and onDrive */
export function mount(host: HTMLElement, o: MountOptions = {}) {
  q = optionsToParams(o, o.html ? '' : location.search);
  quality = readQuality();
  reduced = q.get('motion') === 'reduced' || sysReduced;
  // (a failure while building is the page's error, as Lot 57's global listeners report it: the game's poll and the
  // tests read __onfootError, and a staged build's rejection is otherwise swallowed)
  return mountPage(host, o, (e) => { embed = o.html ? e : null; return main(o.onContextRestored).catch((err) => { window.__onfootError = String((err as Error)?.stack ?? err); throw err; }); });
}

// the page on its own (served by Vite as house.html): no options, the address is the options
if (typeof document !== 'undefined' && !(globalThis as { __onfootEmbed?: boolean }).__onfootEmbed && document.querySelector('script[src*="venues/house/main"]')) {
  addEventListener('error', (e) => { window.__onfootError = String(e.message || e); });
  mount(document.body).ready.catch((e) => { window.__onfootError = String((e as Error)?.stack ?? e); });
}

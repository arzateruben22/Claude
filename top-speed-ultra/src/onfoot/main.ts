import { STEP_HOLD } from '../game/StepHold';
import { stepShare, stepSky, THRESHOLD } from '../game/CabinStep';
import { PLACE, carLightAt, lightCar, unlightCar } from '../game/StepLight';
import { NightCity } from './engine/night-city';
import { LOT_NEON, buildLotNeon, lotLevel, lotPlan, setLotNeonLook } from '../game/lotNeon';
import { walkingPhone, walkingLean } from '../game/render/budget';
// Lot 57 on foot: Phase 1 of PROJECT_OC_ON_FOOT.md, a standalone page (not yet the game). Our own fictional taproom
// and yard at the real spot on East Orangewood Avenue in Anaheim, built in code; the rest of the block and the
// Orangewood frontage from OpenStreetMap through Overture (ODbL, credited on screen). You walk it as your driver from
// the game, in first or third person, by touch, keyboard or gamepad, with collisions against every wall, fence,
// table and truck. The sky is the game's (the real sun for the chosen hour); the crowd level is simulated from the
// time and day and labelled so. P1b adds the things to do: tap to go to a seat, a group or a counter; Sit and
// Stand; Order at the bar or a truck window and Pick up what's made (held in your hand afterwards); Join a group of
// regulars and Leave (lot57/doings.ts, lot57/npcs.ts). P1c fills it: forty people (guests in talking groups, standing
// and seated, who arrive and leave with the simulated crowd curve; staff; walkers on the sidewalks), drawn inside the
// phone and desktop budgets (lot57/crowdview.ts). Test hooks: window.__onfoot (see the bottom of this file).
import { calmCloth } from '../ultra/wardrobe/cloth';
import { rSignPlinths } from './schefller/plan';
import { sampleFigures, type FigureSample } from './engine/figure-probe';
import { venueBuffers, venueRatio } from './engine/venue-resolution';
import { compileVenue, lotBuffer, uploadAhead, warmLot } from './engine/lot-warmup';
import { walkDoor, overRoof, insideBody } from './engine/car-door-walk';
import { STEP_LOOK } from './engine/retro';
import { STEP_U } from '../game/CabinStep';
import { lotVisitorsSteps } from './engine/lot-visitors';
import { outfitName } from './engine/guest-visits';
import { driverDoor } from './engine/lot-arrival';
import * as THREE from 'three';
import { LookTip } from './engine/look-tip';
import { PLAZA_PALM } from './schefller/plan';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Environment } from '../game/env/Environment';
import { configureTextures } from '../game/textures';
import * as Props from '../game/road/props';
import { board as localBoard } from '../game/records';
import { LOT57_NAME } from '../game/venue-names';
import { buildPerson, Person } from './people';
import { ultraEntitlement, ULTRA_LOCKED } from './venues/sportsbar/ultra';
import { RIM, endFlicker, makeMats, setNight, setUltraMaps, stepLight } from './lot57/mats';
import { packVenueSteps, trimVenueBatch, venueInstances } from './engine/venue-batches';
import { restComposer } from './engine/venue-targets';
import { LastCall } from './engine/lastcall';
import { Kit, P2, rand } from './lot57/geom';
import { buildStreetsSteps, DATA_ATTRIBUTION } from './lot57/data';
import { buildVenueSteps, Seat, Tree } from './lot57/venue';
import { buildLotSteps, ParkedCars, yourCarSteps, parkedLampsAt, yourCarId } from './lot57/lot';
import { buildTreesSteps } from './lot57/trees';
import { ColliderSet, Collider, exportColliders, rayHit, box, moveTo } from './lot57/collide';
import { truckWheel } from './lot57/wheels';
import { RADIUS } from './lot57/walkgrid';
import { buildHouse, frame as houseFrame, HouseGrid, whereIs } from './venues/house/build';
import { DEST, buildFrames, installGallery, roomAt } from './venues/house/gallery';
import { HALF_W, DEPTH, HOUSE_NAME } from './venues/house/def';
import { mountStudio } from '../ui/house';
import { JOG, Player, STEP, View, Goal, WALK } from './lot57/player';
import { Input, Action } from './lot57/input';
import { Hud, loading, doneLoading } from './lot57/hud';
import { readDriver, driverPerson, eyeHeight } from './lot57/driver';
import { castOf } from './cast';
import { keepFaces } from './blocky';
import type { FaceId } from './blocky/faces';
import { guestCard, guestOf, womanOf } from './guests/guest';
import * as C from './lot57/clock';
import { gameNow, runGameClock } from '../game/gameClock';
import { ORIGIN, EDGE, PLAN, inVenue, offerStudio, shedLight, toLocal, toGame } from './lot57/coords';
import { Items, ItemId, MENUS, formOf } from './lot57/items';
import { Crowd, StaffPost, CrowdCtx, Npc } from './lot57/npcs';
import { Doings, ActLabel } from './lot57/doings';
import { useWorkers, withFill } from './lot57/crowdview';
import { serveBuilds } from './lot57/crowd-worker';
import { finish, run } from './engine/slices';
import { groundSteps } from '../game/textures';
import { paintLater } from '../game/render/own-pixels';
import { Embed, MountOptions, mountPage, optionsToParams } from './embed';
import { glassLight } from '../ui/chatGlass';
import { PatioSound } from './lot57/ambience';
import { Look } from './lot57/look';
import { TagChase } from './lot57/tagChase';
import { cashBag } from '../game/splashView';
import { rivalCar } from './lot57/tagSpot';
import { LotFans } from './lot57/fans';
import { fanClubGate, arcPlaces, FAN } from './engine/fan-club';
import { openStreet, Schefller, type HouseAct } from './schefller';
import { makeRoof } from './schefller/roof';
import { roofKey } from './schefller/roof/key';
import { ownsUltra } from '../ultra/bridge';

// (P1d: three presets, the owner's: Low the retro look at full resolution, HD the realistic one, Ultra the most;
// how each frame is drawn is lot57/look.ts)
type Quality = 'low' | 'hd' | 'ultra';
const PRESET: Record<Quality, { shadows: number; post: boolean; bloom: boolean; ao: boolean; msaa: number; maxPR: number; scale: number; lights: number; people: 'phone' | 'high'; tex: number }> = {
  low: { shadows: 1024, post: false, bloom: false, ao: false, msaa: 0, maxPR: 2, scale: 1, lights: 0, people: 'phone', tex: 512 },
  hd: { shadows: 2048, post: true, bloom: true, ao: false, msaa: 4, maxPR: 2, scale: 1, lights: 4, people: 'high', tex: 1024 },
  ultra: { shadows: 4096, post: true, bloom: true, ao: true, msaa: 4, maxPR: 2, scale: 1, lights: 8, people: 'high', tex: 1024 },
};
const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
// (a phone keeps every pixel here, unlike the drive: Ultra is never softer than Low. The memory comes from FXAA in place of
// MSAA, smaller occlusion buffers and a 2048 sun map (engine/venue-resolution.ts): 86 MiB of targets at 393 x 852, as at
// the drive's ratio 1.5 with 2x MSAA. Only a phone that has already run out draws fewer: walkingLean.)
const sysReduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** the preset's name for the crowd and the held items (theirs are low, high, ultra); 'high' is still read as HD */
const tier = (qq: Quality) => (qq === 'hd' ? 'high' : qq) as 'low' | 'high' | 'ultra';
const asQuality = (v: string | null) => (v === 'high' ? 'hd' : v) as Quality | null;
declare global { interface Window { __onfoot?: Record<string, unknown>; __onfootError?: string } }
addEventListener('error', (e) => { window.__onfootError = String(e.message || e); });
addEventListener('unhandledrejection', (e) => { window.__onfootError = String((e as PromiseRejectionEvent).reason); });

/** what held a tap-to-go walk, in words for the toast (collider tags and the walk grid's edges) */
const THING: Record<string, string> = {
  car: 'A parked car', gate: 'The gate', door: 'A door', table: 'A table', bench: 'A bench', stool: 'A stool', chair: 'A chair',
  truck: 'A truck', counter: 'The counter', wall: 'A wall', fence: 'The fence', pole: 'A pole', post: 'A post', planter: 'A planter',
  heater: 'A heater', bin: 'A bin', cone: 'A cone', plant: 'A plant', median: 'The median', bollard: 'A bollard', building: 'A building',
  kerb: 'The kerb', edge: 'The edge of the area', sign: 'The sign', game: 'A lawn game', tank: 'A tank', glass: 'The glass', rail: 'A rail',
  tree: 'A palm', board: 'The chalkboard', stand: 'The host stand', shelf: 'A shelf', generator: 'The generator', cage: 'The propane cage',
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

async function main(page: Embed, o: MountOptions) {
  // A quick Drive on → Park can start a second page while this one's
  // builders are yielding. The callbacks must always see their own host.
  const embed = o.html ? page : null;
  const q = optionsToParams(o, o.html ? '' : location.search);
  const requested = asQuality(q.get('quality'));
  // (Ultra only where the game's one gate has it open, Low where it doesn't)
  let quality: Quality = requested === 'ultra' && !ultraEntitlement().unlocked ? 'low' : requested && Object.prototype.hasOwnProperty.call(PRESET, requested) ? requested : coarse ? 'low' : 'hd';
  let reduced = q.get('motion') === 'reduced' || sysReduced;
  const track = <T>(f: () => T) => embed ? embed.track(f) : f();
  const nextFrame = () => page.turn(), turn = nextFrame, ahead = !!embed?.ahead;
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  // Every preset resolves the scene offscreen. The canvas gets a fullscreen pass and soft flare sprites.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
  embed?.watch(renderer);
  STEP_HOLD.into.walk = renderer; embed?.onDispose(() => STEP_HOLD.leave('walk', renderer));
  const buffer = lotBuffer(renderer, !!embed?.crossing, coarse, devicePixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  configureTextures(PRESET[quality].tex, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.05, Math.max(2600, embed?.far ?? 0));   // (as far as the drive at least: nearer, Ultra's mountains cut in front of the far city and its haze)
  camera.layers.enable(0);
  const env = new Environment(scene, renderer); env.leanShadows = coarse;
  // Install cleanup *before* the first yield. The complete scene replaces it
  // at the end of the build, after all of the controls are wired.
  const building: Parameters<Embed['release']>[2] = [];
  if (embed) embed.cleanup = () => {
    env.parkSky();
    embed.release(renderer, scene, building);
  };
  env.rainShelter = (x, z) => {
    const room = roomAt(x, z);
    return room === 'studio' || room === 'garage' || shedLight(x, z) > 0.5;
  };
  env.set('live', embed?.weather ?? 'clear', true);
  env.sun.shadow.camera.layers.enable(1);            // your own body casts a shadow in first person (layer 1)

  // ------------------------------------------------------------------------------------------ build the world
  const steps: [string, number][] = [['Painting the textures', 0.08], ['Laying out Orangewood and the block', 0.2], ['Building the Shed and the yard', 0.38], ['Striping the lot', 0.46], ['Baking the night lights', 0.6], ['Mapping where you can walk', 0.72], ['Your driver', 0.78], ['Your driver, up close', 0.84], ['The regulars and the staff', 0.9], ['Parking cars', 0.96]];
  let si = 0;
  const stage = async () => {
    loading(steps[si][1], steps[si][0] + '…');
    si++;
    // A hidden lot has no progress card to repaint. Keep yielding between
    // work chunks, reserving the extra paint only for direct landings.
    await nextFrame();
    if (!embed?.crossing) await nextFrame();
  };
  const t0 = performance.now();
  await stage();
  // the screen in the Shed shows the game's own local leaderboard (Speed Survival), labelled as the game does
  const runs = (() => { try { return localBoard('survival'); } catch { return []; } })();
  const board = { title: 'Pursuit · best runs', rows: runs.slice(0, 6).map((r) => ({ name: r.road || 'Run', value: Math.round(r.score).toLocaleString('en-US') })), empty: 'No runs on this device yet. Go drive.' };
  await run(groundSteps(), turn);
  const [mats, paint] = paintLater(() => makeMats(board));
  await run(paint, turn);
  embed?.onDispose(() => endFlicker(mats));   // (or this visit's painted pictures stay for as long as the page lives)
  const arrivalMaps: (THREE.Texture | null)[] = [];
  mats.ground.map!.repeat.set(400, 400); mats.ground.normalMap!.repeat.set(400, 400);
  await stage();
  const kit = new Kit();
  const streets = await run(buildStreetsSteps(kit, mats, (x, z) => {
    const [a, b] = houseFrame(x, z);
    return Math.abs(a) < HALF_W + 1 && b > -43 && b < DEPTH + 1;
  }), turn);
  // A privately lit bay above Dupont. No extra shadow maps, lights or scene.
  const glazing = mats.glazing.clone();
  const bay = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  bay.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += 0.34 * diffuseColor.rgb * vec3(1., .96, .9);');
  };
  bay.customProgramCacheKey = () => 'studio-bay';
  const house = await buildHouse(kit, mats, { shop: bay, glass: mats.glass, lit: glazing }, embed?.crossing ? nextFrame : undefined);
  if (embed?.dead) return;
  await turn();
  buildFrames(kit, mats);
  await stage();
  const venue = await run(buildVenueSteps(kit, mats), turn);
  await stage();
  const lot = await run(buildLotSteps(kit, mats), turn);
  const arrival = embed?.lotArrival;
  // the lot's neon and the city behind it, the drive's own (game/lotNeon.ts, engine/night-city.ts): in the scene before
  // the venue is warmed, so the step out compiles nothing
  const lotNeon = buildLotNeon('lot57', quality === 'low', !!arrival), nightCity = new NightCity(toLocal(0, 0) as [number, number], reduced, embed?.far);
  { const at = lotPlan('lot57').at, [x, z] = toLocal(at[0], at[2]); lotNeon.position.set(x, 0.035, z); }
  scene.add(lotNeon, nightCity.group);
  // (built while you still drive here: your car stands in its own bay till you have parked, placeCar below)
  const pose = arrival && !ahead ? driverDoor(arrival, [ORIGIN.x, ORIGIN.z]) : undefined;
  let spawnAt = pose?.spawn ?? null;
  lot.mine = {...lot.mine, ...(pose ? pose.stall : null)};
  lot.door = {...(pose ? pose.door : lot.door)};
  // the olive trees in the yard's planters and the shade trees in the lot's median, grown in code (the palms are the
  // game's own, instanced below)
  const treeTris = await run(buildTreesSteps(kit, mats, [...venue.trees, ...lot.trees]), turn);
  await stage();
  const world = new THREE.Group(); world.name = 'world'; scene.add(world);
  const worldMeshes = await run(kit.steps(world), turn);
  // Join only matching materials after the bake. The outer pavement stays
  // separate from venue-concrete so the tap-wall occluder can still hide it.
  // On Low the lamp poles and shed walls cast, but the street metal and
  // neighbouring walls do not. Put those casters first in the joined ranges.
  const lowShadows = new Map<THREE.Mesh, number>();
  const detailRanges: { mesh: THREE.Mesh; low: number }[] = [];
  world.add(house.sign);
  if (house.key) world.add(house.key);
  function append(base: string, parts: string[], range: 'all' | 'shadow' | 'detail' | 'fine') {
    const mesh = worldMeshes.find(m => m.name === base);
    if (!mesh) return false;
    const others = worldMeshes.filter(m => parts.includes(m.name));
    if (others.length !== parts.length || others.some(m => mesh.material !== m.material ||
        mesh.castShadow !== m.castShadow || mesh.receiveShadow !== m.receiveShadow || mesh.renderOrder !== m.renderOrder)) return false;
    const merged = mergeGeometries([mesh.geometry, ...others.map(m => m.geometry)]);
    if (!merged) return false;
    const low = mesh.geometry.getAttribute('position').count;
    if (range === 'shadow') lowShadows.set(mesh, low);
    if (range === 'fine') mesh.userData.bulk ??= low;
    if (range === 'detail') detailRanges.push({ mesh, low });
    mesh.geometry.dispose();
    mesh.geometry = merged;
    for (const part of others) {
      part.geometry.dispose();
      world.remove(part);
      worldMeshes.splice(worldMeshes.indexOf(part), 1);
    }
    return true;
  }
  append('roads', ['lot-asphalt'], 'all');
  append('sidewalks', ['lot-concrete'], 'all');
  append('shed-walls', ['buildings-tilt'], 'shadow');
  // The house shares these materials after its own UV and lighting bake.
  // Append before HQ detail so the building is still complete on Low. Keep
  // the original sun-caster prefix on Low and full shadows on HD and Ultra.
  const joinedSteel = append('lamp-poles', ['street-steel', 'venue-steel', 'house-steel'], 'shadow');
  // the thin steel after all the rest of it: from the Schefller's stairs Low stops before it (userData.bulk, `thin` there)
  for (const f of ['venue-steel-fine', 'street-steel-fine']) append(joinedSteel ? 'lamp-poles' : f.slice(0, -5), [f], 'fine');
  append('venue-wood', ['house-wood'], 'shadow');
  append('venue-paint', ['house-paint'], 'shadow');
  append(joinedSteel ? 'lamp-poles' : 'venue-steel', ['hq-steel'], 'detail');
  append('venue-wood', ['hq-wood'], 'detail');
  append('venue-paint', ['hq-paint'], 'detail');
  append('venue-plants', ['hq-venue-plants'], 'detail');
  // Pay for the additional seating, doors and canopy out of the static world buffers.
  // Keep positions, ray tests and large tiled UVs at full precision. Half floats preserve
  // the dark gradients in the linear colours as well as values above one in the lamp bake.
  for (const m of worldMeshes) {
    await run(packVenueSteps(m.geometry, true), turn);
    const prefix = lowShadows.get(m);
    trimVenueBatch(m, prefix === undefined ? undefined : () => quality === 'low' ? prefix : Infinity);
    await turn();
  }
  // The underlay used to be just two triangles stretching to the horizon.
  // Clipping either against a low moving eye could put it *above* Dupont's
  // asphalt for a frame. Keep small faces under the full walk grid, with one
  // outer ring to the old horizon and exactly the same 8 m texture repeats.
  const groundX = [-1600, -448, -368, -288, -208, -128, -48, 32, 112, 192, 272, 352, 1600];
  const groundZ = [-1600, -160, -96, -32, 32, 96, 160, 224, 1600];
  const underlay = new THREE.PlaneGeometry(3200, 3200, groundX.length - 1, groundZ.length - 1);
  let vertex = 0;
  for (const z of groundZ) for (const x of groundX) {
    underlay.attributes.position.setXY(vertex, x, -z);
    underlay.attributes.uv.setXY(vertex++, 0.5 + x / 3200, 0.5 - z / 3200);
  }
  const ground = new THREE.Mesh(underlay, mats.ground);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; ground.name = 'ground'; world.add(ground);
  // the bulbs (emissive, bloom on High and Ultra; a soft additive glow on every preset), the wires, the lamp glows
  const bulbGeoLow = new THREE.OctahedronGeometry(0.06, 0), bulbGeoHigh = new THREE.SphereGeometry(0.05, 6, 4);
  const bulbGeo = quality === 'low' ? bulbGeoLow : bulbGeoHigh;
  const bulbs = new THREE.InstancedMesh(bulbGeo, mats.bulb, venue.bulbs.length);
  venue.bulbs.forEach((p, i) => bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  bulbs.name = 'bulbs'; bulbs.computeBoundingSphere(); world.add(bulbs);
  const glowGeo = new THREE.BufferGeometry(); glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(venue.bulbs.flatMap((p) => [p.x, p.y, p.z]), 3));
  const glow = new THREE.Points(glowGeo, mats.glow); glow.name = 'bulb-glow'; glow.renderOrder = 5; world.add(glow);
  // the food trucks' wheels: a tyre and a rim at each, instanced (finer on High and Ultra)
  const wheelGeos = [truckWheel(0), null, null] as (ReturnType<typeof truckWheel> | null)[];
  const wheelGeo = (qq: Quality) => { const d = qq === 'low' ? 0 : qq === 'hd' ? 1 : 2; return (wheelGeos[d] ??= truckWheel(d as 0 | 1 | 2)); };
  const tyres = new THREE.InstancedMesh(wheelGeo(quality).tyre, mats.tyre, venue.wheels.length), rims = new THREE.InstancedMesh(wheelGeo(quality).rim, mats.rim, venue.wheels.length);
  venue.wheels.forEach((w, i) => { const m4 = new THREE.Matrix4().makeRotationY(w.side > 0 ? 0 : Math.PI).setPosition(w.x, w.y, w.z); tyres.setMatrixAt(i, m4); rims.setMatrixAt(i, m4); });
  for (const [im, n] of [[tyres, 'truck-tyres'], [rims, 'truck-rims']] as [THREE.InstancedMesh, string][]) { im.name = n; im.castShadow = true; im.receiveShadow = true; im.userData.cast = true; im.computeBoundingSphere(); world.add(im); }
  const wireGeo = new THREE.BufferGeometry(); wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(venue.wires, 3));
  const wires = new THREE.LineSegments(wireGeo, mats.wire); wires.name = 'wires'; world.add(wires);
  const lampPts = kit.emitters.filter((e) => e.ch === 1 && (e.down ?? 0) > 1.5).map((e) => [e.x, e.y + 0.05, e.z]);
  const lampGeo = new THREE.BufferGeometry(); lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPts.flat(), 3));
  const lampGlow = new THREE.Points(lampGeo, mats.lampGlow); lampGlow.name = 'lamp-glow'; lampGlow.renderOrder = 5; world.add(lampGlow);
  // the pools of light on the ground under the same heads (a disc about as wide as the pole is tall), one draw call
  const pg = new THREE.BufferGeometry();
  {
    // Pool the R's reflected light with the existing street lamps, including on Low.
    const P: number[] = [], U: number[] = [], colours: number[] = [];
    const lights = [...lampPts, ...rSignPlinths().map(p => [p.x, 14, p.z])];
    lights.forEach(([x, y, z], i) => {
      const sign = i >= lampPts.length, r = 0.95 * y, h = sign ? 0.06 : 0.17;
      for (let v = 0; v < 6; v++) colours.push(...(sign ? [2.3, 0.14, 0.11] : [1, 1, 1]));
      P.push(x - r, h, z - r, x - r, h, z + r, x + r, h, z + r, x - r, h, z - r, x + r, h, z + r, x + r, h, z - r);
      U.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
    });
    pg.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    mats.pool.vertexColors = true;
    pg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    pg.computeBoundingSphere();
  }
  const pools = new THREE.Mesh(pg, mats.pool); pools.name = 'lamp-pools'; pools.renderOrder = 4; world.add(pools);
  // palms along Orangewood (the game's own models), instanced
  const trees: Tree[] = [...venue.trees, ...lot.trees, ...streets.palms.map((p) => ({ x: p.x, z: p.z, y: 0.15, s: p.h, kind: 'palm' as const }))];
  plantTrees(world, trees, quality);
  await turn();
  // parked cars (how many follows the simulated crowd) and your car
  // parked cars are background: the game's phone-quality traffic models up close (its high-quality ones on Ultra),
  // 150-triangle stand-ins beyond
  const carQuality = (qq: Quality) => (qq === 'ultra' ? 'high' : 'phone') as 'phone' | 'high';
  // (High: 24, so third person with the close-up driver stays inside 700k triangles; Ultra: 40, and the rest detailed)
  const nearCars = (qq: Quality) => (qq === 'low' ? 12 : qq === 'hd' ? 24 : 40);
  let parked = new ParkedCars(lot.stalls, carQuality(quality), nearCars(quality), quality === 'ultra', arrival, true);
  await run(parked.steps(), turn);
  building.push(parked);
  let parkedFill: [number, number] = [0, 0];
  // (Cops & Robbers: the computer driver's car, one more in the parked cars' own instances)
  const rival = embed?.round ? { ...rivalCar(lot.mine, parked.placed()), paint: 0x1f5fc4 } : null;
  parked.extra = rival;
  world.add(parked.group);
  venueInstances(scene, camera, (pack) => {
    pack(parked.group);
    for (const child of world.children) if (child.name === 'trees') pack(child);
  });
  await turn();
  const choice = readDriver(q);
  const carId = yourCarId(choice.car);
  const mine = await run(yourCarSteps(lot.mine, carId, embed?.paint, PRESET[quality].people, embed?.doors, embed?.doorCard), turn);
  world.add(mine.group);
  if (embed?.crossing) await nextFrame();
  const gallery = installGallery(world, mine.group, embed?.houseMiles);
  building.push(gallery);
  await turn();
  // Inside details behind the shopfront are smaller than a pixel from the taproom.
  // The shop itself and the staircase remain in view from either side of Dupont.
  const furnishings = worldMeshes.filter(m => ['house-fabric','house-tyres'].includes(m.name));
  const showGallery = (x: number, z: number) => {
    const near = Math.hypot(x - DEST.garage[0], z - DEST.garage[1]) < 72;
    // The upstairs floor spans the entire shop. Even an eye at the open
    // terrace door cannot see through it to the parked model below.
    const room = near ? whereIs(x, z) : null;
    gallery.display.visible = near && room !== 'studio' && room !== 'terrace';
    gallery.decor.visible = near;
    for (const part of furnishings) part.visible = near;
    if (house.key) house.key.visible = near;
  };
  showGallery(lot.door.x, lot.door.z);
  await turn();
  const visitors = arrival && await run(lotVisitorsSteps(arrival, [ORIGIN.x, ORIGIN.z], scene), turn);
  if (visitors) building.push(visitors);
  await stage();

  // ------------------------------------------------------------------------------------------ colliders, walk grid
  const set = new ColliderSet();
  set.add(...streets.colliders, ...venue.colliders, ...lot.colliders, mine.collider, ...venue.closedOnly, ...venue.openOnly);
  set.add(...house.colliders);
  const grid = new HouseGrid(-392, -104, 304, 192);
  grid.fillPoly(grid.region, streets.blockRing);
  for (const ring of house.region) grid.fillPoly(grid.region, ring);
  grid.connectDupont(pose && lot.mine.x > PLAN.lot.x1 ? lot.door.z : undefined);
  const corridor = { x0: EDGE.x0, x1: EDGE.x1, z0: EDGE.z0, z1: EDGE.z1 };
  for (const sw of streets.sidewalks) grid.stroke(grid.region, sw, 1.0, 1, corridor);
  await turn();
  for (const cw of streets.crosswalks) grid.stroke(grid.region, cw, 1.6, 1, corridor);
  await turn();
  for (const sw of streets.sidewalks) grid.stroke(grid.raised, sw, 1.0, 1);
  grid.rect(grid.raised, -52.4, PLAN.lotWalk.z0, 57.5, PLAN.lotWalk.z1);
  grid.rect(grid.raised, PLAN.patio.x0, PLAN.patio.z0, PLAN.patio.x1, PLAN.patio.z1, 0);
  // the road layer (only for telling a kerb from the edge of the area): carriageways and their parkway strips
  for (const r of streets.roads) { await turn(); grid.stroke(grid.road, r.pts, r.w / 2 + 2.5, 1); }
  await turn();
  // a crosswalk is walkable even where a road ribbon crosses it; a sidewalk on top of a road edge is walkable too
  for (let k = 0; k < grid.road.length; k++) if (grid.region[k] && grid.road[k]) grid.road[k] = 0;
  let dynamic = [...venue.closedOnly, ...venue.openOnly];
  // (the people standing in groups are planned round, not collided with: refreshPeople, below)
  let peopleNow: () => { x: number; z: number; r: number }[] = () => [];
  const refreshDynamic = () => { set.all = set.all.filter((o) => !o.dyn || dynamic.includes(o)); for (const c of parked.colliders) set.all.push(c); set.rebuild(); grid.computeFree(set, true, peopleNow()); };
  const schefllerDoor = openStreet(set, grid);          // (The Schefller's front doors: schefller/walk.ts)
  set.rebuild(); grid.computeFree(set);
  // your car's driver's door (2026-12-21): the crossing's timeline, a butterfly's hold beside the car, the bay's limit
  const carDoor = walkDoor(mine.door, mine.group, { crossing: embed?.crossing, sound: embed?.doorSound, reduced, set, own: mine.collider });
  await stage();

  // ------------------------------------------------------------------------------------------ you
  // Your driver's levels of detail: LOD 1 (patio distance) always; on High and Ultra the close-up LOD 0 for third
  // person, built while the page loads (it takes seconds, so never in the middle of play: a later switch to High or
  // Ultra builds it behind a toast and keeps LOD 1 until it's done). On High the close-up body's shadow comes from LOD 1
  // (layer 1, which only the sun's shadow camera sees), so it costs its triangles once; on Ultra it casts its own.
  const personOpts = driverPerson(choice);
  if (choice.character) keepFaces([choice.character as FaceId]);
  let person: Person | null = null;
  let g1: THREE.Object3D | null = null, lod0Ready = false, lod0Pending = false, avatarLod = 1, avatarKey = -1;
  const wantsLod0 = (qq: Quality) => qq !== 'low';
  // Your own body takes the place's light as the crowd's does (withFill): the lamps and the lot's neon are baked into the venue's
  // materials, so without it you stood beside your car at night as a black shape (seen 2026-12-23; Vega & Vinnie's always had it)
  const avFill = { value: new THREE.Color(0, 0, 0) }, avRim = { value: new THREE.Color(0, 0, 0) };
  const fillAvatar = () => { for (const n of ['lod0', 'lod1', 'lod2']) { const m = (person?.group.getObjectByName(n) as THREE.Mesh | undefined)?.material as THREE.Material | undefined; if (m && !m.userData.filled) { m.userData.filled = true; withFill(m, avFill, avRim); } } };
  const buildAvatar = (qq: Quality) => {
    if (person) { scene.remove(person.group); person.dispose(); }
    const o = { ...personOpts, quality: PRESET[qq].people, lod: 1 as const };
    person = buildPerson(o);
    g1 = person.group.getObjectByName('lod1')?.parent ?? null;
    scene.add(person.group);
    lod0Ready = false; avatarLod = 1; avatarKey = -1; fillAvatar();
    return person;
  };
  const buildLod0 = () => {
    const p = person; if (!p || lod0Ready) return;
    p.setLod(0); p.setLod(1); fillAvatar();
    lod0Ready = true; avatarKey = -1;
  };
  building.push(buildAvatar(quality));
  await stage();
  if (wantsLod0(quality)) buildLod0();
  class DistrictPlayer extends Player {
    get indoors() {
      const r = roomAt(this.x, this.z);
      return super.indoors || r === 'studio' || r === 'garage';
    }
  }
  const player = new DistrictPlayer(set, grid, (x, z) => grid.isRoad(x, z));
  player.eye = eyeHeight(personOpts);
  player.reducedMotion = reduced; calmCloth(reduced);
  player.person = person;
  // start in the lot by your car's door, looking at the gate (or where the URL says)
  const startAt = q.get('at')?.split(',').map(Number);
  if (startAt && startAt.length >= 2) { const [lx, lz] = toLocal(startAt[0], startAt[1]); player.place(lx, lz); }
  else if (pose) player.place(pose.spawn.x, pose.spawn.z);
  else player.place(lot.door.x, lot.door.z - 0.2);
  player.yaw = q.has('yaw') ? (Number(q.get('yaw')) * Math.PI) / 180 :
    player.x > 62 ? Math.atan2(DEST.garage[0] - player.x, DEST.garage[1] - player.z) : Math.atan2(-5 - player.x, 10 - player.z);
  player.pitch = q.has('pitch') ? (Number(q.get('pitch')) * Math.PI) / 180 : 0.02;
  player.view = q.get('view') === 'third' ? 'third' : 'first';
  await stage();

  // ------------------------------------------------------------------------------------------ the regulars and staff
  // A few groups of regulars talking in circles and the staff at the bar and the trucks (lot57/npcs.ts), built by
  // the people builder at load (about a second each on a desktop CPU), so nothing is built mid-play.
  const items = new Items(tier(quality));
  // (the clock first: the guests dress for the hour they're built at)
  let live = !(q.has('day') || q.has('hour'));
  let clock: C.ClockState = live ? C.liveClock() : { day: C.parseDay(q.get('day') ?? 'Sat'), hour: clamp(Number(q.get('hour') ?? 21), 0, 23.99) };
  const posts: StaffPost[] = venue.counters.map((c) => ({ role: c.id === 'bar' ? 'bartender' : 'cook', counter: c.id, x: c.staff.x, y: c.staff.y, z: c.staff.z, face: c.staff.face, z0: c.staff.z0, z1: c.staff.z1, workFace: c.staff.workFace, workX: c.staff.workX, seeX: c.x + c.side * 0.3 }));
  // (captions and reply chips go to the HUD, which is made below: wireCrowd)
  let wireCrowd: (c: Crowd) => void = () => {};
  /** (2026-12-21) Chad's "Fan Club" (lot57/fans.ts), made once the HUD and the doings are */
  let fans: LotFans | null = null;
  const crowdCtx: CrowdCtx = {
    seats: venue.seats,
    plan: (ax, az, bx, bz) => grid.path(ax, az, bx, bz),
    height: (x, z) => grid.height(x, z),
    yourSeat: () => player.seat,
    sidewalks: streets.sidewalks,
    moved: () => grid.computeFree(set, true, peopleNow()),
  };
  /** the crowd for a preset: built here at load (with the progress on the loading screen), or at once on a preset
   *  switch (the page freezes for it, as before) */
  const makeCrowd = async (qq: Quality, progress?: (k: number, n: number) => Promise<void>) => {
    const c = new Crowd(items, PRESET[qq].people, qq === 'ultra', renderer, tier(qq));
    if (progress) building.push(c);
    await c.build(posts, crowdCtx, progress, progress && embed?.crossing ? turn : undefined);
    if (embed?.dead) { if (!progress) c.dispose(); return c; }
    c.car = choice.car; scene.add(c.root); wireCrowd(c); return c;
  };
  let crowd = await makeCrowd(quality, async (k, n) => { loading(0.9 + 0.06 * (k / n), `The regulars and the staff (${k} of ${n})…`); await nextFrame(); });
  if (embed?.dead) return;
  scene.add(camera);                                   // the first-person held item rides on the camera
  const peopleBlock: { x: number; z: number; r: number }[] = [];
  await stage();

  // ------------------------------------------------------------------------------------------ the clock and crowd
  let simDate = C.anaheimDate(clock.day, clock.hour);
  let driveSky = embed?.sky;                         // the drive's light, till the player sets a clock here
  let open = false, night = 0, share = 0, level: C.CrowdLevel = 'Closed';
  // the frame at each preset (lot57/look.ts): the retro pass on Low, the composer on HD and Ultra; bloom is tuned to
  // the lights after dark there
  // GTAO replaces every mesh material with opaque normals, even when the lamp lights are off.
  // The additive pool quads have no normals and would paint black rectangles across the road.
  await turn();
  const look = new Look(renderer, scene, camera, env.sun, env.flare, [env.mountains, env.sky, env.clouds, pools], env);
  building.push(look);
  look.spotSources = venue.lightSpots; look.car = mine.group;
  const tuneBloom = () => look.setNight(night, open);
  const stepLift = () => { look.stepShare = stepShare(env.daylight, env.sunHeight); };
  const hud = track(() => new Hud());
  const patioSound = track(() => new PatioSound());
  embed?.onDispose(() => patioSound.dispose());
  let inputRef: Input | null = null;
  const rnd = rand(4242);
  await turn();
  const doings = new Doings({
    player, venue, set, items, hud, scene, camera, crowd: () => crowd, door: lot.door,
    refreshPeople: () => { grid.computeFree(set, true, peopleNow()); },
    inputEnabled: (on) => { if (inputRef) inputRef.enabled = on && !hud.paused; },
    voiceGain: () => patioSound.guestVolume(), focusView: () => canvas.focus(), rand: rnd, open: () => open, outfit: outfitName(personOpts.outfit),
    // (2026-12-16) the greeting and the party guest (engine/onfoot-social.ts): the hour, reduced motion, a short walk
    // (straight when it's clear, else the walk grid's, kept short) and a free spot to stand on
    hour: () => clock.hour, reduced: () => reduced, viewHeld: () => !!inputRef?.lookHeld,
    route: (ax, az, bx, bz) => (grid.clear(ax, az, bx, bz) ? [[ax, az], [bx, bz]] : grid.path(ax, az, bx, bz, 40000)),
    walkable: (x, z) => grid.isFree(x, z),
  });
  const parkingCall = () => doings.visits.parked(line => hud.caption('Guest in the lot', line, 3.5));
  peopleNow = () => crowd.blockers(peopleBlock);
  // what hides a person from you: something full height (a wall, a building, a truck's body, a tank, a door), but
  // not glass (the tank room's window), a wall's stretch with a window in it (the storefront, the tank-room window in
  // the east wall), the low planter walls, fences and gates you see over, or a parked car (1.4 m: you see a head over
  // it; cars are 'tall' only to the third-person camera). (Acting on something is stricter: doings.ts blocksSight.)
  const blocksView = (o: Collider) => o.tall && o.tag !== 'glass' && o.tag !== 'car' && !o.see && !(o.k === 'circ' && o.r < 0.5);
  /** (2026-12-22) The Schefller's inside (schefller/index.ts), made once the frame's parts exist */
  let schefller: Schefller | null = null;
  wireCrowd = (c) => {
    c.visits = doings.visits;
    c.fanOpener = (g, by) => fans?.greeting(g.members, by, false) ?? null;
    c.onCaption = (who, text, sec) => hud.caption(who, text, sec); c.onReplies = (r) => hud.replies(r); c.occluded = (ax, az, bx, bz) => !schefller?.inside && set.ray(ax, az, bx, bz, blocksView) < 1;
    // the impostors carry no lighting of their own: the day's light, and after dark the string lights in the yard,
    // the Shed's pendants inside, the street lamps outside (the same levels as the venue's baked night light)
    c.view.light = (x, z, out) => {
      const inside = shedLight(x, z), yard = inVenue(x, z), d = env.daylight;
      // (matched by eye against the bodies side by side, by day and at night: tests/out/onfoot/onfoot-1280x720-crowd-cal-*)
      const lamp = open ? lerp((yard ? 0.66 : 0.2) * night, 0.4 + 0.26 * night, inside) : 0.06 * night;
      const sky = 0.1 + 1.12 * d * (1 - 0.5 * inside);
      return out.setRGB(sky + lamp, sky * 0.98 + lamp * 0.72, sky * 0.95 + lamp * 0.47);
    };
    // the bodies are lit by the sky and (High, Ultra) a few real lights near you; after dark the venue's lamps add the
    // same warm fill as on what you hold (lot57/crowdview.ts withFill)
    c.view.lamp = (x, z, out) => { const k = lampLevel(x, z); return out.setRGB(k, 0.72 * k, 0.45 * k); };
  };
  /** the venue's lamps after dark at (x, z) (local), as a fill on what's lit there that the baked light can't reach
   *  (held items, people): the string lights in the yard, the Shed's pendants, the street lamps outside; less where
   *  the real lights near you (High, Ultra) already add their own */
  const lampLevel = (x: number, z: number) => {
    const yard = inVenue(x, z);
    const lit = lerp((yard ? 0.34 : 0.08) * night, 0.16 + 0.22 * night, shedLight(x, z));
    return (open ? lit : 0.04 * night) * (pointLights.length ? 0.55 : 1);
  };
  wireCrowd(crowd);
  fans = track(() => new LotFans({
    player, hud, doings, crowd: () => crowd, camera, canvas, scene, isChad: choice.character === 'chad', avatar: () => person,
    route: (ax, az, bx, bz) => (grid.clear(ax, az, bx, bz) ? [[ax, az], [bx, bz]] : grid.path(ax, az, bx, bz, 40000)),
    walkable: (x, z) => grid.isFree(x, z), open: () => open, reduced: () => reduced,
    volume: () => (hud.paused ? 0 : patioSound.effectsVolume()), refreshPeople: () => grid.computeFree(set, true, peopleNow()),
  }));
  doings.fanHello = (members, by) => fans?.greeting(members, by, true) ?? null;
  doings.fanBusy = () => !!fans?.club.busy;
  embed?.onDispose(() => { fans?.button.dispose(); fans?.sound.dispose(); });
  // Ultra: the first of each group up close (lot57/npcs.ts buildCloseUps), built now rather than mid-play
  let closeUpsPending = false;
  const wantCloseUps = (qq: Quality) => {
    if (qq !== 'ultra' || crowd.groups.slice(0, 2).every((g) => g.members[0]?.closeUp) || closeUpsPending) return;
    closeUpsPending = true;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (embed?.dead) return; crowd.buildCloseUps(); closeUpsPending = false; }));
  };
  await turn();
  if (quality === 'ultra') await run(crowd.closeUps(), turn);
  await turn();
  const stateMeshes = (prefix: string) => world.children.filter((o) => o.name.startsWith(prefix));
  const lastCall = new LastCall(player, venue.closedOnly, inVenue);
  const setAccess = (unlocked:boolean) => {
    for (const o of stateMeshes('when-open')) o.visible = unlocked;
    for (const o of stateMeshes('when-closed')) o.visible = !unlocked;
    for (const c of venue.closedOnly) c.on = !unlocked;
    for (const c of venue.openOnly) c.on = unlocked;
  };
  const place = hud.root.querySelector<HTMLElement>('#place b')!;
  const crowdChip = hud.root.querySelector<HTMLElement>('#crowd')!;
  let lastPlace = '';
  const updatePlace = (clockChanged = false) => {
    const atHouse = player.x >= 63 && player.z > -48 && player.z < 15;
    const label = atHouse ? whereIs(player.x, player.z) : '';
    if (!clockChanged && label === lastPlace) return;
    lastPlace = label;
    place.textContent = (atHouse ? HOUSE_NAME : LOT57_NAME).toUpperCase();
    crowdChip.hidden = atHouse;
    const all = allHours();
    hud.setPlace(C.fmtClock(clock), atHouse ? label[0].toUpperCase() + label.slice(1) :
      all ? 'Open' : open && embed?.round && !C.isOpen(clock.day, clock.hour) ? 'Open late' : open ? 'Open till ' + C.closesAt(clock.day, clock.hour) : 'Closed · opens ' + C.opensAt(clock.day, clock.hour), all, atHouse && label !== 'studio');
  };
  /** (owner, 2026-12-28: the fast day and night) while the clock runs, and for any hour the drive itself is held at, the place is
   *  open: nothing closes on you every few minutes. An hour a test sets on foot has the fictional hours, as before */
  const allHours = () => live || (!!embed && driveSky !== undefined);
  /** everything after dark but the sky: the signs, the strings, the lamps, the glow, at `night` */
  const lightAt = () => {
    lampsAt = night;
    setNight(mats, night, open); parkedLampsAt(night); stepLight('lot', !!env.film, night, quality === 'ultra');
    nightCity.light(env);
    glazing.emissiveIntensity = 0.05 + 1.25 * night;
    house.sign.material.emissiveIntensity = 0.08 + 0.47 * night;
    tuneBloom();
  };
  let lampsAt = -1, clockWas = -1;
  /** the running clock, once a frame with the sky at its hour: the lamps come up and go down with it (a quarter of a hundredth at a
   *  time), and each half hour of it the guests the hour calls for, who walk in and out */
  const followClock = () => {
    const n = Math.pow(1 - env.daylight, 0.75);
    if (n !== night && (Math.abs(n - lampsAt) > 0.0025 || n === 0 || n === 1)) { night = n; lightAt(); }
    const half = Math.floor(clock.hour * 2); if (half === clockWas) return;
    clockWas = half;
    share = C.runningShare(clock.hour); level = C.levelOfShare(share);
    crowd.setCrowd(open, share, night > 0.5, 12, false); hud.setCrowd(level);
  };
  const applyClock = (firstTime = false, settle = true) => finish(clockSteps(firstTime, settle));
  function* clockSteps(firstTime: boolean, settle: boolean) {
    if (live) clock = C.liveClock();
    simDate = live ? gameNow() : C.anaheimDate(clock.day, clock.hour);
    const wasOpen = open;
    // (a Cops & Robbers round's stash is in the yard, so the place stays open late for one: the evening's lights and
    // guests under tonight's sky. Out of a round the hours are the hours)
    const all = allHours(), late = live || (all || !!embed?.round) && !C.isOpen(clock.day, clock.hour), hrs = late ? C.lastOpen(clock.day, clock.hour) : clock;
    open = all || C.isOpen(hrs.day, hrs.hour); share = all ? C.runningShare(clock.hour) : C.crowdShare(hrs.day, hrs.hour); level = all ? C.levelOfShare(share) : C.crowdLevel(hrs.day, hrs.hour);
    // (open or closed changed: a toast that said it was closed is out of date, so it goes; a new one may follow below)
    if (!firstTime && open !== wasOpen) hud.clearToast(/closed|opens/i);
    yield;
    env.setVenueTime(simDate, driveSky);
    yield;
    night = Math.pow(1 - env.daylight, 0.75);
    lightAt();
    const closing = lastCall.closing(wasOpen, open);
    setAccess(open || lastCall.active);
    // the simulated crowd: the parties the hour calls for (settled at once when the clock is set, arriving and leaving
    // over the minutes on the live clock), the staff, the walkers; nobody inside when it's closed
    if (!open) { doings.cancelAll(); fans?.cancel(); }
    yield;
    crowd.setCrowd(open, share, night > 0.5, all ? 12 : hrs.hour, settle);      // (all hours: the two on the pavement too, who came and went by it)
    yield;
    mats.readerTex.draw(late ? 'OPEN LATE' : open ? `OPEN TILL ${C.closesAt(clock.day, clock.hour)}` : 'CLOSED', open ? 'Taproom · Yard · Trucks' : `Opens ${C.opensAt(clock.day, clock.hour)}`, open);
    // parked cars: a few overnight, more as the simulated crowd grows (seeded by the day and hour)
    // (the running clock: one evening's cars, the same all day; they changed places with the hour, now every minute and a half)
    parkedFill = all ? [0.8, 620] : [open ? clamp(0.12 + share * 0.92, 0, 0.96) : 0.05, clock.day * 100 + Math.floor(clock.hour)];
    parked.fill(...parkedFill);
    parked.update(player.x, player.z, true);
    dynamic = [...venue.closedOnly, ...venue.openOnly, schefllerDoor];
    yield;
    refreshDynamic();
    if (firstTime && embed?.round && Math.hypot(player.x + 5, player.z - 13) > 3) crowd.gateArrival();
    yield;
    updatePlace(true);
    hud.setCrowd(level);
    if (closing) {
      const path = lastCall.walk(lot.door.x, lot.door.z, inVenue(player.x,player.z) && player.indoors ? backWalk : undefined);
      showPath(path);
      followWalk = !reduced;
      hud.toast(`Last call · ${LOT57_NAME} is closed · ${path ? 'Walking to your car' : 'Leave through the lot gate'}`, 5);
    } else if ((open || firstTime) && player.clearance(player.x, player.z) < RADIUS - 0.02 && !player.seat) {
      player.place(player.x, player.z); player.rescues++;
    }
  }
  await run(clockSteps(true, true), turn);
  await turn();

  // ------------------------------------------------------------------------------------------ rendering
  const pointLights: THREE.PointLight[] = [];
  // (and a light under each truck's awning, so the cook at the window is lit for you, as the baked light lights the truck)
  const lightCandidates = [...house.spots.map(s => ({ ...s, k: 1, inside: false })), ...venue.lightSpots.map((s) => ({ ...s, c: 0xffb56a, k: 0.9, inside: false })), ...venue.heaters.map((h) => ({ x: h.x, y: h.y, z: h.z, i: 6, c: 0xff8a40, k: 0.6, inside: false })),
    ...venue.counters.filter((c) => c.id !== 'bar').map((c) => ({ x: c.x - 0.25, y: 2.7, z: (c.z0 + c.z1) / 2, i: 8, c: 0xffd2a0, k: 1.0, inside: false })),
    ...venue.insideLights.map((s) => ({ ...s, c: 0xffc58a, k: 0.8, inside: true }))];
  const applyQuality = (qq: Quality, rebuildPeople: boolean) => {
    const P = PRESET[qq];
    quality = qq; setLotNeonLook(lotNeon, qq === 'low');
    const mobileUltra = walkingPhone() && qq === 'ultra';
    const { shadowLimit } = venueBuffers('lot57', walkingPhone(), innerWidth, innerHeight, 2, walkingLean());
    env.setQuality(Math.min(shadowLimit, P.shadows), camera.far);
    // (2026-12-28) out of the drive on High or Ultra: the drive's own film sky, light and haze here too (Environment.setFilm)
    env.setFilm(!!driveSky && qq !== 'low'); stepLight('lot', !!env.film, night, qq === 'ultra');
    const densePhone = mobileUltra && devicePixelRatio > 1;   // (a dense phone's sun shadow covers 72 m, not 88: sharper at the memory fix's 2048)
    if (mobileUltra) {
      const half = densePhone ? 36 : 44;
      const sc = env.sun.shadow.camera;
      sc.left = sc.bottom = -half; sc.right = sc.top = half;
      sc.updateProjectionMatrix();
    }
    renderer.shadowMap.enabled = P.shadows > 0;
    world.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.userData.cast === undefined) m.userData.cast = m.castShadow; if (m.isMesh) m.castShadow = P.shadows > 0 && !!m.userData.cast && (qq === 'ultra' || !m.name.endsWith('venue-plants')); });
    const pr = venueRatio('lot57', quality, walkingPhone(), innerWidth, innerHeight, clamp((devicePixelRatio || 1) * P.scale, 0.5, P.maxPR), walkingLean());
    buffer.resize(innerWidth, innerHeight, pr);
    // a few real lights near you on High and Ultra (the yard's strings and heaters), so your driver is lit by them
    while (pointLights.length > P.lights) { const l = pointLights.pop()!; scene.remove(l); l.dispose(); }
    while (pointLights.length < P.lights) { const l = new THREE.PointLight(0xffb56a, 0, 15, 2); l.castShadow = false; scene.add(l); pointLights.push(l); }
    crowd.ultra = qq === 'ultra'; crowd.view.setTier(tier(qq)); items.setQuality(tier(qq));
    if (rebuildPeople) {
      // the regulars and staff from the other set of people (a few seconds: say so first)
      doings.cancelAll(); fans?.cancel();
      scene.remove(crowd.root); crowd.dispose();
      // (no progress callback: the build runs straight through, so the new crowd is in place before the next frame)
      void makeCrowd(qq).then((c) => { if (embed?.dead) return; crowd = c; crowd.setCrowd(open, share, night > 0.5, allHours() ? 12 : clock.hour, true); if (qq === 'ultra') crowd.buildCloseUps(); refreshDynamic(); });
      buildAvatar(qq); player.person = person;
      for (const o of [...world.children]) if (o.name === 'trees') world.remove(o);
      plantTrees(world, trees, qq);
    }
    avatarKey = -1;
    wantCloseUps(qq);
    if (wantsLod0(qq) && !lod0Ready && !lod0Pending) {
      // the close-up body isn't built yet (you came from Low): let a frame paint, then build it
      lod0Pending = true;
      requestAnimationFrame(() => requestAnimationFrame(() => { if (embed?.dead) return; buildLod0(); lod0Pending = false; }));
    }
    // detail tiers: 'lo-' meshes on Low and High, 'ultra-' meshes on Ultra (venue.ts); Ultra's normal maps
    // ('phone-' on Low only, 'high-' on High only, 'hq-' on High and Ultra: the trees' densities, trees.ts)
    for (const m of worldMeshes) {
      const n = m.name;
      if (n.startsWith('ultra-')) m.visible = qq === 'ultra'; else if (n.startsWith('lo-')) m.visible = qq !== 'ultra';
      else if (n.startsWith('phone-')) m.visible = qq === 'low'; else if (n.startsWith('high-')) m.visible = qq === 'hd';
      else if (n.startsWith('hq-')) m.visible = qq !== 'low';
    }
    schefller?.setQuality();
    for (const { mesh, low } of detailRanges) mesh.geometry.setDrawRange(0, qq === 'low' ? low : Infinity);
    setUltraMaps(mats, qq !== 'low', qq === 'ultra');
    // the cheaper bulbs and wheels, and fewer detailed parked cars, on Low
    bulbs.geometry = qq === 'low' ? bulbGeoLow : bulbGeoHigh;
    tyres.geometry = wheelGeo(qq).tyre; rims.geometry = wheelGeo(qq).rim;
    if (parked.quality !== carQuality(qq) || parked.farDetail !== (qq === 'ultra')) {
      // the same cars in the same stalls (same seed), built from the other set of models
      world.remove(parked.group); parked.dispose();
      parked = new ParkedCars(lot.stalls, carQuality(qq), nearCars(qq), qq === 'ultra', arrival); parked.extra = rival; world.add(parked.group);
      parked.fill(...parkedFill); refreshDynamic();
    }
    parked.near = nearCars(qq); parked.nearDist = qq === 'low' ? 45 : Infinity; parked.update(player.x, player.z, true);
    hud.setQuality(qq);
    look.apply(qq, pr, densePhone);
    if (!embed?.crossing || embed.crossing.presented) compileVenue(renderer, scene, camera);   // (unseen: warmLot compiles it, a few programs at a time)
  };
  // The actual garage material, house sign and placed prints must be in
  // the same shader sweep as the rest of the walk, before the first draw.
  await gallery.ready;
  if (embed?.dead) return;
  if (gallery.display.visible) arrivalMaps.push(house.sign.material.map, ...gallery.maps());
  await run(paintLater(() => setUltraMaps(mats, quality !== 'low', quality === 'ultra'))[1], turn);
  await turn();
  applyQuality(quality, false);
  await turn();
  const onResize = () => {
    const P = PRESET[quality], pr = venueRatio('lot57', quality, walkingPhone(), innerWidth, innerHeight, clamp((devicePixelRatio || 1) * P.scale, 0.5, P.maxPR), walkingLean());
    buffer.resize(innerWidth, innerHeight, pr);
    look.resize(pr);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  };
  addEventListener('resize', onResize);
  // the sun's lens flare: hidden by the Shed, the buildings and the trucks (a cheap test on the 2D colliders)
  const HEIGHT: Record<string, number> = { wall: 9.6, building: 9, truck: 3.6, sign: 6.5, tank: 5.5, door: 4.2, car: 1.4 };
  // (each candidate is tested once against the ray, into a scratch list: no allocation while the sun is on screen)
  const flareNear: Collider[] = [];
  env.setFlareOccluders([], [], (o, d) => {
    const flat = Math.hypot(d.x, d.z); if (flat < 1e-3) return false;
    const L = 80, bx = o.x + (d.x / flat) * L, bz = o.z + (d.z / flat) * L;
    const near = set.query(Math.min(o.x, bx) - 1, Math.min(o.z, bz) - 1, Math.max(o.x, bx) + 1, Math.max(o.z, bz) + 1, flareNear);
    for (let i = 0; i < near.length; i++) {
      const c = near[i], h = HEIGHT[c.tag]; if (!h || !c.on) continue;
      const t = rayHit(c, o.x, o.z, bx, bz);
      if (t < 1 && o.y + (d.y / flat) * t * L < h) return true;
    }
    return false;
  });

  // Cops & Robbers' stash (the game passes it during a round, Lot 57 only): a gold bag on the ground with a tall gold
  // beam over it, so it reads from the car. Two draw calls, no shadow, nothing outside a round.
  const stash = embed?.stash ? (() => {
    const at = embed.stash!, [sx, sz] = toLocal(at.x, at.z);
    const g = new THREE.Group(); g.name = 'tag-stash'; g.position.set(sx, grid.height(sx, sz), sz);
    const bag = cashBag(); bag.name = 'tag-stash-bag'; bag.scale.setScalar(1.2); bag.rotation.y = -Math.PI / 2;
    // (a soft column of light, 2026-12-22: fades up its height and to nothing at its edges; the flat tint read as a slab)
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 7, 24, 1, true).translate(0, 3.5, 0),
      new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
        vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vH; void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = - p.xyz; vH = position.y / 7.0; gl_Position = projectionMatrix * p; }',
        fragmentShader: 'varying vec3 vN; varying vec3 vV; varying float vH; void main() { float f = abs( dot( normalize( vN.xz ), normalize( vV.xz ) ) ); float a = 0.42 * f * f * f * pow( max( 1.0 - vH, 0.0 ), 1.4 ); gl_FragColor = vec4( 1.0, 0.62, 0.12, a );\n#include <colorspace_fragment>\n}' }));
    beam.name = 'tag-stash-beam'; beam.renderOrder = 5;
    for (const m of [bag, beam]) { m.castShadow = m.receiveShadow = false; m.userData.retroSkip = true; }
    g.add(bag, beam); scene.add(g);
    let t = 0;
    return { x: sx, z: sz, group: g, tick(dt: number) {
      t += dt; g.visible = at.live();
      bag.material.emissiveIntensity = 0.45 + night * 0.28 + (reduced ? 0 : Math.sin(t * 3) * 0.1);
    } };
  })() : null;

  // Cops & Robbers on foot (lot57/tagChase.ts): the mitt, the computer driver, the paint. First person for the round.
  const lotSoft: { x: number; z: number; r: number }[] = [];
  const chase = embed?.round && rival ? new TagChase({
    round: embed.round, scene, camera, player, set, grid, car: rival, overlay: canvas.parentElement!, sleeve: personOpts.outfit[0]?.color ?? 0x2b3440,
    people: (out) => { crowd.soft(out); if (visitors) { visitors.soft(lotSoft, 0); for (let i = 0; i < lotSoft.length; i++) out.push(lotSoft[i]); } return out.length; },
    bus: () => patioSound.bus, reduced: () => reduced, night: () => night,
  }) : null;
  const inRound = () => !!embed?.round?.live();
  if (chase) player.view = 'first';

  // ------------------------------------------------------------------------------------------ input, HUD, actions
  const input = track(() => new Input(canvas, { stick: hud.stick, knob: hud.knob, car: hud.car }));
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 12).rotateX(-Math.PI / 2), mats.dots, 200);
  dots.count = 0; dots.renderOrder = 6; dots.name = 'path-dots'; dots.frustumCulled = false; scene.add(dots);
  const showPath = (p: P2[] | null) => {
    dots.count = 0;
    if (!p) return;
    const m = new THREE.Matrix4();
    for (let i = 1; i < p.length && dots.count < 200; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], L = Math.hypot(bx - ax, bz - az);
      for (let t = i === 1 ? 0.8 : 0; t < L && dots.count < 200; t += 0.8) { const x = ax + ((bx - ax) * t) / L, z = az + ((bz - az) * t) / L; m.makeTranslation(x, player.ground(x, z) + 0.06, z); dots.setMatrixAt(dots.count++, m); }
    }
    dots.instanceMatrix.needsUpdate = true;
  };
  /** what the action buttons offer here (lot57/doings.ts: Pick up, Leave, Stand, Drive, Order, Join, Sit) */
  let editor: (() => void) | undefined;
  let studioWalk: Player['path'] = null;
  const onlyDrive: [ActLabel | HouseAct | null, ActLabel | HouseAct | null] = [null, null];
  const available = (): [ActLabel | HouseAct | null, ActLabel | HouseAct | null] => {
    if (schefller?.inside) return schefller.actions() ?? onlyDrive;
    if (!inRound()) { const s = schefller?.actions(); if (s) return s; }
    const av = doings.available();
    if (inRound() && !player.seat) {
      onlyDrive[0] = av[0] === 'Drive' || av[1] === 'Drive' ? 'Drive' : null;   // (in a round: the way back to your car, nothing else)
      return onlyDrive;
    }
    if (!editor && !hud.orderOpen && !player.seat && !doings.joined && !doings.pending) {
      const room = roomAt(player.x, player.z);
      if (room) av[0] = 'Decorate';
      else if (!player.path && offerStudio(player.x, player.z)) {
        if (!av[0]) av[0] = 'Studio';
        else if (av[0] === 'Drive' && !av[1]) av[1] = 'Studio';
      }
    }
    return av;
  };
  const closeEditor = () => {
    editor?.(); editor = undefined;
    input.enabled = !hud.paused && !hud.orderOpen;
    if (!embed?.dead) canvas.focus();
  };
  const doAction = (which: 1 | 2): string | null => {
    if (editor) return null;
    const a = available()[which - 1];
    if (schefller?.inside) return schefller.act(a);
    if (a === 'Drive' && embed?.onDrive) { embed.onDrive(); return 'drive'; }
    if (a === 'Studio') {
      const path = tapGo(...DEST.studio, null);
      studioWalk = player.path; followWalk = !reduced;
      return path ? 'studio' : null;
    }
    if (a === 'Decorate') {
      const room = roomAt(player.x, player.z);
      if (!room) return null;
      player.path = null; showPath(null);
      input.releaseControls();
      input.enabled = false;
      editor = mountStudio(canvas.parentElement!, gallery.book, closeEditor, room, quality === 'low');
      return 'decorate';
    }
    return doings.act(a as ActLabel | null);
  };
  // From the hall, walk out through the double doors, along the pavers and through the lot gate.
  // A second tap only skips this walk. Tapping elsewhere or taking the stick gives up the route.
  const backWalk: P2[] = [
    [PLAN.shed.x1 - 1, PLAN.backDoor.z], [PLAN.shed.x1 + 2.5, PLAN.backDoor.z],
    [PLAN.shed.x1 + 2.5, 4], [-5, 4], [-5, PLAN.southFence.z],
  ];
  const returning = () => player.path && player.pathGoal?.spot === 'car';
  let followWalk = false;
  // During a chase the route button runs the whole distance even on a repeat tap or a hold.
  // Collecting the stash turns the guided run back to the driver's door. Steering always takes over.
  const runGoal = () => embed?.round?.splash.bag.on ? 'Bag' : embed?.stash?.live() ? 'Stash' : 'Car';
  const carLabel = hud.car.getAttribute('aria-label');
  const updateRun = () => {
    const goal = inRound() ? runGoal() : undefined;
    hud.car.toggleAttribute('data-running', !!goal && !!player.path && !!player.pathGoal?.spot);
    if (goal === hud.car.dataset.run) return;
    if (goal) hud.car.dataset.run = goal; else delete hud.car.dataset.run;
    hud.car.lastChild!.textContent = goal ?? 'Car';
    hud.car.setAttribute('aria-label', goal ? 'Run to ' + (goal === 'Car' ? 'your car' : 'the ' + goal.toLowerCase()) : carLabel ?? 'Car');
    player.tapPace = goal ? JOG : WALK;
  };
  if (chase) updateRun();
  const runTo = () => {
    if (!embed?.round?.out()) return null;
    const goal = runGoal(), bag = embed.round.splash.bag;
    const at = goal === 'Bag' ? { x: bag.x - ORIGIN.x, z: bag.z - ORIGIN.z } : goal === 'Stash' ? stash! : lot.door;
    return tapGo(at.x, at.z, { spot: goal.toLowerCase() });
  };
  const walkToCar = (skip: boolean) => {
    if (inRound()) { followWalk = !reduced; return !!runTo(); }
    if (doings.joined || doings.pending) doings.leave();
    if (!skip && schefller?.house.toCar()) { showPath(null); hud.toast('Walking to your car · hold Car to skip', 3); return true; }
    if (skip || returning()) {
      schefller?.house.toStreet();
      player.place(lot.door.x, lot.door.z); player.yaw = Math.PI;
      showPath(null); hud.clearToast(/to skip/i);
      return true;
    }
    const via = inVenue(player.x, player.z) && player.indoors && open ? backWalk : undefined;
    const p = player.goTo(lot.door.x, lot.door.z, { spot: 'car' }, via);
    followWalk = !reduced;
    showPath(p);
    if (!p) hud.toast('No way through to your car from here.');
    else if (returning()) hud.toast('Walking to your car · tap Car again to skip', 3);
    return !!p;
  };
  schefller = new Schefller({
    scene, camera, renderer, player, hud, door: schefllerDoor, refresh: () => refreshDynamic(), meshes: worldMeshes, quality: () => quality, people: () => PRESET[quality].people,
    reduced: () => reduced, paused: () => hud.paused, volume: () => patioSound.effectsVolume(), hour: () => clock.hour, daylight: () => env.daylight, avatar: () => person, hemi: env.hemi, sun: env.sun, toCar: () => { walkToCar(false); }, round: inRound, wear: (o) => look.wear(o),
    roof: makeRoof({ scene, mats, quality: () => quality, sun: env.sun, hemi: env.hemi, clock: () => (live ? C.showClock() : clock), key: () => roofKey(ownsUltra), warm: (list) => schefller!.warmAll(list),
      bar: { hud, player, dark: () => night, people: () => PRESET[quality].people, make: (id) => { const o = items.make(id, 'served'); look.wear(o); return o; }, hold: (id) => { doings.hold(id); if (doings.held) { look.wear(doings.held.fp); look.wear(doings.held.tp); } }, input: (on) => { input.enabled = on; } } }),
  });
  embed?.onDispose(() => schefller?.dispose());
  const setView = (v?: View) => { if (inRound()) v = 'first'; player.view = v ?? (player.view === 'first' ? 'third' : 'first'); hud.setView(player.view); return player.view; };
  hud.setView(player.view); hud.setMotion(reduced);
  hud.onAct = (w) => { doAction(w); if (!editor) canvas.focus(); };
  hud.onView = (v) => setView(v);
  { const b = document.querySelector<HTMLButtonElement>('#segQ [data-q="ultra"]'); if (b && !ultraEntitlement().unlocked) { b.textContent = 'Ultra · locked'; b.dataset.locked = '1'; b.setAttribute('aria-disabled', 'true'); } }
  hud.onQuality = (qq) => { if (qq === 'ultra' && !ultraEntitlement().unlocked) { hud.toast(ULTRA_LOCKED, 4); return; } if (qq !== quality) { const rebuild = PRESET[qq].people !== PRESET[quality].people; applyQuality(qq, rebuild); } };
  hud.onMotion = (rm) => { reduced = rm; player.reducedMotion = rm; calmCloth(rm); nightCity.still(rm); hud.setMotion(rm); };
  hud.onPause = (on) => { input.enabled = !on && !hud.orderOpen; };
  inputRef = input;
  const ray = new THREE.Raycaster();
  // what a tap's ray can land on: the visible, opaque world, but not the trees' crowns and limbs (a tap through the
  // leaves goes to the ground beyond them)
  const tapMeshes = () => worldMeshes.filter((m) => m.visible && !(m.material as THREE.Material).transparent && !/-(leaves|bark)$/.test(m.name));
  /**
   * A tap on the screen: a seat walks you there and sits you down; a person walks you up to their group (or, staff,
   * to their counter); the bar or a truck's window walks you there and opens the order sheet; anywhere else on the
   * ground walks you there. Only what you can see counts: a seat or a person behind a wall is farther along the ray
   * than the wall it hits first, so the tap goes to the wall's foot instead (nothing is done through a wall).
   */
  let lastTap: { kind: 'seat' | 'group' | 'counter' | 'ground' | 'none'; id: string | number | null } = { kind: 'none', id: null };
  const counterAt = (p: THREE.Vector3) => venue.counters.find((cs) => Math.abs(p.x - cs.x) < 0.9 && p.z > cs.z0 - 0.2 && p.z < cs.z1 + (cs.id === 'bar' ? 0.2 : 1.3) && p.y > 0.6 && p.y < 3.2) ?? null;
  const walkToCounter = (cs: (typeof venue.counters)[number]) => {
    lastTap = { kind: 'counter', id: cs.id };
    if (doings.inRange(cs)) { doings.startOrder(cs); return [[player.x, player.z]] as P2[]; }
    const z = clamp(player.z, cs.z0 + 0.3, cs.z1 - 0.3);
    return tapGo(cs.x + cs.side * 1.1, z, { counter: cs.id });
  };
  const tapScreen = (sx: number, sy: number) => {
    const ndc = new THREE.Vector2((sx / canvas.clientWidth) * 2 - 1, -(sy / canvas.clientHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const o = ray.ray.origin, d = ray.ray.direction, v = new THREE.Vector3();
    const hits = ray.intersectObjects(tapMeshes(), false), h = hits[0], tWorld = h ? h.distance : Infinity;
    if (inRound() && stash?.group.visible && (ray.intersectObject(stash.group, true)[0]?.distance ?? Infinity) < tWorld + 0.25) {
      followWalk = !reduced; return runTo();
    }
    const inside = schefller?.tap(ray, tWorld);
    if (inside !== undefined) { lastTap = { kind: 'ground', id: null }; showPath(inside); hud.fadeHint(); return inside; }
    // a seat the tap lands on (the ray's first hit is on or right by it) or passes very close to, no farther than
    // what the ray hits first (its own stool or bench, at most)
    let seat: Seat | null = null, sd = 0.45, st = Infinity;
    for (const s of venue.seats) {
      if (crowd.taken.has(s.id) || inRound()) continue;
      v.set(s.x - o.x, s.y + 0.15 - o.y, s.z - o.z); const t = v.dot(d); if (t < 0.3 || t > 40 || t > tWorld + 0.45) continue;
      const dist = v.addScaledVector(d, -t).length(), k = 1 + t * 0.02;
      const onIt = h ? Math.hypot(h.point.x - s.x, h.point.y - s.y - 0.15, h.point.z - s.z) < 0.7 : false;
      if (dist < sd * k && (onIt || dist < 0.3 * k)) { sd = dist; seat = s; st = t; }
    }
    // a person, also in front of the first hit
    const who = crowd.hit(ray.ray, Math.min(tWorld + 0.2, 60));
    if (who && !inRound() && (!seat || who.t < st)) {
      const g = who.npc.group;
      if (g && !g.seated && g.ready) {
        lastTap = { kind: 'group', id: g.id };
        const a = Math.atan2(player.x - g.cx, player.z - g.cz), r = g.r + 0.8;
        return tapGo(g.cx + Math.sin(a) * r, g.cz + Math.cos(a) * r, null, true);
      }
      const cs = venue.counters[crowd.staff.indexOf(who.npc)];
      if (cs) return walkToCounter(cs);
      // anyone else (a seated guest, the host, the busser, a walker): walk up beside them
      const n = who.npc, a = Math.atan2(player.x - n.x, player.z - n.z);
      lastTap = { kind: 'ground', id: null };
      return tapGo(n.x + Math.sin(a) * 1.0, n.z + Math.cos(a) * 1.0, null);
    }
    if (seat) { lastTap = { kind: 'seat', id: seat.id }; return tapGo(seat.ax, seat.az, { seat }); }
    // the bar or a truck's window
    if (h) { const cs = counterAt(h.point); if (cs && open && !inRound()) return walkToCounter(cs); }
    // the ground, or the foot of whatever wall the ray hits first
    let gx: number, gz: number;
    if (h && h.face && h.face.normal.y < 0.6) { const back = h.point.clone().addScaledVector(d, -0.5); gx = back.x; gz = back.z; }
    else if (h) { gx = h.point.x; gz = h.point.z; }
    else { if (d.y >= -1e-3) return null; const t = (0.0 - o.y) / d.y; gx = o.x + d.x * t; gz = o.z + d.z * t; }
    lastTap = { kind: 'ground', id: null };
    return tapGo(gx, gz, null);
  };
  const tapGo = (x: number, z: number, goal: Goal | null, keep = false) => {
    if (!keep && (doings.joined || doings.pending)) doings.leave();
    const p = player.goTo(x, z, goal);
    showPath(p);
    if (!p) hud.toast("Can't get there from here.", 2);
    hud.fadeHint();
    return p;
  };

  // ------------------------------------------------------------------------------------------ the loop
  let frames = 0, simMs = 0, crowdMs = 0, frameMs = 0, lastT = performance.now(), acc = 0, edgeT = 0, hintT = 6, kerbT = 0;
  const stats = { calls: 0, tris: 0 };
  const firstVisit = (() => { try { return !localStorage.getItem('lot57.seen'); } catch { return true; } })();
  if ((!firstVisit && !q.has('hint')) || q.get('hint') === '0') hud.hint(false);
  // the hint speaks to what you hold: thumbs on a touch screen, keys and a mouse on a desktop
  if (!coarse) { const el = document.getElementById('hint'); if (el) el.textContent = 'W A S D to walk · drag to look · click to go · E to act'; }
  try { localStorage.setItem('lot57.seen', '1'); } catch { /* a convenience */ }
  const _eye = new THREE.Vector3(), _follow = new THREE.Vector3();
  const shownAct: [string | null, string | null] = [null, null];
  hud.setActions(null, null);
  // Share the same small pool of lights across a doorway. Through the threshold a fixture
  // on either side can contribute. Farther in, only the room's own lights count.
  const rankIdx: number[] = [], rankD: number[] = [];
  let rankX = Infinity, rankZ = Infinity, rankIn = -1, rankK = -1;
  const rankLights = (ex: number, ez: number, inside: number) => {
    const k = pointLights.length;
    if (Math.hypot(ex - rankX, ez - rankZ) < 1 && inside === rankIn && k === rankK) return;
    rankX = ex; rankZ = ez; rankIn = inside; rankK = k; rankIdx.length = 0; rankD.length = 0;
    for (let i = 0; i < lightCandidates.length && k > 0; i++) {
      const c = lightCandidates[i], weight = c.inside ? inside : 1 - inside;
      if (!weight) continue;
      const d = Math.hypot(c.x - ex, c.z - ez) + 10 * (1 - weight);
      let j = rankIdx.length;
      if (j === k) { if (d >= rankD[k - 1]) continue; j = k - 1; } else { rankIdx.push(0); rankD.push(0); }
      while (j > 0 && rankD[j - 1] > d) { rankIdx[j] = rankIdx[j - 1]; rankD[j] = rankD[j - 1]; j--; }
      rankIdx[j] = i; rankD[j] = d;
    }
  };
  let padHeld = false, stillAt = false;
  let fixedCam: { p: THREE.Vector3; t: THREE.Vector3 } | null = null;
  const camQ = q.get('cam')?.split(',').map(Number);
  if (camQ && camQ.length === 6) { const [a, b] = [toLocal(camQ[0], camQ[2]), toLocal(camQ[3], camQ[5])]; fixedCam = { p: new THREE.Vector3(a[0], camQ[1], a[1]), t: new THREE.Vector3(b[0], camQ[4], b[1]) }; }

  const simStep = (stick: { x: number; y: number; run: boolean }) => {
    player.step(stick);
    schefller?.step(Math.hypot(stick.x, stick.y) > 0.15);
    if (lastCall.left()) { setAccess(false); refreshDynamic(); }
    const guided = chase && inRound() && player.path && player.pathGoal?.spot;
    if (guided === 'stash' && embed!.round!.splash.rules.stashTaken) runTo();
    if (followWalk && !reduced && (guided || returning() || lastCall.guiding || (!!studioWalk && studioWalk === player.path)) && player.speed > 0.2) {
      let heading = Math.atan2(player.vx, player.vz);
      // On the guided run back, glance across the aisle at the other runner.
      // Turn toward the door again in time to board. A drag takes over the view.
      if (guided === 'car' && chase?.bot.here && Math.hypot(player.x - lot.door.x, player.z - lot.door.z) > 8) {
        const dx = chase.bot.x - player.x, dz = chase.bot.z - player.z;
        if (Math.hypot(dx, dz) < 18 && doings.canSee(chase.bot.x, chase.bot.z)) {
          const a = Math.atan2(dx, dz) - heading;
          heading += clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.8, 1.8);
        }
      }
      const d = heading - player.yaw;
      player.look(clamp(4 * Math.atan2(Math.sin(d), Math.cos(d)), -2.1, 2.1) * STEP, guided ? (-0.1 - player.pitch) * 4 * STEP : 0);
    }
  };
  /** the world's own time: the regulars, the staff, the order and the conversation (rendered or not) */
  let dressed = 0;
  const worldStep = (dt: number, cam: THREE.Camera | null) => {
    player.eyePos(crowd.you);
    crowd.update(dt, cam, player, chase?.makeRoom);
    if (crowd.view.stats.lod1Built !== dressed) { dressed = crowd.view.stats.lod1Built; look.wear(crowd.view.root); }   // (a body that has just come: Low's look on it before its first frame, not after)
    doings.tick(dt);
    fans?.tick(dt);
    player.soft = crowd.soft(player.soft);
  };
  /** which level of detail shows, on which layer, and what casts the shadow: only when the view or preset changes */
  const applyAvatar = (third: boolean) => {
    const p = person; if (!p) return;
    const close = third && lod0Ready && wantsLod0(quality), ultra = quality === 'ultra';
    p.setLod(close ? 0 : 1); avatarLod = close ? 0 : 1;
    // (P1d: on Low your driver casts no sun shadow, as the people don't: the phone's triangle budget)
    p.group.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.layers.set(third ? 0 : 1); m.castShadow = quality !== 'low' && (!close || ultra) && !m.userData.noShadow; m.receiveShadow = !m.userData.noShadow && !m.userData.noRecv; } });
    if (close && !ultra && g1) { g1.visible = true; g1.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.layers.set(1); m.castShadow = true; } }); }
  };
  const updateAvatar = (dt: number) => {
    const p = person!; if (!p) return;
    // seated: the builder's sitting pose is for a 0.46 m seat; a bar stool lifts you (feet on the rail)
    p.group.position.set(player.x, player.seat ? Math.max(-0.1, player.seat.y - 0.47) + (player.room ? player.y : 0) : player.y, player.z);
    p.group.rotation.y = player.heading;
    const sp = player.speed;
    p.play(player.seat ? 'sit' : sp > 0.15 ? 'walk' : 'idle');
    // (the animator times its own steps from how the body moves over the ground; the floor is for a seated body's feet)
    p.group.userData.floor = player.ground(player.x, player.z);
    p.group.userData.seatKind = player.seat?.stepOver ? 'stepOver' : player.seat?.kind;
    p.group.userData.previousStep = player.previousStep;
    p.update(dt);
    // holding something: the right hand comes up with it (the shadow shows it in first person too)
    doings.poseAvatar(p, player.heading, player.view === 'third' || !!fixedCam);
    const third = player.view === 'third', key = (third ? 1 : 0) + (lod0Ready ? 2 : 0) + (quality === 'low' ? 0 : quality === 'hd' ? 4 : 8);
    if (key !== avatarKey) { avatarKey = key; applyAvatar(third); }
  };
  // The background gives way to the people: when a frame comes in over the preset's triangle budget, or people near
  // you were drawn as impostors for want of triangles, fewer parked cars get their detailed model (the rest keep the
  // 150-triangle stand-in) from the next frame; they come back slowly once there's plenty of room. (Calls don't
  // change: the cars are instanced.) Ultra has no budget.
  const TRI_BUDGET: Record<Quality, number> = { low: 250000, hd: 700000, ultra: Infinity };
  let carRoomT = 0;
  const makeRoom = () => {
    const B = schefller?.budget()?.[1] ?? TRI_BUDGET[quality]; if (!isFinite(B)) return;
    const perCar = quality === 'low' ? 2600 : 5000;            // a detailed parked car less its stand-in (High: with its shadow)
    const need = Math.max(stats.tris - (B - 1500), crowd.view.stats.starved);
    carRoomT -= 1;
    if (need > 0 && parked.near > 2) { parked.near = Math.max(2, parked.near - Math.ceil(need / perCar)); parked.update(player.x, player.z, true); carRoomT = 90; }
    else if (need <= 0 && carRoomT <= 0 && parked.near < nearCars(quality) && stats.tris < B - 20000 - 3 * perCar) { parked.near++; parked.update(player.x, player.z, true); carRoomT = 30; }
  };
  // The west wall is solid up to its high windows. If the whole view cone
  // hits that wall between its ends, no ray can reach street level outside.
  // Leave the skyline, shadows and all scenery visible through the high glass.
  const paving = [ground, ...worldMeshes.filter(m =>
    /^(roads|sidewalks|markings|landuse-grass|landuse-dirt|lot-asphalt|lot-concrete|lot-markings|lot-mulch|yard-pavers|lawn-turf)$/.test(m.name))];
  const cornerRay = new THREE.Vector3();
  const behindTapWall = () => {
    const { x, y, z } = camera.position, s = PLAN.shed;
    if (y < .1 || y >= 4.8 || x <= s.x0 + .3 || x >= s.x1 - .3 || z <= s.z0 + .3 || z >= s.z1 - .3) return false;
    const tan = Math.tan(camera.fov * Math.PI / 360) / camera.zoom;
    for (let i = 0; i < 4; i++) {
      const v = cornerRay.set((i & 1 ? tan : -tan) * camera.aspect, i & 2 ? tan : -tan, -1).applyQuaternion(camera.quaternion);
      if (v.x >= -.001) return false;
      const hit = z + (s.x0 - x) * v.z / v.x;
      if (hit < s.z0 + .3 || hit > s.z1 - .3) return false;
    }
    return true;
  };
  const render = () => {
    // how the crowd is drawn this frame, inside what the rest of the scene left of the budget last frame
    const tc = performance.now();
    schefller?.before();
    if (!schefller?.blind) crowd.draw(camera, schefller?.share(stats) ?? stats);
    crowdMs += performance.now() - tc;
    renderer.info.reset();
    // All doors share this scene and camera. Give the eye a few steps to adapt to the shaded hall.
    // Environment only rewrites its outdoor exposure when the sky changes, so restore it after drawing.
    const outdoor = renderer.toneMappingExposure;
    renderer.toneMappingExposure = outdoor * (1 + 0.14 * env.daylight * shedLight(camera.position.x, camera.position.z));
    const hidden = behindTapWall();
    if (hidden) for (const mesh of paving) mesh.visible = false;
    try { look.render(); } finally {
      if (hidden) for (const mesh of paving) mesh.visible = true;
      renderer.toneMappingExposure = outdoor;
      schefller?.after();
    }
    stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
    if (!schefller?.inside) env.renderFlare();
    makeRoom();
  };
  // The mounted page has a separate canvas. A driver reset can replace either context first,
  // or just this one. Three replaces its properties cache *after* reinitialising the renderer.
  // Detect that change at frame start too, without a second embedded restore listener.
  let resources = renderer.properties, restores = 0;
  const restore = () => {
    if (resources === renderer.properties || renderer.getContext().isContextLost()) return;
    resources = renderer.properties;
    renderer.info.autoReset = false;
    env.restore();
    env.restoreShadows();
    look.apply(quality, renderer.getPixelRatio(), quality === 'ultra' && walkingPhone() && devicePixelRatio > 1);
    // The distant crowd uses a painted atlas, unlike the CPU-backed venue maps.
    for (const n of crowd.npcs) crowd.view.paint(n);
    crowd.view.finishMips();
    restores++;
  };
  const unregister = o.onContextRestored?.(restore);
  if (!embed) canvas.addEventListener('webglcontextrestored', restore);
  let frozen = false;
  let warmup: ReturnType<typeof warmLot> | null = null;
  const postChain = () => look.composer;   // (frame() has its own `look`: the stick's)
  const flareAhead = () => { if (postChain()) env.compileFlare(); };
  const retroAhead = () => look.warmRetro();
  // (your own body, drawn once unseen: everyone out walking wears its shaders, and the first of them comes by mid-walk)
  const peopleAhead = () => { if (person) schefller?.warm(person.group); };
  const frame = (now: number) => {
    if (embed?.dead || embed?.crossing?.resumeAtDoor()) return;
    requestAnimationFrame(frame);
    if (embed?.crossing && !embed.crossing.canDrawLot(now, !!warmup?.done)) {
      carDoor.prime();   // (before the warm-up's compile: the door's programs too)
      warmup ??= warmLot(renderer, scene, camera, mats, postChain, [flareAhead, retroAhead, peopleAhead], arrivalMaps);
      const drives = embed.rolling();
      if (!embed.crossing.drew(now)) { const sky = !drives && env.skyStep(); warmup.step(drives ? embed.share : embed.crossing.held ? 14 : embed.crossing.door < 1 ? 4 : 12, embed.crossing.held && !sky, drives); }   // (parked and still: a larger slice; the head turn keeps 4 ms; the drive's sky one piece a tick, and the lot's large sheets only after it: both at once were 8 MB more for a moment)
      lastT = now;
      return;
    }
    if (frozen || renderer.getContext().isContextLost()) { lastT = now; return; }
    if (!frames) buffer.activate(onResize);
    if (resources !== renderer.properties) { restore(); lastT = now; }
    const dt = stillAt ? 1e-5 : Math.min(0.1, (now - lastT) / 1000); lastT = now;
    frameBody(dt, now);
  };
  /** how much of the face of whoever you are answering, within 3.2 m, lies under the panel (px): eyes to mouth, 17 cm */
  const lookTip = new LookTip(), spoke = new THREE.Vector3(), eyeScale = () => camera.projectionMatrix.elements[5] * innerHeight / 2;
  const underPanel = () => {
    const n = player.view === 'first' ? doings.answering() : null; if (!n || Math.hypot(n.x - player.x, n.z - player.z) > 3.2) return 0;
    n.p.eyes(spoke); const m = eyeScale() / Math.max(0.3, spoke.distanceTo(camera.position)); spoke.project(camera); if (spoke.z > 1 || Math.abs(spoke.x) * innerWidth / 2 > 180) return 0;
    return Math.max(0, (1 - spoke.y) / 2 * innerHeight + Math.max(8, 0.17 * m) + 6 - hud.panelTop());
  };
  /** one frame after its time step: the world, the camera, the draw (the frame loop, and stepFrames() for the checks
   *  with a fixed step and, if given, a held stick) */
  const frameBody = (dt: number, now: number, stickNow?: { x: number; y: number; run: boolean }) => {
    if (!hud.paused) visitors?.advance(dt, player, parkingCall);
    const tf = performance.now();
    const look = input.poll(dt);
    for (let i = 0; !editor && i < input.actions.length; i++) handleAction(input.actions[i]);
    input.actions.length = 0;
    for (let i = 0; i < input.taps.length; i++) if (!editor && !hud.paused) { if (input.taps[i].mouse && inRound()) { embed!.round!.press(true); embed!.round!.press(false); } else tapScreen(input.taps[i].x, input.taps[i].y); }
    input.taps.length = 0;
    if (inRound() && !input.splashHeld && padHeld) embed!.round!.press(false);
    padHeld = input.splashHeld;
    if (!hud.paused) {
      if (look.dyaw || look.dpitch) followWalk = false;
      player.look(look.dyaw, look.dpitch);
      lookTip.step(player, dt, Math.abs(look.dyaw) + Math.abs(look.dpitch) > 1e-4, player.view === 'first', underPanel(), eyeScale(), !!doings.joined || hud.repliesShown);
      const ts = performance.now();
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 6) { simStep(stickNow ?? input.stick); chase?.step(STEP); acc -= STEP; n++; }
      if (n === 6) acc = 0;
      simMs = performance.now() - ts;
      if (Math.hypot(input.stick.x, input.stick.y) > 0.2 || Math.abs(look.dyaw) > 0.02) { if (hintT > 0 && hud.hintVisible) { hintT = 0; hud.fadeHint(); } }
      if (!player.path) dots.count = 0;
      // toasts at the edge of the hangout area and at kerbs
      edgeT -= dt; kerbT -= dt;
      if (player.lastBlock === 'edge' && edgeT <= 0) { hud.toast("That's as far as you can walk"); edgeT = 4; }
      if (player.lastBlock === 'kerb' && kerbT <= 0) { hud.toast('Cross at a crosswalk'); kerbT = 5; }
      // a tap-to-go walk given up (something moved into the way after the path was planned): say what
      if (player.gaveUp) { hud.toast(`${THING[player.gaveUp.by] ?? 'Something'} is in the way. Stopped here.`, 3.5); player.gaveUp = null; showPath(null); }
    }
    if (hintT > 0) { hintT -= dt; if (hintT <= 0 && hud.hintVisible) hud.fadeHint(); }
    if (live && !hud.paused) { runGameClock(now); const t = gameNow(); clock.day = t.day; clock.hour = t.hour; }
    // (the people's CPU this frame: their talk, walks and animation here, how they're drawn in render())
    crowdMs = 0;
    if (!hud.paused) { const tw = performance.now(); worldStep(dt, camera); crowdMs = performance.now() - tw; }
    updateAvatar(dt);
    schefller?.frame(dt);
    stash?.tick(dt);
    if (chase) updateRun();
    parked.update(player.x, player.z);
    // the camera
    const fov = innerHeight > innerWidth ? 78 : 62;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    let hideAvatar = player.view === 'first';
    if (fixedCam) { camera.position.copy(fixedCam.p); camera.lookAt(fixedCam.t); hideAvatar = false; }
    else { const c = player.camera(camera); hideAvatar = c.hide; if (player.view === 'third' && !c.hide) overRoof(camera, mine.collider); }
    if (!fixedCam && player.view === 'third' && player.x > 95) {
      const r = roomAt(player.x, player.z);
      if (r) camera.position.y = clamp(camera.position.y, player.y + 0.25, r === 'studio' ? 6.55 : r === 'garage' ? 3.38 : 12);
    }
    embed?.crossing?.walk(camera, lot.door, dt);
    showGallery(camera.position.x, camera.position.z);
    glassLight(night > 0.5 || shedLight(camera.position.x, camera.position.z) > 0.5);      // the chat boxes: less light behind them at night and in the Shed
    if (embed?.crossing?.active && insideBody(camera, player.x, player.z)) hideAvatar = true;
    if (embed?.crossing) { STEP_LOOK.k = STEP_U.walk.value = embed.crossing.sky; STEP_LOOK.glare = embed.crossing.active ? embed.crossing.glare : 0; }
    STEP_LOOK.world = env;
    carDoor.update(dt, player.x, player.z, lot.door.x, lot.door.z);
    person?.signature?.(!hideAvatar && player.view === 'third');
    if (person) person.group.visible = true;
    if (person && hideAvatar && player.view === 'third') person.group.visible = false;
    // what you hold, in the corner of the first-person view; and the light on it (the string lights after dark,
    // the Shed's pendants inside), as the venue's baked night light does
    chase?.frame(hud.paused ? 0 : dt, player.view === 'first' && !fixedCam);
    doings.placeFirst(player.view === 'first' && !fixedCam, reduced, dt);
    // (Chad's "Fan Club": his move, the phones, flashes, bubbles and the button, after the animation and the camera)
    fans?.post(dt);
    { const k = lampLevel(player.x, player.z); items.lamp.value.setRGB(1.0 * k, 0.72 * k, 0.45 * k);
      // out of doors the light is the street's; by the lot's neon it is brighter, near white on you, with its cyan round your edge,
      // so dark clothes stand off the dark lot too. Neither goes indoors or up to The Schefller's floors
      const P = PLAN.lot, away = Math.max(P.x0 - player.x, player.x - P.x1, P.z0 - player.z, player.z - P.z1, 0);
      const outside = player.indoors || schefller?.inside || inVenue(player.x, player.z) ? 0 : night, neon = outside * LOT_NEON.level.value * Math.max(0, 1 - away / 8), lot = 0.1 * outside + 0.16 * neon;
      avFill.value.setRGB(Math.max(k, lot), Math.max(0.72 * k, lot * 0.94), Math.max(0.45 * k, lot));
      avRim.value.copy(RIM.value).multiplyScalar(1 - neon); avRim.value.r += 0.16 * neon; avRim.value.g += 0.42 * neon; avRim.value.b += 0.62 * neon;
      if (schefller?.inside) { avFill.value.setRGB(0, 0, 0); avRim.value.setRGB(0, 0, 0); }                 // (its rooms are lit for real)
    }
    // the sky, the sun's shadow box round you, the flare
    env.compactRain = quality !== 'ultra';
    env.update(dt, simDate); if (live && !frames) env.catchUp();
    if (live) followClock();
    // (every frame: the drive writes the same uniforms until the step out)
    LOT_NEON.level.value = lotLevel(env.daylight); LOT_NEON.still.value = reduced ? 1 : 0; LOT_NEON.clock.value = (now / 1000) % 3600; nightCity.update(env, scene, camera, (now / 1000) % 3600, quality === 'low');
    env.follow(_follow.set(player.x, player.y, player.z), camera, now / 1000, dt);
    patioSound.update(camera.position.x, camera.position.z, open, share, night, hud.paused);
    // real lights near you (High and Ultra), only once the strings are lit
    if (pointLights.length) {
      // Strings and heaters light up after dark. The pendants are on throughout opening hours.
      const eye = player.eyePos(_eye), inside = shedLight(player.x, player.z);
      rankLights(eye.x, eye.z, inside);
      for (let i = 0; i < pointLights.length; i++) {
        const l = pointLights[i], ci = rankIdx[i];
        if (ci === undefined) { l.intensity = 0; continue; }
        const c = lightCandidates[ci], d = Math.hypot(c.x - eye.x, c.z - eye.z);
        const lit = ci < house.spots.length ? (house.spots[ci].when === 'night' ? night : 0.52 + 0.48 * night) : !open ? 0 : c.inside ? (0.35 + 0.65 * night) * inside : night * (1 - inside);
        l.position.set(c.x, c.y, c.z); l.color.setHex(c.c); l.intensity = lit * c.k * clamp(c.i / 10, 0.4, 2.5) * 9 * clamp(1.4 - d / 30, 0, 1);
      }
    }
    if (schefller?.inside) schefller.lights(pointLights);
    updatePlace();
    const av = available();
    if (av[0] !== shownAct[0] || av[1] !== shownAct[1]) { shownAct[0] = av[0]; shownAct[1] = av[1]; hud.setActions(av[0], av[1]); }
    hud.tick(dt);
    if (!frames && embed?.crossing) { warmup?.rest(); uploadAhead(renderer, scene, camera); }   // (the first frame after Get out: its maps before its draws, lot-warmup.ts)
    // the sky's light by the car after dark (CabinStep.ts), for this frame's draw only: the page keeps its own from frame to frame
    const sky = env.hemi.intensity;
    if (embed?.crossing && quality !== 'low') env.hemi.intensity *= stepSky(night, embed.crossing.byCar);
    stepLift();
    if (embed?.crossing?.active && quality !== 'low') lightCar(mine.group, 'walk', carLightAt(embed.crossing.progress, night), night, PLACE.lot);   // (StepLight.ts)
    STEP_HOLD.aim('walk', camera);
    render();
    unlightCar();
    env.hemi.intensity = sky;
    if (embed?.crossing) { const c = embed.crossing; if (c.returning && c.active && c.progress === THRESHOLD) { if (quality !== 'low') restComposer(postChain()); STEP_HOLD.take(renderer.domElement, 'drive'); } else STEP_HOLD.shown('walk', dt); }   // (StepHold.ts)
    frameMs = performance.now() - tf;
    if (!frames && renderer.getContext().isContextLost()) return;
    if (warmup) { warmup.finish(); warmup = null; }
    // Keep the title visible until this canvas really has pixels, including with reduced motion.
    if (frames === 0) { loading(1, 'Ready'); doneLoading(reduced); }
    frames++;
    embed?.crossing?.drawn();
  };
  const handleAction = (a: Action) => {
    if (a === 'pause') { hud.pause(!hud.paused); return; }
    if (hud.paused) return;
    if (a === 'splash') { if (inRound()) { embed!.round!.press(true); if (!input.splashHeld) embed!.round!.press(false); } return; }
    if (a === 'act') doAction(1); else if (a === 'act2') doAction(2);
    else if (a === 'view') setView();
    else if (a === 'car') walkToCar(false); else if (a === 'carSkip') walkToCar(true);
    else if (a === 'stand') { if (hud.orderOpen) hud.onOrderClose(); else if (doings.joined || doings.pending) doings.leave(); else if (player.seat) player.stand(true); }
  };

  // ------------------------------------------------------------------------------------------ test hooks
  const G = (lx: number, lz: number) => { const [x, z] = toGame(lx, lz); return { x: +x.toFixed(3), z: +z.toFixed(3) }; };
  const L = (gx: number, gz: number) => toLocal(gx, gz);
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
    doorClear: () => { const s = spawnAt; return { spawn: s ? carDoor.clearOf(s.x, s.z) : null, here: carDoor.clearOf(player.x, player.z) }; },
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
    get contextRestores() { return restores; },
    ready: false,
    /** (2026-12-22) The Schefller's inside: its state; `schefllerTest` builds it now and puts you or the cat somewhere */
    schefller() { return schefller?.stats() ?? null; }, schefllerPress(id: string) { return schefller?.press(id as never) ?? null; }, get schefllerTest() { return schefller?.test ?? null; },
    sound: () => patioSound.stats(),
    house: () => ({
      room: whereIs(player.x, player.z), car: carId, showroom: gallery.display.visible && gallery.display.children.length > 0,
      targets: Object.fromEntries(Object.entries(DEST).map(([name, pt]) => [name, G(pt[0], pt[1])])),
      placed: gallery.book.view().placed, artwork: { ...gallery.art }, level: gallery.badges.level, plaqueVersion: gallery.badges.map.version,
    }),
    guestVisit: (s = 0) => doings.visits.report(frozen ? s : 0),
    /** (2026-12-16) the greeting and the party guest (engine/onfoot-social.ts); frozen, their clocks run `s` first. The
     *  party guest's place is in game coordinates, as go() takes them */
    social: (s = 0) => { const r = doings.socialReport(frozen ? s : 0), g = doings.party.guest; return { ...r, circles: r.circles.map((c) => ({ id: c.id, n: c.n, ...G(c.x, c.z) })), partyAt: g ? { ...G(g.x, g.z), heading: +g.heading.toFixed(3), away: g.away, clip: crowd.clips.playing(g.p), near: +crowd.clips.nearness(g.p).toFixed(2), id: g.id, name: g.name } : null }; },
    frames: 0,
    buildMs: 0,
    /** (cast) the avatar's character (null: the archetype look) and its skin tone; and which of the eight characters anyone here is (null, everyone: they're their own people) */
    // (cast r2) each person's `face`: a point a metre in front of them (the face-on crowd frames)
    cast() { const pool = crowd.castPool(); return { avatar: castOf(personOpts), choice: choice.character, skin: personOpts.look.skin, hair: personOpts.look.hair, height: personOpts.body.height, pool, notCast: pool.filter((x) => !x).length, people: pool.length, where: crowd.npcs.filter((n) => n.rep !== 'off').map((n) => ({ ...G(n.x, n.z), cast: castOf(n.opts), rep: n.rep, lod: n.lod, pose: n.pose, face: G(n.x + Math.sin(n.p.group.rotation.y), n.z + Math.cos(n.p.group.rotation.y)) })), you: person ? { lod: avatarLod } : null }; },
    /** (luna) whether the figure you are was really drawn, and which of its pictures are on the graphics card; `watch` starts the count (tests/luna-memory.mjs) */
    drawn(watch = false) { let mesh: THREE.Mesh | null = null; person?.group.traverseVisible((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh ??= o as THREE.Mesh; }); const m = mesh as THREE.Mesh | null; if (!m) return null; if (watch && m.userData.draws === undefined) { m.userData.draws = 0; const was = m.onAfterRender; m.onAfterRender = function (...a) { m.userData.draws++; was.apply(this, a); }; }
      const map = (m.material as THREE.MeshStandardMaterial).map, up = map && (renderer.properties.get(map) as { __webglTexture?: unknown }).__webglTexture; return { draws: m.userData.draws ?? 0, lod: avatarLod, tris: (m.geometry.index?.count ?? 0) / 3, maps: up ? [map.name || 'unnamed'] : [] }; },
    /** (2026-12-21) a drawn guest's face through its moods, as the shader takes it: brow, eyes, mouth, under (the checks) */
    guestMoods() {
      const p = (crowd.npcs.find((n) => n.p && n.role === 'regular'))?.p; if (!p) return null;
      const v = (p.group.userData.faceU as { a: { value: { x: number; y: number; z: number; w: number } } }).a.value, at = () => [v.x, v.y, v.z, v.w], run = (s: number, f: () => boolean) => { for (let t = 0; t < s; t += 0.05) { p.update(0.05); if (f()) return at(); } return at(); };
      p.setExpression('hearts', 0); const rest = [guestOf(p.options)!.face.eyes, guestOf(p.options)!.face.mouth];
      const calm = () => v.y === rest[0] && v.z === rest[1], before = run(2, calm);
      p.setExpression('hearts', 1); const hearts = at(); p.setExpression('hearts', 0);
      const shut = run(8, () => v.y !== rest[0]), blink = shut[1] !== rest[0];
      run(1, calm); p.say('', 1); const talk = run(1, () => v.z !== rest[1]); p.say('', 0);
      return { before, hearts, blink, talk, after: run(2, calm) };
    },
    /** (2026-12-21) everyone here as the checks see them: who they are, how they look, where they stand, how they're drawn */
    guests() { return crowd.npcs.map((n) => ({ id: n.id, name: n.name, role: n.role, ...G(n.x, n.z), shown: n.shown, draw: n.rep, ...guestCard(n.opts, n.p) })); },
    attribution: DATA_ATTRIBUTION,
    /** set the simulated clock: day 0-6 (Sunday 0) or a name, hour 0-24; `ms` is how long setting it took (the crowd
     *  settling, posed at once) */
    lastCall() { return lastCall.active; },
    setClock(day: number | string, hour: number) { driveSky = undefined; live = false; clock = { day: C.parseDay(day), hour: clamp(hour, 0, 23.99) }; const t = performance.now(); applyClock(); return { ...hooks.clock(), ms: +(performance.now() - t).toFixed(2) }; },
    liveClock() { driveSky = undefined; live = true; applyClock(); return hooks.clock(); },
    /** the sky's light as it is set now, with the lamps' share (tests/walk-light.mjs) */
    light() { return { ...env.reading(), night: +night.toFixed(3), neon: +LOT_NEON.level.value.toFixed(3), clock: C.fmtClock(clock), programs: (renderer.info.programs ?? []).map((p) => p.name) }; },
    clock() { return { day: clock.day, hour: clock.hour, label: C.fmtClock(clock), open, level, share: +share.toFixed(3), night: +night.toFixed(3) }; },
    setQuality(qq: Quality) { qq = asQuality(qq) ?? qq; if (!PRESET[qq]) throw new Error('quality: low, hd or ultra'); if (qq === 'ultra' && !ultraEntitlement().unlocked) throw new Error('ultra is locked'); const rebuild = PRESET[qq].people !== PRESET[quality].people; applyQuality(qq, rebuild); return quality; },
    stats() {
      const cs = crowd.stats();
      return {
        // the people (P1c): everyone out now, the guests, those inside the fence, the groups, who's sitting, who's
        // walking (arriving, leaving, the sidewalks, the busser's rounds), the staff; how they're drawn (bodies,
        // impostors, their triangles and calls, shadow passes included) and what the rest of the scene drew
        npcs: cs.npcs, guests: cs.guests, inside: cs.inside, groups: cs.groups, talking: cs.talking, seated: cs.seated, walkers: cs.walkers, street: cs.street, staff: cs.staff,
        npcsDrawn: cs.drawn, bodies: cs.bodies, impostors: cs.impostors, lod0: cs.lod0, lod1: cs.lod1, lod2: cs.lod2, npcShadows: cs.shadows, heldDrawn: cs.heldDrawn,
        npcTris: cs.tris, npcCalls: cs.calls, venueTris: cs.venueTris, venueCalls: cs.venueCalls,
        crowdBuildMs: cs.buildMs, workerMs: cs.workerMs, workerErrors: cs.workerErrors, workers: cs.workers, lod1Built: cs.lod1Built, lod1Pending: cs.lod1Pending, paintMs: cs.paintMs, atlas: cs.atlas, crowdTarget: cs.target, routeFails: cs.routeFails, seatsTaken: cs.taken,
        holding: doings.held ? doings.held.id : null,
        // (simMs: your own steps; crowdMs: the people's talk, walks, animation and drawing choices; both CPU, last frame)
        drawCalls: stats.calls, calls: stats.calls, triangles: stats.tris, simMs: +simMs.toFixed(3), crowdMs: +crowdMs.toFixed(3), frameMs: +frameMs.toFixed(1),
        // (crowdMs in parts: talk, move, anim (animN people), allot, pump, post (postN posed late); the rest of
        // crowdMs is the order and the talk with you (doings) and the soft bodies you ease past)
        crowdParts: { ...Object.fromEntries(Object.entries(crowd.prof).map(([k, v]) => [k, +v.toFixed(3)])), lastExpand: grid.lastExpand, lastPullMs: +grid.lastPullMs.toFixed(3), gridN: grid.nx * grid.nz },
        quality, view: player.view, frames, open, crowd: level, share: +share.toFixed(3),
        parkedCars: parked.count, seats: venue.seats.length, colliders: set.all.filter((o) => o.on).length,
        textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, programs: renderer.info.programs?.length ?? 0,
        avatar: person ? { lod: avatarLod, ...(() => { const s = person!.stats(); return { tris: s.tris, calls: s.calls }; })() } : null,
        pixelRatio: renderer.getPixelRatio(), rescues: player.rescues, parkedDetailed: parked.near, peopleStarved: crowd.view.stats.starved,
        trees: { tris: quality === 'low' ? treeTris.phone : quality === 'hd' ? treeTris.high : treeTris.ultra },
        // P1d: how the frame is drawn at this preset (lot57/look.ts) and the real lights near you
        look: look.stats(), lights: { point: pointLights.length, lit: pointLights.filter((l) => l.intensity > 0).length },
      };
    },
    /** P1d: the time to draw n frames start to finish here (software rendering: a relative cost, not a phone's fps) */
    timeFrames(n = 5) { return look.timeFrames(n); },
    /** P1d: what casts the sun's shadow in this view (the shadow pass's triangles) */
    casters(n = 30) { return look.casters(n); },
    /** P1d: the canvas textures the visible scene uses, and a named group's triangles (e.g. 'your-car') */
    textures() { return look.textures(); },
    groupTris(name: string) { return look.tris(name); },
    aoView(on: boolean | 'raw', tune?: Record<string, number>) { return look.aoView(on, tune); },
    /** stand at (x, z), game coordinates, or the nearest free spot to it; returns where you are */
    go(x: number, z: number) { const [lx, lz] = L(x, z); schefller?.house.toStreet(); player.seat = null; showPath(null); const ok = player.place(lx, lz); return ok ? G(player.x, player.z) : null; },
    /** tap to go to a ground point (game coordinates): the path's waypoints, or null */
    tap(x: number, z: number) { const [lx, lz] = L(x, z); const p = tapGo(lx, lz, null); return p ? { waypoints: p.map(([a, b]) => G(a, b)), length: +p.reduce((s, c, i) => (i ? s + Math.hypot(c[0] - p[i - 1][0], c[1] - p[i - 1][1]) : 0), 0).toFixed(2) } : null; },
    /** tap a seat (by id), through the same code as a finger on it: walks there by a path and sits you down */
    tapSeat(id: number) { const st = venue.seats[id]; if (!st) return null; if (crowd.taken.has(id)) { hud.toast("Someone's sitting there.", 2); return null; } const p = tapGo(st.ax, st.az, { seat: st }); return p ? { waypoints: p.map(([a, b]) => G(a, b)), length: +p.reduce((sum, c, i) => (i ? sum + Math.hypot(c[0] - p[i - 1][0], c[1] - p[i - 1][1]) : 0), 0).toFixed(2) } : null; },
    /** a tap on the screen at pixel (x, y), through the same code as a finger */
    tapScreen(x: number, y: number) { const p = tapScreen(x, y); return p ? { waypoints: p.length, goal: player.pathGoal?.seat ? `seat ${player.pathGoal.seat.id}` : 'ground' } : null; },
    /** the action button: returns what it did */
    act(which: 1 | 2 = 1) { const did = doAction(which); return { did, now: [...available()] }; },
    // ---------------------------------------------------------------- P1b: things to do
    /** the buttons now and what they'd act on (a seat id, a counter, a group) */
    target() { available(); const t = doings.target; return { actions: [...doings.avail], seat: t.seat?.id ?? null, counter: t.counter?.id ?? null, group: t.group?.id ?? null }; },
    /** press whichever button says `label`, if one does: what was done, or null */
    press(label: ActLabel) { const a = available(), w = a[0] === label ? 1 : a[1] === label ? 2 : 0; return w ? { did: doAction(w as 1 | 2), now: [...available()] } : { did: null, now: [...a] }; },
    /** the order sheet: open or not, its title and its items */
    sheet() { return { open: hud.orderOpen, title: document.getElementById('orderTitle')?.textContent ?? '', items: Array.from(document.querySelectorAll<HTMLButtonElement>('#menuItems button')).map((b) => ({ id: b.dataset.item, text: b.textContent })), menus: Object.fromEntries(Object.entries(MENUS).map(([k, v]) => [k, v.items.map((i) => i.id)])) }; },
    /** choose an item on the open sheet (through the same code as a finger on its button) */
    pick(id: ItemId) { const b = document.querySelector<HTMLButtonElement>(`#menuItems button[data-item="${id}"]`); if (!b) return false; b.click(); return doings.order?.item === id; },
    closeSheet() { doings.closeSheet(); return hud.orderOpen; },
    /** a reply chip (0 or 1), through the chip's own click */
    reply(i: 0 | 1) { const b = document.getElementById('reply' + i) as HTMLButtonElement | null; if (!b || !hud.repliesShown) return false; b.click(); return true; },
    /** the order, what you hold, the circle you're in, what's on screen */
    state() { return { ...doings.state(), caption: hud.captionText, replies: hud.repliesShown, status: hud.statusText, actions: [...available()], log: doings.log.slice(-12) }; },
    /** (2026-12-16 repair) join a group by its id, as the Join button does (walks you to your place in it) */
    joinGroup(id: number) { const g = crowd.groups[id]; return g ? doings.join(g) : false; },
    talk() { const g = doings.joined; const t = g?.talk; return t ? { group: g!.id, stage: t.stage, n: t.n, caption: t.caption, replies: t.replies, log: t.log } : null; },
    groups() {
      return crowd.groups.map((g) => ({
        id: g.id, label: g.label, active: g.active, ready: g.ready, seated: g.seated, party: g.party.state, order: g.party.order, ...G(g.cx, g.cz), r: g.r, you: g.you, speaker: g.speaker,
        // facesSpeaker: the head (from the bones) within 25 degrees of the speaker's eyes; bones are posed only for
        // people drawn as bodies, or for everyone in unrendered steps (sim(..., true)). bodyFaces: the body's heading
        // within 25 degrees of the speaker (all a cut-out shows: it's painted with the head straight)
        members: g.members.map((m, i) => { const sp = g.speaker >= 0 && g.speaker !== i ? g.members[g.speaker] : null; return { name: m.name, ...G(m.x, m.z), heading: +m.heading.toFixed(3), speaking: m.speaking, anim: m.anim, pose: m.pose, seat: m.seat?.id ?? null, lod: m.lod, rep: m.rep, drawn: m.rep !== 'off', holds: m.hold, facesSpeaker: sp ? faces(m, sp) : null, bodyFaces: sp ? bodyFaces(m, sp) : null }; }),
      }));
    },
    npcs() { return crowd.npcs.map((n) => ({ id: n.id, name: n.name, role: n.role, mode: n.mode, ...G(n.x, n.z), y: +n.y.toFixed(3), heading: +n.heading.toFixed(3), shown: n.shown, drawn: n.rep !== 'off', rep: n.rep, lod: n.lod, dist: +n.dist.toFixed(2), anim: n.anim, pose: n.pose, seat: n.seat?.id ?? null, walking: !!n.route, holds: n.hold, group: n.group?.id ?? null, lod1: !!n.m1, inside: inVenue(n.x, n.z) })); },
    /** the simulated crowd: the level, the guests it calls for, the parties and where they are, what happened */
    crowd() { const s = crowd.stats(); return { level, share: +share.toFixed(3), open, target: s.target, guests: s.guests, inside: s.inside, parties: crowd.groups.map((g) => ({ id: g.id, label: g.label, size: g.party.size, order: g.party.order, state: g.party.state, seated: g.seated, stayMin: +(g.party.stay / 60).toFixed(1) })), log: crowd.log.slice(-20) }; },
    /** the next party to go leaves now and the next to come arrives (they walk out and in) */
    turnover() { return crowd.turnover(); },
    /** draw everyone in view as impostors ('imp') or bodies ('body', no budget), or as the budget decides ('auto'): for comparison shots */
    crowdView(mode: 'auto' | 'imp' | 'body') { crowd.view.force = mode; return mode; },
    /**
     * The people's draw calls in this view, counted two ways: by the crowd's own budget (what it counts as it chooses
     * bodies and cut-outs) and measured, by drawing the frame with them and again without them (every pass: the
     * sun's shadow map, the bloom). The frame is drawn as usual first.
     */
    peopleCalls() {
      // (the two draws back to back, nothing else changing between them: render() would also re-choose the parked
      // cars' detail after each frame)
      const draw = () => { renderer.info.reset(); look.render(); return renderer.info.render.calls; };
      crowd.draw(camera, stats);
      const all = draw(), counted = crowd.view.stats.npcCalls;
      const vis = crowd.root.visible; crowd.root.visible = false;
      const without = draw();
      crowd.root.visible = vis;
      render();
      return { counted, measured: all - without, all, without, bodies: crowd.view.stats.meshes, impostors: crowd.view.stats.imps, shadows: crowd.view.stats.shadows, held: crowd.view.stats.held };
    },
    /** repaint one person's cut-out now (as when their patio body arrives from the worker) */
    repaint(id: number) { const n = crowd.npcs[id]; if (!n) return null; crowd.view.paint(n); return { id, playing: n.playing, rep: n.rep }; },
    /** a person's stride: how far one thigh swings forward of the other (degrees, in the hips' frame): about 40 at the
     *  ends of a walking step, near 0 standing */
    legs(id: number) {
      const n = crowd.npcs[id]; if (!n) return null;
      const a = n.p.group.getObjectByName('thighL'), b = n.p.group.getObjectByName('thighR'); if (!a || !b) return null;
      const fwd = (o: THREE.Object3D) => { const d = new THREE.Vector3(0, -1, 0).applyQuaternion(o.quaternion); return Math.atan2(d.z, -d.y) * 180 / Math.PI; };
      return { deg: +Math.abs(fwd(a) - fwd(b)).toFixed(1), playing: n.playing, anim: n.anim, walking: !!n.route, rep: n.rep };
    },
    /** one person's cut-out cells from the atlas (standing, and sitting if they sit), as a PNG data URL */
    atlas(id: number) { const n = crowd.npcs[id]; return n ? crowd.view.cellsImage(n) : null; },
    /** the seats the guests are in or walking to (nobody else can sit there) */
    takenSeats() { return [...crowd.taken].sort((a, b) => a - b); },
    /** every patio body is built (the worker's queue is empty) */
    peopleReady() { const s = crowd.stats(); return s.lod1Pending === 0; },
    counters() { return venue.counters.map((c) => ({ id: c.id, label: c.label, from: G(c.x, c.z0), to: G(c.x, c.z1), side: c.side, stand: G(c.x + c.side * 1.1, (c.z0 + c.z1) / 2), set: { ...G(c.setX, (c.z0 + c.z1) / 2), y: c.setY } })); },
    /** stretch every action's range by k (1 is normal): for showing that the line test, not only distance, holds */
    reach(k: number) { doings.reach = k; return k; },
    /** what would be offered standing at a game point (the player doesn't move): counter, group, seat; and the line of sight */
    offerAt(x: number, z: number) { const [lx, lz] = L(x, z), at = { x: lx, z: lz }; return { counter: doings.nearCounter(at)?.id ?? null, group: doings.nearGroup(at)?.id ?? null, seat: doings.nearSeat(at)?.id ?? null, free: grid.isFree(lx, lz) }; },
    /** a clear line between two game points (nothing you can't act through in between) */
    sight(ax: number, az: number, bx: number, bz: number) { const [a, b] = L(ax, az), [c, d] = L(bx, bz); return doings.canSee(c, d, { x: a, z: b }); },
    /** a guest's drawn eyes on the screen, and the pixels a metre is there (as Vega & Vinnie's hook) */
    headAt(id: number) { const n = crowd.npcs[id]; if (!n) return null; const v = n.p.eyes(new THREE.Vector3()), m = camera.projectionMatrix.elements[5] * innerHeight / 2 / v.distanceTo(camera.position); v.project(camera); return v.z > 1 ? null : { x: Math.round((v.x + 1) / 2 * innerWidth), y: Math.round((1 - v.y) / 2 * innerHeight), m: Math.round(m) }; },
    /** where a world point (game x, z; height y) is on the screen, in CSS pixels; null if behind the camera */
    project(x: number, y: number, z: number) { const [lx, lz] = L(x, z), v = new THREE.Vector3(lx, y, lz).project(camera); return v.z > 1 ? null : { x: +((v.x + 1) / 2 * canvas.clientWidth).toFixed(1), y: +((1 - v.y) / 2 * canvas.clientHeight).toFixed(1) }; },
    lastTap() { return { ...lastTap, goal: player.pathGoal ? { seat: player.pathGoal.seat?.id ?? null, join: player.pathGoal.join ?? null, counter: player.pathGoal.counter ?? null } : null, moving: !!player.path }; },
    /** how far the held item (third-person copy) is from your avatar's right hand, and the regulars' cups from theirs */
    inHand() {
      const v = new THREE.Vector3(), w = new THREE.Vector3(), out: { who: string; d: number }[] = [];
      const near = (p: Person, item: THREE.Object3D, who: string) => { const hand = p.group.getObjectByName('handR'); if (!hand) return; p.group.updateMatrixWorld(true); hand.getWorldPosition(v); item.getWorldPosition(w); out.push({ who, d: +Math.hypot(v.x - w.x, v.z - w.z, v.y - (w.y + (formOf(item.userData.item) === 'cup' ? 0.07 : 0.035))).toFixed(3) }); };
      if (doings.held && person) near(person, doings.held.tp, 'you');
      for (const n of crowd.npcs) if (n.held && n.shown) near(n.p, n.held, n.name);
      return out;
    },
    /** hold an item directly (for the screenshots of holding without the wait) */
    hold(id: ItemId | null) { doings.hold(id); return doings.held?.id ?? null; },
    actions() { return [...available()]; },
    view(v?: View) { return setView(v); },
    look(yawDeg: number, pitchDeg: number) { player.yaw = (yawDeg * Math.PI) / 180; player.pitch = (pitchDeg * Math.PI) / 180; if (!player.seat) player.heading = player.yaw; return true; },
    /** walk with the stick (x right, y forward, -1..1) for some seconds of simulation, unrendered; the trajectory in game coordinates */
    walk(sx: number, sy: number, seconds: number, run = false) { return simulate(Math.round(seconds / STEP), { x: sx, y: sy, run }); },
    /**
     * Let the simulation run (a tap-to-go path plays out), unrendered; untilStop ends it once the walk is over. With
     * `world` the people, the order and the talk run too: true animates everyone (as if all were bodies); 'view' as a
     * rendered frame does, only the people drawn as bodies in the last frame (cut-outs keep their painted pose).
     */
    sim(seconds: number, untilStop = false, world: boolean | 'view' = false) { return simulate(Math.round(seconds / STEP), { x: 0, y: 0, run: false }, untilStop, world); },
    pos() { const gu = player.lastGaveUp; return { ...G(player.x, player.z), lx: +player.x.toFixed(3), lz: +player.z.toFixed(3), y: +player.y.toFixed(3), heading: +player.heading.toFixed(3), yaw: +player.yaw.toFixed(3), sitting: player.seat ? player.seat.id : null, view: player.view, moving: !!player.path, speed: +player.speed.toFixed(3), gaveUp: gu ? { by: gu.by, ...G(gu.x, gu.z), left: +gu.left.toFixed(2) } : null }; },
    /** the game's venue passport reads this once a second (src/game/Game.ts venuePoll): where you are in the venue's own
     *  named spots, what you're doing, and how many things you've ordered; the stamps and the time are the game's */
    passport() {
      const x = player.x, z = player.z, inR = (r: { x0: number; x1: number; z0: number; z1: number }) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
      const spot = inR(PLAN.shed) ? 'shed' : inR(PLAN.yard) || inR(PLAN.patio) ? 'yard' : inR(PLAN.lawn) ? 'lawn' : inR(PLAN.trucks) ? 'trucks'
        : z > PLAN.southFence.z && z < PLAN.lot.z1 && x > PLAN.lot.x0 && x < PLAN.lot.x1 ? 'lot' : null;
      return { spot, sitting: !!player.seat, moving: !!player.path || player.speed > 0.2, talking: !!doings.joined, orders: doings.log.filter((l) => l.startsWith('pick ')).length, paused: hud.paused, ...G(x, z) };
    },
    colliders() { return exportColliders(set).map((c) => shiftCollider(c as Record<string, unknown>)); },
    region() { const r = grid.exportRegion(); return { ...r, x0: r.x0 + ORIGIN.x, z0: r.z0 + ORIGIN.z }; },
    seats() { return venue.seats.map((s) => ({ id: s.id, kind: s.kind, at: s.at, ...G(s.x, s.z), approach: G(s.ax, s.az) })); },
    /** n random free points in the walkable area (seeded), game coordinates */
    randomFree(n: number, seed = 1) {
      const r = rand(seed), out: { x: number; z: number }[] = [];
      for (let k = 0; out.length < n && k < n * 400; k++) {
        // half in and round the venue, half anywhere in the walkable area
        const x = k % 2 ? lerp(-60, 66, r()) : lerp(grid.x0, grid.x0 + grid.nx * 0.5, r()), z = k % 2 ? lerp(-60, 60, r()) : lerp(grid.z0, grid.z0 + grid.nz * 0.5, r());
        if (grid.isFree(x, z) && player.clearance(x, z) >= RADIUS + 0.02) out.push(G(x, z));
      }
      return out;
    },
    render() { render(); return { calls: stats.calls, triangles: stats.tris }; },
    /** stop drawing frames (for long unrendered test runs on a slow software renderer); false resumes */
    freeze(on: boolean) { frozen = on; return frozen; },
    /** (2026-12-21) Chad's "Fan Club" (lot57/fans.ts): its state (the fans' places in game coordinates), the press (as
     *  the button and F), the people who could be fans now, the gate (a mode's block), and a spot near the most of them */
    fans() { if (!fans) return null; const r = fans.report(); return { ...r, phone0: r.phone0 ? { ...r.phone0, ...G(r.phone0.x, r.phone0.z) } : null, you: { ...G(player.x, player.z), y: +player.y.toFixed(3) }, fans: r.fans.map((f) => ({ ...f, ...G(f.x, f.z), place: f.place ? G(f.place.x, f.place.z) : null })), people: crowd.npcs.filter((n) => n.shown && (n.fan || n.p.group.userData.hearts)).map((n) => ({ id: n.id, hearts: !!n.p.group.userData.hearts, fan: n.fan ?? null })) }; },
    fanPress() { return fans?.press() ?? null; },
    fanEligible() { return fans ? fans.eligibleNow().map((e) => ({ ...e, ...G(e.x, e.z) })) : []; },
    /** (for the checks) the cooldown's last `s` seconds only, so a check needn't wait the 40 s out */
    fanCool(s = 0.05) { const c = fans?.club; if (c && c.phase === 'cool') c.coolLeft = Math.min(c.coolLeft, s); return c?.coolLeft ?? null; },
    /** (for the checks) who each of these people is built from (the cast), and whether they're on staff */
    fanCast(ids: number[]) { return ids.map((id) => { const n = crowd.npcs.find((m) => m.id === id); return n ? { id, name: n.name, cast: castOf(n.opts), woman: womanOf(n.opts).woman, age: womanOf(n.opts).age, staff: n.role !== 'regular' && n.role !== 'walker' } : { id, cast: null, staff: null }; }); },
    /** (for the checks) where these people are now (game coordinates) and whether they're seated */
    fanWhere(ids: number[]) { return ids.map((id) => { const n = crowd.npcs.find((m) => m.id === id); return n ? { id, ...G(n.x, n.z), seated: n.pose === 'sit' } : { id, x: NaN, z: NaN, seated: false }; }); },
    fanGate(reason: string, on: boolean) { fanClubGate.block(reason, on); return fanClubGate.enabled; },
    /** stand Chad near the most women who could be fans (within 16 m), facing them, with room in front for the arc */
    fanStage(min = 4) {
      if (!fans) return null;
      const el = fans.eligibleNow();
      let best: { x: number; z: number; k: number; room: number; yaw: number } | null = null;
      for (const a of el) for (let i = 0; i < 24; i++) {
        const ang = (i / 12) * Math.PI * 2, rr = i < 12 ? 3.2 : 5.5, x = a.x + Math.sin(ang) * rr, z = a.z + Math.cos(ang) * rr;
        if (!grid.isFree(x, z) || player.clearance(x, z) < RADIUS + 0.05 || crowd.bodyNear(x, z, 1.2, null)) continue;
        const near = el.filter((e) => Math.hypot(e.x - x, e.z - z) < 16);
        if (near.length < Math.min(min, el.length)) continue;
        let cx = 0, cz = 0; for (const e of near) { cx += e.x; cz += e.z; } cx /= near.length; cz /= near.length;
        const yaw = Math.atan2(cx - x, cz - z);
        const room = arcPlaces({ x, z }, yaw, FAN.max, (px, pz) => grid.isFree(px, pz) && !crowd.bodyNear(px, pz, 0.55, null)).length;
        const k = near.length * 10 + room * 3 - Math.hypot(cx - x, cz - z) * 0.5;
        if (!best || k > best.k) best = { x, z, k, room, yaw };
      }
      if (!best) return null;
      player.seat = null; player.path = null; player.place(best.x, best.z); player.yaw = best.yaw; player.heading = best.yaw;
      return { ...G(player.x, player.z), yaw: +best.yaw.toFixed(3), room: best.room, near: el.filter((e) => Math.hypot(e.x - best!.x, e.z - best!.z) < 18).length };
    },
    /** (2026-12-21, the walking check) the page frozen, n frames of a fixed step (the world, the camera and the draw,
     *  as the frame loop does) with the stick held (none: still), every figure drawn sampled after each frame
     *  (engine/figure-probe.ts); `every` samples one frame in that many */
    stepFrames(n: number, dt = 1 / 30, stick: { x: number; y: number; run?: boolean } | null = null, every = 1) {
      frozen = true;
      const st = stick ? { x: stick.x, y: stick.y, run: !!stick.run } : { x: 0, y: 0, run: false }, out: { t: number; figs: FigureSample[] }[] = [];
      let t = performance.now();
      const who = new Map<THREE.Object3D, string>(), seated = new Map<THREE.Object3D, () => number>();
      for (let i = 0; i < n; i++) {
        t += dt * 1000; frameBody(dt, t, st);
        if (i % 15 === 0) { who.clear(); seated.clear(); for (const m of crowd.npcs) { who.set(m.p.group, `${m.name} ${m.role}/${m.mode} ${m.anim} ${m.rep}${m.fan ? ' fan#' + m.id : m.away ? ' party' : ''}`); const p = m.p; if (p.seated) seated.set(p.group, () => p.seated!()); } if (person) who.set(person.group, 'you'); }
        if ((i + 1) % every === 0) out.push({ t: +((i + 1) * dt).toFixed(4), figs: sampleFigures(scene, camera, crowd.npcs.filter((m) => m.shown && m.rep === 'imp').map((m) => ({ id: m.id, x: m.x + m.ox, z: m.z + m.oz, who: `${m.name} ${m.role}/${m.mode} ${m.anim}${m.fan ? ' fan#' + m.id : m.away ? ' party' : ''}` })), who, seated) });
      }
      return { dt, quality, samples: out };
    },
    reducedMotion(on: boolean) { hud.onMotion(on); return { reduced, bobOff: player.reducedMotion, transitionsOff: document.body.classList.contains('rm') }; },
    /** the head-bob height over a second of walking (for the reduced-motion check) */
    bobRange() { const ys: number[] = []; for (let i = 0; i < 60; i++) { player.step({ x: 0, y: 0.75, run: false }); ys.push(player.eyePos(_eye).y - player.y); } return +(Math.max(...ys) - Math.min(...ys)).toFixed(4); },
    camera(p?: [number, number, number, number, number, number] | null) { if (p === null) { fixedCam = null; return null; } if (p) { const a = L(p[0], p[2]), b = L(p[3], p[5]); fixedCam = { p: new THREE.Vector3(a[0], p[1], a[1]), t: new THREE.Vector3(b[0], p[4], b[1]) }; } return { p: G(camera.position.x, camera.position.z), y: camera.position.y }; },
    toast() { return hud.toastText; },
    /** show or hide the first-visit hint (screenshots after the first one hide it) */
    hint(on: boolean) { hud.hint(on); return hud.hintVisible; },
    hud() { const r = (id: string) => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { x: b.x, y: b.y, w: b.width, h: b.height, visible: cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && b.width > 0, text: e.textContent }; }; return { credit: r('credit'), crowd: r('crowd'), place: r('place'), act: r('act'), car: r('car') }; },
    lotWorld() {
      return visitors && { cars: parked.placements(), ...visitors.report(),
        weather: env.weather, wet: env.wet, hour: clock.hour, streaks: !!env.rainLines?.visible,
        driver: { ...G(mine.group.position.x, mine.group.position.z), face: mine.group.rotation.y } };
    },
    /** Cops & Robbers on foot: the computer driver, the paint and your mitt (null outside a round) */
    chase() { return chase ? chase.report() : null; },
    /** draw on, with time standing still (a staged moment, for the pictures) */
    still(on: boolean) { stillAt = on; return on; },
    /** what the chase costs to draw in this view, every pass: the frame with it and again without it */
    chaseCalls() {
      if (!chase) return null;
      const draw = () => { renderer.info.reset(); look.render(); return renderer.info.render.calls; };
      const all = draw(), on = chase.drawn().filter((o) => o.visible); for (const o of on) o.visible = false;
      const without = draw(); for (const o of on) o.visible = true; draw();
      return { all, without, chase: all - without };
    },
    yourCar() { return { stall: G(lot.mine.x, lot.mine.z), door: G(lot.door.x, lot.door.z) }; },
    /** triangles by mesh (instanced meshes count every instance), biggest first: for the budgets */
    /** what's under a ground point (game coordinates): the meshes a ray straight down from 60 m hits, nearest first */
    probe(x: number, z: number) {
      const [lx, lz] = L(x, z), rc = new THREE.Raycaster(new THREE.Vector3(lx, 60, lz), new THREE.Vector3(0, -1, 0), 0, 70);
      return rc.intersectObjects(world.children, true).slice(0, 6).map((h) => ({ name: h.object.name || h.object.parent?.name || h.object.type, y: +h.point.y.toFixed(3), visible: h.object.visible }));
    },
    breakdown(n = 40, visibleOnly = false) {
      const out: { name: string; tris: number; n: number }[] = [];
      const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
      scene.traverse((o) => {
        const m = o as THREE.Mesh; if (!m.isMesh || !m.geometry) return;
        if (visibleOnly && !shown(m)) return;
        const g = m.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3, n = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
        out.push({ name: m.name || m.parent?.name || m.type, tris: Math.round(t * n), n });
      });
      return out.sort((a, b) => b.tris - a.tris).slice(0, n);
    },
  };
  /** does a listener's head face the speaker (within 25 degrees across the ground)? */
  const _hq = new THREE.Quaternion(), _hf = new THREE.Vector3(), _he = new THREE.Vector3(), _hs = new THREE.Vector3();
  const faces = (m: Npc, s: Npc) => {
    const head = m.bones.head; if (!head) return false;
    m.p.group.updateMatrixWorld(true); head.getWorldQuaternion(_hq); _hf.set(0, 0, 1).applyQuaternion(_hq);
    m.p.eyes(_he); s.p.eyes(_hs); _hs.sub(_he);
    const a = Math.atan2(_hf.x, _hf.z), b = Math.atan2(_hs.x, _hs.z), d = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    return d < (25 * Math.PI) / 180;
  };
  /** does a listener's body face the speaker (its heading within 25 degrees of the line to them)? */
  const bodyFaces = (m: Npc, s: Npc) => {
    const a = Math.atan2(s.x + s.ox - (m.x + m.ox), s.z + s.oz - (m.z + m.oz));
    return Math.abs(Math.atan2(Math.sin(m.heading - a), Math.cos(m.heading - a))) < (25 * Math.PI) / 180;
  };
  const shiftCollider = (c: Record<string, unknown>) => {
    const out: Record<string, unknown> = { ...c };
    if (c.k === 'circ') { out.x = (c.x as number) + ORIGIN.x; out.z = (c.z as number) + ORIGIN.z; }
    else if (c.k === 'seg') { out.ax = (c.ax as number) + ORIGIN.x; out.az = (c.az as number) + ORIGIN.z; out.bx = (c.bx as number) + ORIGIN.x; out.bz = (c.bz as number) + ORIGIN.z; }
    else out.pts = (c.pts as number[]).map((v, i) => v + (i % 2 ? ORIGIN.z : ORIGIN.x));
    return out;
  };
  const simulate = (n: number, stick: { x: number; y: number; run: boolean }, untilStop = false, world: boolean | 'view' = false) => {
    const path: number[] = [], blocks: Record<string, number> = {};
    player.lastGaveUp = null;
    for (let i = 0; i < n; i++) {
      if (untilStop && !player.path) break;
      simStep(stick);
      // the regulars, the staff, the order and the talk run too when asked (at 30 Hz; everyone animated, or as drawn)
      if (world && i % 2 === 1) worldStep(STEP * 2, world === 'view' ? camera : null);
      const g = toGame(player.x, player.z);
      path.push(+g[0].toFixed(4), +g[1].toFixed(4));
      if (player.lastBlock) blocks[player.lastBlock] = (blocks[player.lastBlock] ?? 0) + 1;
    }
    showGallery(player.x, player.z);
    return { path, blocks, end: hooks.pos() };
  };
  Object.defineProperty(hooks, 'frames', { get: () => frames });
  window.__onfoot = hooks as unknown as Record<string, unknown>;

  // in the game: what dispose releases (embed.ts)
  building.length = 0;
  const em = embed;
  if (em) em.cleanup = () => { if (editor) closeEditor(); gallery.dispose(); warmup?.finish(); unregister?.(); removeEventListener('resize', onResize); doings.cancelAll(); env.parkSky(); em.release(renderer, scene, [chase, visitors, crowd, person, parked, look, dots], [hud, input, doings]); };
  // you have parked (Embed.place): your car, its door and you at the place you stopped at, the people who are in the lot now
  const placeCar = () => {
    const now = embed?.lotArrival; if (!now || embed.crossing?.presented) return;
    const p = driverDoor(now, [ORIGIN.x, ORIGIN.z]), stall = Object.assign(lot.mine, p.stall);
    Object.assign(lot.door, p.door); spawnAt = p.spawn;
    mine.group.position.set(stall.x, 0, stall.z - 0.15); mine.group.rotation.y = stall.face; mine.group.updateMatrixWorld(true);
    moveTo(mine.collider, box(stall.x, stall.z - 0.15, 2.05, 4.7, stall.face, 'car', false, false));
    if (stall.x > PLAN.lot.x1) {
      grid.connectDupont(lot.door.z);
      for (let k = 0; k < grid.road.length; k++) if (grid.region[k] && grid.road[k]) grid.road[k] = 0;
    }
    set.rebuild(); grid.computeFree(set); refreshDynamic();
    // (set() goes to the running clock: the drive's own time of day back after it. The clock has run on while you drove in)
    if (live) clock = C.liveClock();
    if (embed.weather) { env.set('live', embed.weather, true); env.setVenueTime(simDate, driveSky); }
    if (live) { followClock(); updatePlace(true); }
    visitors?.at(now);
    carDoor.prime(true);
    showGallery(lot.door.x, lot.door.z);
    player.place(p.spawn.x, p.spawn.z);
    player.yaw = player.x > 62 ? Math.atan2(DEST.garage[0] - player.x, DEST.garage[1] - player.z) : Math.atan2(-5 - player.x, 10 - player.z);
    parked.update(player.x, player.z, true);
  };
  if (embed) { embed.onPlace = placeCar; if (ahead && !embed.ahead) placeCar(); }
  hud.show();
  loading(0.98, 'Drawing the lot…');
  hooks.buildMs = Math.round(performance.now() - t0);
  canvas.focus();
  requestAnimationFrame((t) => { lastT = t; frame(t); });
  // ready after a couple of frames have drawn
  const waitReady = () => { if (frames >= 2) { if (!embed) peopleAhead(); hooks.ready = true; } else if (!embed?.dead) requestAnimationFrame(waitReady); };
  waitReady();
}

/** instanced palms along Orangewood (the game's own trunk and crown); the venue's olive and shade trees are built in
 *  code by trees.ts into the world's batches */
function plantTrees(world: THREE.Group, trees: Tree[], quality: Quality) {
  const g = new THREE.Group(); g.name = 'trees';
  const r = rand(91);
  // palms within 120 m of the venue cast shadows; the rest along Orangewood don't (an instanced mesh draws every
  // instance into the shadow map, wherever the shadow box is)
  const palmT: THREE.Matrix4[] = [], palmC: THREE.Matrix4[] = [];
  const far = new Set<THREE.Matrix4>();
  const put = (list: THREE.Matrix4[], m: THREE.Matrix4, isFar: boolean) => { list.push(m); if (isFar) far.add(m); };
  for (const t of trees) {
    if (t.kind !== 'palm') continue;
    const isFar = Math.hypot(t.x, t.z) > 120;
    const scale = t.x === PLAZA_PALM.x && t.z === PLAZA_PALM.z ? PLAZA_PALM.spread : 1;
    const lean = new THREE.Matrix4().makeRotationZ((r() - 0.5) * 0.08 / scale), base = new THREE.Matrix4().makeTranslation(t.x, t.y, t.z).multiply(lean);
    put(palmT, base.clone().multiply(new THREE.Matrix4().makeScale(scale, t.s, scale)), isFar);
    const cs = (1 + r() * 0.2) * scale;
    put(palmC, base.clone().multiply(new THREE.Matrix4().makeTranslation(0, t.s, 0)).multiply(new THREE.Matrix4().makeRotationY(r() * 6)).multiply(new THREE.Matrix4().makeScale(cs, cs, cs)), isFar);
  }
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, all: THREE.Matrix4[], name: string) => {
    for (const [ms, cast] of [[all.filter((m) => !far.has(m)), true], [all.filter((m) => far.has(m)), false]] as [THREE.Matrix4[], boolean][]) {
      if (!ms.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, ms.length); im.name = cast ? name : name + '-far';
      ms.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.castShadow = cast; im.receiveShadow = true; im.userData.cast = cast; im.computeBoundingSphere(); g.add(im);
    }
  };
  // Near-black silhouettes along Orangewood. Leave the shared driving material untouched.
  const bark = Props.mats.bark().clone();
  bark.color.setHex(0x312d30);
  inst(Props.palmTrunk(), bark, palmT, 'palm-trunks');
  inst(Props.palmCrown(quality === 'low' ? 0 : 1), Props.mats.frond(), palmC, 'palm-crowns');
  world.add(g);
}

/**
 * Mount Lot 57 in host (Phase 3a): the game passes the page's markup (html), your car and paint, the quality, the
 * clock and onDrive; the page's own boot below passes nothing (the markup is there, the options are the address).
 */
export function mount(host: HTMLElement, o: MountOptions = {}) {
  return mountPage(host, o, (page) => main(page, o));
}

// The same script runs twice: as the page, and as the worker that builds the people's patio bodies (no document
// there: lot57/crowd-worker.ts). The worker is this page's own inlined script, started again from a blob, so none of
// the builder's code ships twice. It starts as a classic worker in strict mode: a page opened from disk can't start a
// module worker from a blob, and the single-file bundle has no imports or exports. (Served by Vite's dev server the
// script isn't inline: the bodies are built on the main thread instead, slowly.)
if (typeof document === 'undefined') serveBuilds();
else if (!(globalThis as { __onfootEmbed?: boolean }).__onfootEmbed) {
  const src = document.querySelector<HTMLScriptElement>('script[type="module"]:not([src])')?.textContent ?? '';
  if (src.length > 10000 && typeof Worker === 'function' && !/\bimport\.meta\b/.test(src)) {
    try {
      const url = URL.createObjectURL(new Blob(['"use strict";\n', src], { type: 'text/javascript' }));
      useWorkers(() => new Worker(url, { name: 'lot57-people' }));
    } catch { useWorkers(null); }
  }
  mount(document.body).ready.catch((e) => { window.__onfootError = String((e as Error)?.stack ?? e); const st = document.getElementById('status'); if (st) st.textContent = 'Something went wrong building the page: ' + String((e as Error)?.message ?? e); });
}

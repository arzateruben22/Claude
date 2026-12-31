// Runs the whole thing: renderer, scene, the 120 Hz simulation, the real Orange County freeway network, cameras,
// modes, sound, navigation, and the numbers the HUD shows.

import { distanceUS } from '../ui/units';
import { HYPERCAR_MYSTERY } from './mystery';
import { RIDE_AT, RIDE_FROM, TEST_RIDE, canTestRide } from './testRide';
import { takePearlOff } from '../ultra/pearl';
import { AURORA, bodyRow, carDoorKind, fitted, fittedBody, wearBody, wearPearl, study, tryBody, watchBodywork, HALO_BODY, bodyName, type Body, type View } from '../ultra/atelier';
import type { Study } from '../ultra/hoverStudy';
import { SHIPPED, SHIPPED_SIZE, pictureSize, shippedPicture, heldPicture, heldPictures, releasePictures, releaseShipped, decodedImage, encodePicture, drawPicture, freeCanvas, type CarPic } from './carPictures';
import { fullModelOk, fullModelWhy, fullModelBuilding, fullModelUp, fullModelOff, fullModelLost } from './fullModel';
import { clearanceAll, doorClearance } from '../preview/car-doors';
import { SPAWN_BACK, SPAWN_SIDE } from '../onfoot/engine/lot-arrival';
import './render/eye-plane';   // (before any material: no surface with a corner in the eye's own plane is drawn over the cabin)
import * as THREE from 'three';
import { followReturn, FreewayReturn, freewayReturn } from './world/FreewayReturn';
import { RunHighlights } from './runHighlights';
import { CabinNeon } from './anaheim/CabinNeon';
import { ACTIVITY_ROUTES } from './anaheim/ActivityRoutes';
import { ActivityRun, activityBest, type ActivityView } from './anaheim/Activities';
import { shareImage } from '../ui/runCard';
import { PhotoRig } from './photo';
import { MILE_CAR, MILE_START, MileRun } from './mileRun';
import type { Ghost } from './ghostFile';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { guardGlow } from './render/glow-guard';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { addUltraGrade, configureOcclusion } from './render/ultraPost';
import { VehicleShadows } from './render/vehicleShadows';
import { SpeedStreaks, STREAK_LAYER } from './render/SpeedStreaks';
import { ProbeDetails } from './render/probeDetails';
import { ReflectionProbe } from './render/probe';
import { Settings, QUALITY, DENSITY, Mode, modeOf, STARTS, CITY_STARTS, TimeOfDay, Weather, loadBest, saveBest, VERSION, loadSettings, DIFFICULTY, FREE_DRIVE_ONLINE, ownerAllowed, ownerTestBuild, trafficFor, FOV_DEFAULT, assistsFor, migrateSound, SOUND_DEFAULTS } from './settings';
import type { Difficulty } from './settings';
import { MinuteMeter, DriftTracker, bestOf, bestsFor, recordBest, recordDrift, driftBest, driftBests, migrateBests, shareLine, round1 } from './bests';
import type { Board, Kind, Placed } from './bests';
import { presetFor, retroOn, graphicsOf, graphicsPatch, GOV_FLOOR, loadBench, saveBench, loadDisplay, saveDisplay } from './settings';
import type { QualityPreset, Quality, Density, BenchPick } from './settings';
import { FrameGovernor, Rung, T60, T30, STEP as GOV_STEP, capPeriod } from './render/governor';
import { RetroStyle, GAME_RETRO } from './render/style';
import { wiped } from './render/own-pixels';
import { Input, Controls } from './input';
import { configureTextures, leanTextures } from './textures';
import { Programs } from './render/Programs';
import { deviceClass, capPreset, armGpuRisk, clearGpuRisk, markLean, leanUltra } from './render/budget';
import { graphicsFor, tryRunning, spendTry, noteCrash, ultraAllowed } from '../store/ultra';
import type { DeviceClass } from './render/budget';
import { Network, Hit, Sign, Overpass, GANTRY_AHEAD, GANTRY_MIN_S } from './world/Network';
import { Path, Junction, ORIGIN, STEP } from './world/Path';
import { Roads } from './world/Roads';
import { Terrain } from './world/Terrain';
import { STREETS_CLOSED } from './streets-open';
import { STREET_CHASES, StreetChase } from './anaheim/StreetChase';
import { syncCourt } from './courtDetails';
import { LOT_NEON, lotLevel, lotPlan, syncLotNeon } from './lotNeon';
import { GantryGuard } from './anaheim/Gantry';
import { NEON_HD, neonPainted, neonWarm } from './anaheim/Neon';
import { leafWarm } from './anaheim/Trees';
import { RampView } from './anaheim/RampView';
import { StreetDirections } from './anaheim/StreetDirections';
import { ANAHEIM_EXITS, cityExit, District, Start as StreetStart } from './anaheim/District';
import { CarPhysics, SPEC } from './vehicle/Physics';
import { PlayerCar, type CarConfig } from './vehicle/PlayerCar';
import { HyperAbility, planHop, HOP, TANK, HopVehicle, hopCostFor, hopNeedAt } from './vehicle/HyperAbility';
import { ThrustJets } from './vehicle/ThrustJets';
import { FounderFire } from './vehicle/FounderFire';
import { CAR_IDS, shapeFor } from '../preview/car-shape';
import { curve } from '../preview/car-kit';
import type { CarId } from '../preview/car-shape';
import { buildReveal, RevealStage, RevealKind, REVEAL_SECONDS, WAKE_ONLY_SECONDS } from '../preview/reveal';
import type { WheelStyle } from '../preview/car-wheel';
// the garage stage's stills: rendered at this many times the card's own resolution and scaled down (Game.drawStage)
const STAGE_SS = 2, STAGE_PX = 4.2e6;
// the live car's cross-fade over its picture; how long a look rests on the stage before its picture is kept from it
const LIVE_FADE_MS = 160, KEEP_LOOK_MS = 500;
const PLAIN_TRIM = '//0/0/0';   // (ultra/finish.ts carFinish: nothing on the car)
import { WAKE } from '../preview/car-wake';
import { EYE, GOLD, LIQUID, LIQUID_DAY, liquidDay, NEON } from '../preview/car-mats';
import { restyleCar, FULL_MODEL_MAPS } from '../preview/car';
import type { PaintFinish, CaliperLook } from '../preview/car';
import { scarlattaRimDepth } from '../preview/scarlatta-wheel';
import { FOUNDER_CAR, FOUNDER_LIMIT, GLACIER_SILVER, FOUNDER_ICE, founderSerial, setFounderSerial, plaqueLine, plaqueNumber, finishesFor, hypercarFrom, editionOf, paintFor as founderPaint, type HypercarFrom } from './founder';
import { Traffic, PlayerView, PassEvent } from './traffic/Traffic';
import { Environment } from './env/Environment';
import { AudioEngine, MUSIC_BUS } from './audio/AudioEngine';
import * as P from './road/props';
import { Radio } from './audio/Radio';
import { RouteChevrons } from './road/chevrons';
import { clamp, damp, lerp, smoothstep, MPH } from './util';
import { ultraSlot, ownsUltra, onUltra, findsLeft, lendUltra } from '../ultra/bridge';
import { HALO, ITEMS, TEMPESTA, calendar } from '../ultra/rules';
import { carry, haloRoad, haloWorn } from '../ultra/haloDrive';
import { Leaderboard, Run, recordRun, dropRun, board as savedBoard } from './records';
// the iPhone app's ads (src/ads/, PROJECT_OC_ADS.md): every use below is inside `if (IOS_APP)` or `IOS_APP ? ... : false` (a bare `IOS_APP && x` as a value kept
// the constant in the web build), so a web build folds them away and keeps none of src/ads/
import { IOS_APP, haptic } from '../platform';
import { SEA_TIME } from './world/water';
import { adHooks, adRunReset } from '../ads/hooks';
import { ProfileBook, Earned } from './profile';
import { driverWardrobe } from '../ultra/wardrobe/outfits';
import { BLOCKY_HANDS, PUSH_UP } from '../onfoot/blocky/arms';
import { Effects, ABILITIES, AbilityId, DRIVERS, characterLook } from './drivers';
import { Pickups } from './pickups';
import { Chase, type ChaseEvent, type Hazard } from './pursuit/Chase';
import type { Wall } from './pursuit/Wall';
import { WallWreck, WRECK } from './pursuit/wreck';
import { CHASE } from './pursuit/table';
import { written } from './pursuit/radio';
import { ChaseMarks } from './pursuit/marks';
import { AirShow, type AirFrame } from './pursuit/show/airShow';
import type { GroundCtx } from './pursuit/show/ground';
import { Drops, type DropEvent, type PilotHud } from './pursuit/Drops';
import { LoopTrack, type LoopEvent, type LoopWorld } from './pursuit/loop/LoopTrack';
import { LoopLook } from './pursuit/loop/loop-look';
import { LoopSound } from './pursuit/loop/loop-sound';
import { LOOP } from './pursuit/loop/loop-table';
import { DROPS } from './pursuit/drops-table';
import { Score } from './audio/Score';
import { MenuMusic } from './audio/MenuMusic';
import { INTRO, copGap, introCam, type IntroCam, type IntroKind, type IntroPhase } from './pursuitIntro';
const STILL_AT = 0.95;                // reduced motion's still: shot 1 as it is at this moment
const UP = new THREE.Vector3(0, 1, 0);
import { playableCharacter, packCarUnlocked, PACK_CAR } from './castPack';
import { CARS, PAINTS, WHEELS, figures, carById, applyCar, paintFor, paintForEdition, wheelFor, earnCapFor, tuneFor, hasRaceTune, topSpeed } from './cars';
import { settle, settleErrand, characterById, jobText, type RunFacts, type Job } from './story';
type ErrandJob = Extract<Job, { kind: 'errand' }>;
import type { TrafficCar } from './traffic/Traffic';
const fmtClock = (t: number) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;
import { equippedPaint } from '../store/locker';
import { carFinish, watchFinish, OWN_STAGE_SLOTS, type CarFinish } from '../ultra/finish';
import { onStoreChange } from '../store/bus';
import { has, serialOf } from '../store/entitlements';
import { FORECOURT } from '../onfoot/venues/house/def';
import { StudioDirections, STUDIO_ROAD, studioCurb } from './studio-route';
import { streamDistrict } from './house-street';
import { runGameClock, gameNow, setGameClock, skipGameClock, gameClockSpeed, alwaysNight } from './gameClock';
import { VV_SHUT, VV_ID } from './vvShut';
import { STUDIO, VENUES, Venue, VenueId, VenueExit, VenueRamp, venueByName, venueRamps, venueRoute, toStreet, venueQuality, venueClock } from './venues';
import { mountVenue, prepareVenue } from './onfoot';
import { carLightAt, lightCar, lowSun, unlightCar } from './StepLight';
import { STEP_HOLD, STEP_HOLD_GLSL, stepHoldMix } from './StepHold';
import { CabinStep, DOOR_TIMES, STEP_LIFT, STEP_GLARE, STEP_LIFT_HD, STEP_GLARE_HD, stepPatch, stepShare, STEP_LIFT_HD_GLSL, STEP_U, THRESHOLD, glide } from './CabinStep';
import { uploadAhead } from './render/upload-ahead';
import { Progress, ProgressEvent, TickIn, tierOf, TIER_CASH, CAR_MILES, MEMBERSHIPS, passportVenue, GOAL_COPY, SIT_IDLE_SECS, VENUE_IDLE_SECS } from './progress';
import { dailyComplete, DriveEvents, found, played } from '../ultra/events';
import { mountVenueCard, VenueCard } from '../ui/progressVenue';
import { storeCars } from '../store/entitlements';
import { BAR_KEY, openBar, type BarHandle } from './bar';
import { readSave as readBar } from './bar/sim';
import { barLook } from './bar/me';
import type { Mounted } from '../onfoot/embed';
import { STILL } from '../onfoot/engine/slices';
import { LOT_START, ORIGIN as TAPROOM_ORIGIN, SITE as TAPROOM_SITE } from '../onfoot/lot57/coords';
import { BAR_AISLE, BAR_ROAD, LOT57_ROAD, shownRoad } from './venue-names';
import { ARENA, ARENA_START, STASH_AT, TAG, TagRules, handsOver, saveTagRecord, tagRecord, tagTaught, type Actor, type Ring, type Side, type TagEvent } from './copsRobbers';
import { FIRST_TUNE, TUNE, TagBot, lotDoor } from './anaheim/TagBot';
import { SPLASH, Splash, type Body as SplashBody, type SplashEvent } from './splash';
import { SplashView } from './splashView';
import { mountTagFoot, type TagFoot } from '../ui/tagFoot';
import type { FootRound } from './footRound';
import { FOOT } from '../onfoot/lot57/footBot';
import { ringGuide, nextCash, zoneMap } from './tagRoute';
import { driver, finishSet, ladder, pace } from './tagLadder';
import { TagBeat } from './tagBeat';
import { TagDrive } from './tagDrive';
import { TagMarks } from './tagMarks';

export type CamMode = 'cockpit' | 'hood' | 'chase' | 'free' | 'cinematic';
const CAMS: CamMode[] = ['cockpit', 'hood', 'chase', 'free', 'cinematic'];
const CAM_LABEL: Record<CamMode, string> = { cockpit: "Driver's seat", hood: 'Hood', chase: 'Chase', free: 'Free look', cinematic: 'Cinematic' };
// The cinematic camera (the style library's DRV_CINEMATIC, PROJECT_OC_STYLE_GUIDE.md): a cycle of tracking shots cut
// hard from one to the next, every one close to the car so it never needs to know where the walls are. In the car's
// frame: f metres ahead, s to the side (+ the driver's left), y up; looking at the car's middle plus `at` metres ahead;
// a long lens. The menu's attract drive runs it, and its hero shot sits the car right of centre, clear of the rail.
interface Shot { f: [number, number]; s: number; y: number; at: number; fov: number; len: number }
const SHOTS: Shot[] = [
  { f: [-9.0, -7.0], s: 3.4, y: 1.35, at: 5, fov: 32, len: 8 },     // the hero: a rear three-quarter, the freeway running off ahead under the sky (a front view looked back at a sound wall)
  { f: [-11, -9], s: -3.8, y: 1.9, at: 6, fov: 36, len: 6 },        // a high rear three-quarter from the right, the road ahead (a profile shot looked across at the sound wall)
  { f: [-6.4, -5.6], s: -2.7, y: 0.6, at: 1.8, fov: 38, len: 6 },   // a low rear three-quarter from the other side
  { f: [-15, -12], s: 0, y: 8.5, at: 10, fov: 44, len: 6 },         // the drone, high behind
];
const DT = 1 / 120;
const PARK_SPEED = 2;               // m/s (about 4.5 mph): Park is offered and accepted at a walking pace or less
const PROBE_HEAVY = 6000;          // an instanced roadside set with more triangles than this is left out of the probe's faces
const PROBE_FAR = 300;             // how far the world is drawn into the reflection probe's faces (m); the sky's layers beyond it
// Auto-drive's cruise: the attract drive's own (31 m/s, about 69 mph, a posted-limit pace), well under every car's top
// speed in either tune; the autopilot slows from it for traffic and curves
const AUTO_CRUISE = 31;
const MISS_PR = { s: 0, d: 0 };   // missedHandOff's projection, reused
const LANE_HINT_M = 3200;          // the lane hint shows this far before a hand-off (about 2 mi)
const OWNER_CAR = 'tsu.ownerCar';  // owner mode's car (localStorage), never part of the profile
const FAST = 100 / MPH;            // 100 mph: where Speed Survival starts counting
// Pursuit: the starting heat per difficulty, seconds per heat step, the Busted rule, and what each heat brings
// (the owner, 2026-12-01: "one difficulty mode that's temple run style": the menu offers one Pursuit, Medium's rules,
// starting calm at Heat 1, its bar filling to Heat 5 in about a minute (src/game/pursuit/); Easy and Extreme stay in the engine for old saves and the suite)
const HEAT_START: Record<Difficulty, number> = { easy: 1, medium: 1, extreme: 3 };
// (owner, 2026-12-01, from the seat in Pursuit: "make it where the cop catches up to you too and you cant go to slow or
// you get caught". The Busted rule is the pace: once a unit has caught up (within CHASE.bustM of you on your road), driving under
// the heat's pace fills the Busted meter, twice as fast at a crawl, and BUST_S of it ends the run; it drains when you
// are back over the pace or clear of the unit. Before, it took being under 30 mph with a unit within 15 m, which
// hardly ever happened. The first BUST_GRACE seconds of a run are free: the run starts from a standstill.)
const BUST_S = 3, BUST_GRACE = 8;
export const PACE_MPH = CHASE.pace;   // the speed to hold with a unit on you at each heat (index: the heat)
// The minimum speed (owner's Sunday list, 2026-12-17: "with every heat level, you have to keep a minimum speed limit and
// it gets higher with every heat level"; the numbers are the owner's, not to be changed without him: 50 to 150 mph then,
// and "increase the miles minimum needed by 25mph" on 2026-12-25, so 75 to 175): the floor shows on the speedometer and
// the heat rail; under it for longer than the heat's grace, the Busted meter fills (faster the further under), and back
// over it the meter drains. No floor in the first FLOOR_START_S of a run, for
// FLOOR_CRASH_S after a crash, for FLOOR_HEAT_UP_S after the heat rises (the floor just jumped 25 mph), or while a
// pickup's effect runs. The same for every car (every car holds 175 mph in Pursuit with room to spare, up the
// steepest climbs too: tests/pursuit-crazier.mjs).
export const FLOOR_MPH = [0, 75, 100, 125, 150, 175];
// seconds under the floor before the meter starts to fill, per heat (index: the heat). Heat 5's is longer: the max-heat
// report (control/physics/max-heat-2026-12-20) found a driver boxed in by 65 mph traffic for stretches of several seconds
// (review and repair, 2026-12-21) Heat 4's grace 3 -> 5 s: with 3 s the bot was busted by the floor 6 times in 360 s at
// Heat 4, 12 to 23 s in, where its dips behind 65 mph traffic last about 5 s (PROJECT_OC_PROGRESS.md, Sunday list review)
// (with the floors of 2026-12-25, 25 mph more) each floor keeps the grace its speed had: 125 mph 5 s, 150 mph 8 s, and 175 mph 8 s too
export const FLOOR_GRACE_S = [0, 3, 3, 5, 8, 8];   // 150 mph: 8 s held the bot twice as long as 5 s (PROJECT_OC_PROGRESS.md, Sunday list)
export const FLOOR_START_S = 12, FLOOR_CRASH_S = 4, FLOOR_HEAT_UP_S = 4;
// No floor near a freeway's end: the game itself slows the car there (FreewayReturn's loop, about 49 mph; rejoin() puts
// it back on at 56 mph or less, an off-ramp's end at 27 mph). Off within FLOOR_END_M of a road end with nothing after it,
// on a return loop and on anything but a freeway (ramps, connectors), and for FLOOR_ROAD_END_S after, to get back up.
export const FLOOR_END_M = 450, FLOOR_ROAD_END_S = 10;
// Under the floor the grace counts up; back over it, it counts down this many times as fast (it used to clear in one frame)
export const FLOOR_UNDER_DECAY = 2;
// Heat 5's traffic: how fast it drives at Heat 5, against its own pace (1.8: about 117 mph for a 65 mph car). The
// max-heat report found a driver boxed in by 65 mph traffic, closing at 45 m/s; faster traffic closes slower, and
// nothing vanishes or pops in. Patrol cars keep their own pace. It starts HEAT5_LEAD_S before Heat 5, so the road is
// already moving when Heat 5's floor comes. Chosen with the max-heat bot (tests/max-heat.mjs --only=run); the before
// and after are in PROJECT_OC_PROGRESS.md (Sunday list, minimum speed). Thinning out of sight (0.35 to 0.5 kept) was
// tried first and did not help: the traffic near you, where the boxes happen, stays as it was for the first 20-30 s.
// (with the floors of 2026-12-25, 25 mph more) 1.6 -> 1.8 and Heat 4's 1.3 -> 1.5: half of the 25 mph, so you close on a
// car at the floor 12 mph faster than before instead of 25. Left alone, a fast driver ended against a car in 48% of 200
// runs (40% before) and the Autopilot, which had never touched one in 2,000 rides, touched one or let go badly in 7 of 400
export const HEAT5_TRAFFIC = 1.8;
// (review and repair, 2026-12-21) Heat 4's traffic: faster (1.5: about 97 mph for a 65 mph car) from HEAT5_LEAD_S before
// Heat 4, for the same reason as Heat 5's: the 125 mph floor it had then through 65 mph traffic was the new wall
export const HEAT4_TRAFFIC = 1.5;
const MANUAL_HOLD_S = 4;            // a Q/E or paddle shift holds the gear this long before automatic takes back over
export const TUNNEL_FROM = 250 / MPH;   // Ultra Realism begins here (m/s): the edges, the shake, the muffled sound, the heartbeat (owner, 2026-12-29: "kick in at" ... "250 mph instead")
const REAL_FULL = TUNNEL_FROM + 30 / MPH;   // and is whole here
export const CORNER_PX = [112, 150, 196];
const CITY_GLOW = new THREE.Color(0x46557e);
// (Anaheim neon pass 2) the district's night haze: the fog the tiles fade into, the sky's low glow (Environment.cityGlow)
// (the walking page's NightCity has the same three: onfoot/engine/night-city.ts)
const CITY_HAZE = new THREE.Color(0x182b50), SKY_DAY = new THREE.Color(0x2f6fc0), SKY_NIGHT = new THREE.Color(0x04060e);
const CAR_M = new THREE.Matrix4(), CAR_P = new THREE.Vector3(), CAR_D = new THREE.Vector3();
const WALLED = 'Stopped by SWAT';     // the results card's reason after the SWAT wall
const TWIST = 1.6;                  // rad/s: the most a contact turns your car (one hit's own limit, and now a rub's too)
const PUSH = 0.7;                  // s an ability's push holds the hand off the wheel (PUSH_UP of it on the way up, then the shove); it is back 0.4 s later
const FOV_KICK = 7;                 // a pickup's use: the field of view's kick, degrees (Game.abilityMoment)
const REDUCED_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const HOP_SAY = 2500;              // a hop refusal's reason stays on the HUD's strip and the car's cluster this long (ms)
const VENUE_PINS = [
  { ...LOT_START, label: 'DB' }, { ...BAR_AISLE, label: 'V&V' }, { ...FORECOURT, label: 'OS' },
].filter((p) => !STREETS_CLOSED || p.label === 'V&V');
// the seat view on a portrait screen: its horizontal field of view (degrees), the cap on its vertical base (degrees,
// before the player's setting and the speed's widening) and where the horizon sits (from the top)
const SEAT_HFOV_P = 50, SEAT_VMAX_P = 76, SEAT_HORIZON_P = 0.31, DEG = Math.PI / 180;
// the seat view's widening with speed: flat out it reaches the width it always had (the old +10 and its 4 degrees at
// speed, +14), so the fixed +13 (settings.ts FOV_DEFAULT, 2026-11-24) shows more cockpit at a cruise and the same bonnet
// flat out (the suite's iPhone hood checks are calibrated there)
const SEAT_FOV_FLAT_OUT = 14;
// A hard pull in the picture (owner, 2026-12-21: "faster when accelerating"; owner-refs/briefs/speed-2026-12-21.md: "under
// a hard pull the view widens a little and the seat settles back"). The pull is the car's own acceleration, from
// PULL_FROM m/s² (nothing) to PULL_FULL (all of it), eased in over about an eighth of a second and out over a third.
// From the seat it widens the view by up to PULL_FOV degrees but never past the flat-out stop above, so the bonnet is
// never smaller than it is flat out (the owner's iPhone, 2026-11-16); the hood and chase cameras widen by their own few
// degrees and the chase camera lets the car go PULL_BACK m ahead. Off with reduced motion, like the shake and the dip.
const PULL_FROM = 2.5, PULL_FULL = 8, PULL_FOV = 2.5, PULL_FOV_HOOD = 2, PULL_FOV_CHASE = 2.5, PULL_BACK = 0.3;
// read when it's needed (the Founder Edition's wake-up and reveal), so a change in the system setting is honoured
const motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null, reducedMotion = () => !!motionQuery?.matches;   // (one query, always up to date: nothing made a frame)

export interface Hud {
  rear: { x: number; top: number; w: number; h: number } | null;   // where the rear view is drawn (the HUD frames it)
  speed: number; gear: string; rpm: number; rpmFrac: number; distance: number; score: number; combo: number;
  fps: number; mode: Mode; auto: boolean; cam: string; best: number; overtakes: number;
  road: string; next: string; nextDist: number; wrongWay: boolean; streak: number; bestStreak: number; nearMisses: number; top: number;
  // the round key (Pursuit's pickups): the item held ('' none), or with none held the effect just used while it runs
  ability: string; abilityOn: number; abilityHeld: boolean;
  abilityLeft: number;                     // seconds left of the effect on the key's ring (0: none)
  lock: boolean;                           // Locked In runs: the edges of the picture are green
  abilityFlash: number; abilityColor: string;   // the uses so far (the HUD flashes once per new count) and the item's colour
  tunnel: number; radio: string;
  // the adaptive HUD (U1): the compass bearing the car points along (degrees from north, clockwise), the simulated air
  // temperature (°F) for the clock chip, and which way the next manoeuvre goes for the nav bubble ('' with no route)
  heading: number; tempF: number; turn: Turn;
  // the navigation card (U2): what to do ('Keep right') and the road it leads to; the next exit along this road with its
  // real sign text, and whether it's the one the route takes (on a ramp, with no exits along it, the sign it was taken
  // from); and the destination card: the destination road, how far it
  // is along the route, the time that takes at your pace (s; -1 when you aren't moving enough to say) and the traffic
  // setting (simulated, and labelled so). All '' with no route.
  navAct: string; navTo: string; exitText: string; exitMine: boolean; onSign: string; dest: string; destDist: number; eta: number; traffic: string;
  errand: { exit: string; left: number; dist: number } | null;   // a story errand: its exit, seconds left, metres to its sign (-1 off its road)
  // the camera in use ('back' while looking back) and whether the car's own cluster shows the live speed and gear (the
  // hypercar's display): together they let the HUD drop its duplicate speed in the seat view
  view: CamMode | 'back'; liveCluster: boolean;
  // Pursuit (the scored run since 2026-11-29): the heat (1..5), the patrol cars on you, the nearest one's distance (m;
  // -1 with none), how close you are to being busted (0..1) and the time you've stayed ahead (s); null in Free Drive
  pursuit: { heat: number; cops: number; near: number; bust: number; left: number; escapeLeft: number; escapeProgress: number; block: number; lane: number; tail: number; street?: boolean; goal: string; time: number; pace: number; floor: number; floorOff: boolean; floorUnder: boolean; floorGrace: number;
    // (crazier, 2026-12-21) bar: 0..1 of the way to the next heat; held: s at Heat 5 this run; worth: what a second there is worth (x1 to x5); losing: s until it cools (-1: not losing
    // them); radio: the police radio's one line ('' none); said: its words where the cards don't say it already; haz: the next danger's lanes; wall: s to the SWAT wall once it is called (0 beside it, -1 none); flat: s left without tyres; nitro: s left of the burn, link: its place in a chain; lit: the searchlight has you; jets: s to the pass once called (-1)
    six: boolean; bar: number; held: number; worth: number; idle: boolean; losing: number; radio: string; said: string; haz: Hazard | null; wall: number; flat: number; nitro: number; link: number; lit: boolean; jets: number; pilot: PilotHud | null } | null;   // (pace: the speed to hold, mph; floor: the heat's minimum speed, mph, 0 none; floorOff: no floor for now; floorGrace: s of grace left while under it, -1 not under)
  // the condensed HUD: the brake pedal (0..1; a hard stop wakes the tucked map), the time the sky shows ('12:30 PM') and
  // where the temperature comes from ('simulated'), for the pause screen, the phone and the desktop map caption
  brake: number; clock: string; tempNote: string;
  // following the route (owner, 2026-11-01): Auto-drive offered (a route in Free Drive) and on; and the lane hint
  // before a hand-off: the current road's lanes left to right, '1' for each one the route leaves from ('' with none)
  autoOffer: boolean; autoOn: boolean; lanes: string;
  // the venues (Phase 3a): on one of a venue's exit ramps, its name for the prompt (tap to park there); parked at a
  // venue, its name (Get out replaces the pedals); '' otherwise
  venuePrompt: string; parked: string;
  // Anaheim's streets (owner, 2026-12-15: "make that option appear naturally"): on a freeway in Free Drive, the next
  // exit to the streets ahead ('exit'); on the streets, the way back to a freeway entrance ('entrance'); tap to route.
  // `id` changes only with the exit or the freeway it names, not with the distance in `sub`
  streetPrompt: { id: string; kind: 'exit' | 'entrance'; label: string; sub: string } | null;
  // parked: what happened, plainly ("Drove Orangewood Ave to Lot 57 · automatic parking from the exit"), kept on screen
  parkedNote: string;
  // the OC Hypercar: which tune runs ('' for another car), and its own systems (live only on the Unleashed tune in
  // Free Drive): the tank (0..1, the jump's gas and Ground Lock's), the fans, and the hop's state in a word or two
  tune: string; thrustLive: boolean; tank: number; groundLock: boolean; hop: string;
  // the drift readout (Physics.drift): the body's slip angle in degrees (+ when the nose points left of the way the car
  // travels), whether it counts as a drift now, and the chain's clock in seconds (it holds half a second of grace
  // between slides, so the readout stays up through a transition)
  driftAngle: number; driftOn: boolean; driftTime: number;
  // the run's score meter (bests.ts): a difficulty run's Fastest Minute (the live 60 s average against this device's best
  // on the board the run counts on), or Free Drive's drift readout; kind '' on the menu
  bests: BestsHud;
}
export interface BestsHud {
  kind: Kind | ''; board: Board; diff: Difficulty | '';
  avg: number; t: number; full: boolean; runBest: number;          // Fastest Minute: the live average, seconds in the window, whether it is a full 60 s, the run's best
  cleanMiles: number;
  angle: number; chain: number; chainT: number; chainBest: number; // Drift: the slip angle, the running chain's points and seconds, the run's best chain
  best: number;                                                    // this device's best on the board (before this run)
  counts: boolean;                                                 // false: the run no longer counts (nothing eases a run's traffic since 2026-12-22: TRAFFIC_REACH)
}
// what a run's end says about its score (the end-of-run card, App.tsx BestsCard)
export interface RunBests {
  kind: Kind; diff: Difficulty | null; board: Board; value: number;    // this run's score on its board (0: no full minute, or no chain); diff null: Free Drive's Best drift
  counted: boolean; why: string;                                   // false: the run did not count, and why
  placed: Placed | null;
}
export type Turn = 'left' | 'right' | 'ahead' | '';
// signs that are no way off to a place (a weigh station, a rest area, a vista point): never a home's nearest exit
const NOT_AN_EXIT = /weigh|inspection|rest area|vista point|scales?\b/i;

// the garage's showroom: whether a stage frame really drew (the room's lit turntable and light bars are in every real
// frame, so its brightest pixels are bright whatever the car's paint; a blank or not-yet-ready frame is near black)
let litProbe: HTMLCanvasElement | null = null;
function frameLit(cv: HTMLCanvasElement) {
  const p = litProbe ??= Object.assign(document.createElement('canvas'), { width: 32, height: 18 });
  // (no 2D context: iOS Safari past its total canvas memory hands out none. A picture that can't be checked is never
  // taken for a drawn one: owner, 2026-12-21, the menu's cars kept as empty stills; Game.renderStills)
  // (and the probe canvas that got none is let go, so the next check makes a new one once the memory is back)
  const g = p.getContext('2d', { willReadFrequently: true }); if (!g) { litProbe = null; return false; }
  g.clearRect(0, 0, 32, 18); g.drawImage(cv, 0, 0, 32, 18);
  const d = g.getImageData(0, 0, 32, 18).data; let sum = 0, max = 0;
  for (let i = 0; i < d.length; i += 4) { const l = ((d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) * d[i + 3]) / 255; sum += l; if (l > max) max = l; }
  return max > 60 && sum / (d.length / 4) > 8;
}
// the empty showroom, drawn in 2D for a car view whose car has not been rendered yet (the first open of the garage):
// the stage's room, its lit turntable and light bars, so the card is never a black box while the stage is built
function emptyShowroom(g: CanvasRenderingContext2D, w: number, h: number) {
  const bg = g.createRadialGradient(w * 0.5, h * 0.72, 0, w * 0.5, h * 0.72, w * 0.62);
  bg.addColorStop(0, '#1c2a38'); bg.addColorStop(0.55, '#0b1118'); bg.addColorStop(1, '#030507');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(235,244,255,0.85)';
  for (const x of [0.16, 0.38, 0.62, 0.84]) g.fillRect(w * x - w * 0.004, 0, Math.max(2, w * 0.008), h * 0.34);
  const cx = w * 0.5, cy = h * 0.7, rx = w * 0.4, ry = h * 0.1;
  const disc = g.createLinearGradient(0, cy - ry, 0, cy + ry);
  disc.addColorStop(0, '#2a3d4f'); disc.addColorStop(1, '#101a24');
  g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = disc; g.fill();
  g.lineWidth = Math.max(1.5, w * 0.005); g.strokeStyle = 'rgba(170,215,255,0.9)'; g.stroke();
  const glow = g.createLinearGradient(0, cy, 0, h);
  glow.addColorStop(0, 'rgba(120,180,235,0.35)'); glow.addColorStop(1, 'rgba(120,180,235,0)');
  g.fillStyle = glow; g.fillRect(cx - rx, cy, rx * 2, h - cy);
}
// a real exit on a carriageway, for "start at your exit" (key goes into Settings.exit)
export interface Exit { key: string; text: string; s: number; mi: number; side: 'L' | 'R' }
// what a feedback report says about the device and this drive: nothing personal, nothing sent by the game
export interface Report {
  version: string; host: string; ua: string; screen: string; pointer: 'touch' | 'mouse'; cores: number; memoryGB: number | null; gpu: string;
  quality: string; adaptive: boolean; pixelRatio: number; buffer: string; fps: number; calls: number; tris: number; textures: number;
  mode: Mode; attract: boolean; road: string; mph: number; density: string; cars: number; runSeconds: number;
  time: string; weather: string; ultra: boolean;
}
export interface Result {
  bests?: RunBests;
  mode: Mode; score: number; distance: number; overtakes: number; top: number; reason: string; road: string; best: number; newBest: boolean; time: number;
  nearMisses: number; bestStreak: number; collisions: number; board: Leaderboard;
  // the car the run was in and, for the OC Hypercar, its tune ('Unleashed' in Free Drive, 'Race tune' in the scored
  // modes; '' for every other car): the run card marks the Founder Edition's runs
  car: string; tune: string; edition?: 'standard';   // 'standard': the earned OC Hypercar (the run card then has no Founder Edition badge)
  jobs?: { from: string; job: string; credits: number }[];   // story jobs this run completed (story.ts), already paid
  // what the run added to the miles, Road Points and cash (progress.ts), and where Founders' Road stands
  progress?: { miles: number; points: number; cash: number; founders: string; badges: string[] };
  streetGoal?: number;
  bestClean?: number;
  pursuit?: { heat: number; time: number; goals: number; combo: number; evaded: number; goal: string };      // a Pursuit run: the heat it reached and how long you stayed ahead (s)
  found?: { gems: number; cash: number };        // gems and silver ones found on the road (pursuit/finds.ts)
  adContinued?: boolean;                         // the app build: continued with an ad after a bust (no board, no bests)
  testRide?: boolean;                            // the owner's test ride of the loop track: nothing of it was saved
}
/** Where the player is. Derived from the game's own state (Game.stage), never set. 'menu': the attract drive, the
 *  controls do nothing. 'playing': a drive that obeys the controls (or one being prepared behind the loading screen). */
export type Stage = 'menu' | 'playing' | 'paused' | 'over' | 'foot';
/** The 3D context: fine; lost, coming back; lost and not back after GFX_WAIT_MS (only a reload helps); back, with a
 *  note the player has not answered yet. */
export type Graphics3D = 'ok' | 'lost' | 'stuck' | 'back';
const GFX_WAIT_MS = 6000;
/** the power-ups Pursuit puts on the road: the three you hold and use, and the ones that go off as you take them */
export type PowerId = AbilityId | 'nitro' | 'pilot' | 'loop';
export interface GameEvents {
  hud: (h: Hud) => void;
  // a pop-up notice (src/ui/noticeQueue.ts): kind good / bad / info; prio orders it in the one queue (critical > result >
  // reward > tip), and when left out follows the kind (bad is critical, good a reward, info a tip)
  toast: (text: string, kind?: 'good' | 'bad' | 'info', prio?: 'critical' | 'result' | 'reward' | 'tip') => void;
  /** a power-up was just taken; true when the screen says what it does (its first time, src/ui/powerTips.ts) */
  power?: (id: PowerId) => boolean;
  /** Heat 6 begins: the frame the picture stopped on, for the comic page (src/ui/ComicPage.tsx) */
  comic?: (shot: HTMLCanvasElement | null, secs: number) => void;      // (null: the drive goes on)
  over: (r: Result) => void;
  /** where the player is: the one source of truth for the interface (Game.stage). The App shows this, never its own guess */
  stage: (s: Stage) => void;
  /** the loading screen on or off; `progress` (0..1) when the work is measured, else the bar runs on its own */
  loading: (on: boolean, text?: string, progress?: number) => void;
  /** the 3D context (Game.context3D); `note` says what the game did about a loss (a step down to Retro Low) */
  graphics: (g: Graphics3D, note: string) => void;
  /** the game changes a setting the way Settings does (the App's state and the save): a lost context's step down */
  settings?: (patch: Partial<Settings>) => void;
  hudToggle: (show: boolean) => void;
  corner: (mode: Settings['corner']) => void;
  /** on foot at a venue (the game's UI hides; the venue's page is up) or back in the car */
  foot?: (on: boolean) => void;
  /** Pursuit's intro (pursuitIntro.ts): a shot is up ('full', or 'still' for reduced motion), the HUD fades in ('hud'),
   *  a retry's flash of the lights ('flash'), or it is over and the player has control ('off') */
  intro?: (phase: IntroPhase) => void;
  /** the free Ultra try's last second was driven: the picture goes back to Retro Low, the drive goes on */
  tryOver?: () => void;
}

const UNDER_COVER_MS = 600;   // the menu's settling time before the covered scene's programs and its one frame (drawUnderCover): past the loading screen's fade

/** a store finish on the showroom's car: the paint entitlement's id, its colour, its finish numbers, its calipers */
export interface StageLook { id: string; hex: number; finish: PaintFinish; caliper?: CaliperLook }
// (rim: the wheel style the stage's car wears; the garage's Paint & Wheels view shows a rim pick live, 2026-12-02)
// (body: the body fitted over it, ultra/atelier.ts; near: in the queue of pictures to make, how far its card is from the middle one; asked:
// asked for by something that isn't a card, so no card's going takes it off the queue)
interface StageShow { trim: CarFinish; car: string; paint: number; std: boolean; look?: StageLook; rim?: WheelStyle; own?: boolean; body?: Body; near?: number; asked?: boolean }
/** a car in a look, as a card shows it (src/ui/CarPicture.tsx): the garage paint picked for it, a store finish over it, its
 *  rims (its saved ones when unset). `own`: the car you drive shows its equipped garage lighting. `fit`: a body fitted to
 *  it (the OC Vespera) covers it, as it does on the road. `body`: this body, fitted or not (the garage gives each its own card) */
export interface CarLook { car: string; paint: number; look?: StageLook | null; rim?: WheelStyle; own?: boolean; fit?: boolean; body?: Body }
/** stepping out, the cabin is drawn through its open doorway until the eye is this far past the skin, metres: past the
 *  swap, so the cockpit you just left never turns into the outside view's stand-ins while you look along the car. The
 *  Vespera (a coach-built body whose seat view is its donor's cabin) turns into its own body and cabin on the way,
 *  before the swap: the walking pages park that one */
const CABIN_TILL = 1, COACH_TILL = 0.16;
const ROVENTE_CAR = 'rossini-scarlatta';
export class Game {
  readonly renderer: THREE.WebGLRenderer;
  /** a phone or a desktop (render/budget.ts): a phone takes the memory caps on High and Ultra */
  readonly dev: DeviceClass;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly skyCam = new THREE.PerspectiveCamera(50, 1, 5, 2500);
  readonly input: Input;
  readonly audio = new AudioEngine();
  readonly soundtrack = new Score(this.audio);     // Pursuit's music
  readonly menuMusic = new MenuMusic(this.audio);  // the home screen's (owner, 2026-12-07: "Midnight Grid")
  // the menu is up (owner, 2026-12-28: "Make sure the music loads when the main menu starts"): its music is fetched, decoded and
  // set playing straight away. A browser that keeps a page silent until it is touched lets it out at the first touch (pageSound.ts)
  private menuSound() {
    if (!this.attract || this.starting || !this.settings || this.settings.pursuitMusic <= 0) return;
    this.menuMusic.setVolume(this.settings.pursuitMusic); this.menuMusic.warm();
    this.menuTouch();
  }
  private menuTouch = () => {
    if (!this.attract || !this.settings || this.settings.pursuitMusic <= 0) return;
    if (!this.audio.ready) {
      this.audio.start(); if (!this.audio.ready) return;
      this.audio.vol = { master: this.settings.master, engine: this.settings.engine, ambient: this.settings.ambient }; this.audio.applyVolumes();
      this.audio.silence();
    }
    this.menuMusic.setVolume(this.settings.pursuitMusic); this.menuMusic.play();
  };
  private heat5For = 0;                       // s since Heat 5 came
  private hotLow = false;                     // a heat song is on, low, under a shouted line
  private scoreHot = false;                   // the police are close (or the Busted meter is rising): the second track
  private env: Environment;
  net!: Network;
  private streetChase?: StreetChase;
  private outing?: ActivityRun;
  private receipt?: { view: ActivityView; until: number };
  get activity() {
    if (this.outing) return this.outing.view(this.phys);
    if (!this.receipt || this.receipt.until <= this.time || !this.city || this.venueState) return null;
    return this.receipt.view;
  }
  activityBest(id:string) { return activityBest(id, hasRaceTune(this.carId) ? 'unleashed' : 'open'); }
  get nearbyActivity() {
    if (!this.city || this.outing || this.tag || this.mode !== 'free' || this.attract || this.over ||
        this.routeName || this.venueState || this.ghostRun || this.autoDrive) return null;
    const p=this.phys;
    if (Math.hypot(p.vx,p.vy)>1) return null;
    return ACTIVITY_ROUTES.find(({points:[a]}) =>
      Math.hypot(p.x-a.x,p.z-a.z)<14 && Math.cos(p.psi-a.h)>.7) ?? null;
  }
  joinActivity(id:string) {
    const route=this.nearbyActivity;
    if (!route || route.id!==id) return false;
    this.receipt=undefined;
    this.outing=new ActivityRun(route,this.boardNow());
    this.input.clear();
    return true;
  }
  exitActivity() {
    this.receipt = undefined;
    if (!this.outing) return;
    this.outing = undefined;
    this.input.clear();
  }
  retryActivity() {
    const result=this.activity;
    if (!result || result.phase!=='complete' || this.mode!=='free' || this.over || this.attract || this.autoDrive) return;
    this.receipt = undefined;
    this.outing = new ActivityRun(result.route,this.boardNow());
    this.outing.phase = 'return';
  }
  private settleActivity(run: ActivityRun) {
    if (this.outing!==run || !run.finished) return;
    const reward = run.settle(this.unpaid);
    if (reward) this.profile.reward(0,reward);
    // Freeze the result only. Ending the assignment now also frees navigation,
    // the next venue, parking and the map while the result is still visible.
    this.receipt = {view:run.view(this.phys),until:this.time+10};
    this.outing = undefined;
  }
  async activityPhoto() {
    const run=this.outing;
    if (!run || this.paused || this.photo || run.phase!=='photo') return false;
    // Reuse the camera and canvas for one shutter frame. Shoot back towards
    // the landmark from the opposite side of the car, whatever its heading.
    const rig=this.photo=new PhotoRig(this.camera), p=this.phys;
    const look=run.route.photoLook;
    if (look) rig.azimuth=Math.atan2(p.x-look.x,p.z-look.z)-p.psi;
    rig.height=2.35;
    try {
      this.updateCamera(0);
      this.draw(performance.now(),0);
      const source=this.renderer.domElement, c=document.createElement('canvas');
      const scale=Math.min(1,1920/Math.max(source.width,source.height));
      c.width=Math.round(source.width*scale); c.height=Math.round(source.height*scale);
      const ctx=c.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(source,0,0,c.width,c.height);
      if (!run.shutter()) return false;
      this.settleActivity(run);
      // Saving is optional. The drive earns the reward even on a device
      // without file export, and a cancelled share never pays a second time.
      const receipt=this.receipt;
      void shareImage(c,'oc-ultra-photo.png').catch(()=>'failed').then(outcome=>{
        if (outcome==='failed' && receipt===this.receipt) this.ev.toast('Photo taken · Save unavailable','info','result');
      });
      return true;
    } finally { rig.restore(); this.photo=null; }
  }
  // ------------------------------------------------------------------------------------------ Cops & Robbers
  // (owner, 2026-12-21: "make the 3rd game - cops and robbers and make it super easy and fast paced and fun to play";
  // owner-refs/briefs/cops-and-robbers-2026-12-21.md.) Tag with cars on Anaheim's streets, in Free Drive: whoever holds
  // the cash bag banks cash every second, the other driver splashes it loose and grabs it. 90 s against one computer
  // driver (TagBot.ts), the rules in copsRobbers.ts. It starts in place (no loading, no fade) from the activities panel
  // when you are on a street, or from the menu's third card, which lands on the Platinum Triangle's streets. The result
  // card shows over the live drive; AGAIN starts the next round where you are; ignored for 8 s it leaves you in Free
  // Drive, same car, same street. Credits: a win 40, a loss 20, paid once a round, and only after 60 s of your own
  // driving with no Auto-drive and no ad-continued run. The on-foot stash at Diamond Boulevard is the brief's step 7:
  // the arena already holds that lot, and its lot is exempt from the venue-road handover (copsRobbers.ts handsOver).
  // First person and paint (owner, 2026-12-21: "a pov type of video game pursuit ... the gun isn't actually a gun";
  // owner-refs/briefs/cops-robbers-pov-2026-12-21.md): the whole round is seen from the seat, both sides lob paint from a
  // mitt (splash.ts, splasher.ts, splashView.ts), three splashes pop the bag and a grab flips the roles. A touch does
  // nothing. The first round ever opens as Cop against an easier driver and teaches with three lines on the windscreen.
  private tag: {
    set: ReturnType<typeof ladder>; footTime: number; drive: TagDrive; rules: TagRules; bot: TagBot; ring: Ring; first: Side;
    paint: Splash;
    /** the first round ever on this device: the easier driver and the three lines */
    lesson: boolean;
    /** the line on the windscreen (one at a time) and its seconds left */
    line: string; lineT: number; step: number;
    /** counts for the HUD: splashes on you, splashes you landed */
    onMe: number; onIt: number;
    /** your speed limit while splashed as Cop (m/s) */
    cap: number;
    /** seconds until the Cop's siren wails again */
    siren: number;
    /** the player's own view, given back after the round */
    cam: CamMode;
    manual: number; auto: boolean; notices: number; outSaid: boolean; paid: number;
    random: () => number;
    result: null | { set: ReturnType<typeof finishSet>; win: boolean; you: number; rival: number; streak: number; best: number; newBest: boolean; credits: number; why: string; left: number };
    /** the stash's beacon height (the lot's ground); the "+$500 · +0:15" chip's seconds left back in the car */
    stashY: number; bonus: number;
    /** the big moment on the windscreen (tagMoment), its seconds left, and the clocks of the beat and the ticks */
    bank?: { at: number; by: Side; cash: number };
    moment: { n: number; text: string; cash: number; good: boolean } | null; momentT: number; beatT: number; tickAt: number;
    /** a stop at Diamond Boulevard (parked, on foot, back): where the Cop waits, its trip there while you walk */
    visit: null | {
      door: ReturnType<typeof lotDoor>; from: { x: number; z: number }; eta: number; t: number;
      took: boolean; lost: boolean;
      /** the round for the walking page, and whether the computer has got out there */
      round: FootRound | null; arrived: boolean; showT: number;
      /** the computer played on foot (not the wait at the lot entrance), and how far it is from its car (s) as you sit back in */
      walked: boolean; back: number;
      /** seconds left of your own play on foot (walking or splashing starts it over) */
      active: number;
    };
    /** the computer is on its way back to its car after a chase on foot: seconds until it is on the street again */
    back: number; backAt: ReturnType<typeof lotDoor>;
  } | null = null;
  /** (tests) no way in for the computer on foot: the Cop waits at the lot entrance, as before 2026-12-22 */
  tagNoPath = false;
  /** your own camera, given back once you are in the car again (a round that ended while you walked) */
  private tagCam: CamMode | null = null;
  private tagFirst: Side = 1;   // (the first round opens as Cop: the first splash comes sooner)
  // notices held while a round is live (critical, result and the break reminder), shown when its result card is up
  private tagHeld: [string, 'good' | 'bad' | 'info' | undefined, 'critical' | 'result' | 'reward' | 'tip' | undefined][] = [];
  private tagFlush() {
    const held = this.tagHeld; this.tagHeld = [];
    for (const [text, kind, prio] of held) this.ev.toast(text, kind, prio);
  }
  // the two-tune rule (CLAUDE.md "Never sell power"; the brief's must-fix 1): a round is scored, so the paid cars run
  // their race tune in it (no Unleashed thrust), and get their Free Drive tune back after. No jump in speed: capped to
  // the race tune's top on the way in, never raised on the way out
  private tagTune(race: boolean) {
    const c = carById(this.driving), mode = race ? 'tag' : this.mode;
    if (!c.race) return;
    this.carGrip = applyCar(c, mode);
    this.earnCap = earnCapFor(c, mode);
    if (race) {
      this.setHyper(false);
      const top = this.carTop(), p = this.phys;
      if (p.vx > top) p.vx = top;
    } else this.setHyper(tuneFor(c, mode).ability === 'hyper');
  }
  private readonly tagBeat = new TagBeat();
  readonly tagMarks = new TagMarks();
  /** the toasts the rounds have shown (the suite's "at most 3 notices a round") */
  tagNotices: string[] = [];
  /** a round can start here: Free Drive on an Anaheim street, driving yourself. Not on a venue road that hands the bag
   * over; Diamond Boulevard's lot (Lot 57) is part of the arena and exempt from that rule (copsRobbers.ts handsOver), so a
   * round can start there too: the computer's car comes in from the streets */
  get tagHere() {
    if (!this.city || this.mode !== 'free' || this.attract || this.over || this.venueState || this.autoDrive || this.ghostRun) return false;
    const link = this.city.graph.links[Math.floor((-this.path.id - 1) / 2)];
    return !!link && !handsOver(link.label);
  }
  // a round's own notice: one line on the windscreen (TagHud.tsx), at most TAG.NOTICES a round
  private tagSay(text: string, seconds = 4) {
    const t = this.tag;
    if (!t || t.notices >= TAG.NOTICES) return;
    t.notices++; this.tagNotices.push(text);
    t.line = text; t.lineT = seconds; this.hudT = 0;
  }
  /** the paint in the world (three draw calls) and each side's body for it, made once */
  readonly splashView = new SplashView();
  private readonly tagMe: SplashBody = { x: 0, y: 0, z: 0, v: 0, h: 0 };
  private readonly tagIt: SplashBody = { x: 0, y: 0, z: 0, v: 0, h: 0 };
  private readonly tagSides: [SplashBody, SplashBody | null] = [this.tagMe, null];
  private readonly tagActors: [Actor, Actor] = [{ x: 0, z: 0, y: 0, v: 0, venue: false }, { x: 0, z: 0, y: 0, v: 0, venue: false }];
  private readonly tagSpots = [0, 1, 2].map(() => ({ x: 0, y: 0, z: 0 }));   // (the marks: the rival, the drop, the stash)
  private readonly tagHold: [boolean, boolean] = [false, false];
  private readonly tagNest = new THREE.Vector3();
  /** the SPLASH button (or F, Enter, the pad's right bumper) went down: one ball */
  splashTap() { const t = this.tag; if (t && !t.result && !t.visit && !this.paused) t.paint.tap(0); }
  private readonly tagAt = (i: number, x: number, y: number, z: number) => { const o = this.tagSpots[i]; o.x = x; o.y = y; o.z = z; return o; };
  /** the two drivers can lob at each other: on the same street or two that meet, so never through a building */
  private tagClear(other: Path) {
    const g = this.city?.graph; if (!g) return false;
    const a = g.links[Math.floor((-this.path.id - 1) / 2)], b = g.links[Math.floor((-other.id - 1) / 2)];
    // (one street by name: a wide one is two one-way links, a carriageway each, that share no junction, and across the
    // median nothing is in the way; the Cop drove by at 17 m and neither side could splash, 2026-12-22)
    if (a && b && a.label && a.label === b.label) return true;
    return !!a && !!b && (a === b || a.from === b.from || a.from === b.to || a.to === b.from || a.to === b.to);
  }
  private tagBodies() {
    const t = this.tag!, p = this.phys, u = t.bot.unit, me = this.tagMe, it = this.tagIt, n = this.tagNest;
    me.x = p.x; me.z = p.z; me.y = p.y - p.altitude; me.v = p.vx; me.h = p.psi;
    // (the scoop's place as last drawn; none yet, or the car has since moved on without a frame: over the car)
    if (n.lengthSq() > 0 && Math.hypot(n.x - p.x, n.z - p.z) < 4) { me.sx = n.x; me.sy = n.y; me.sz = n.z; } else me.sx = me.sy = me.sz = undefined;
    if (u) { it.x = u.x; it.z = u.z; it.y = u.y; it.v = u.v; it.h = u.h; }
    this.tagSides[1] = u ? it : null;
    return this.tagSides;
  }
  private tagPaint(dt: number) {
    const t = this.tag!, s = t.paint, u = t.bot.unit;
    // (the first round: how to splash, once the gold car is in reach and a ball can land)
    if (t.lesson && t.step === 0 && s.fair[0]) { t.step = 1; this.tagSay(`${this.tagTouch ? 'Tap SPLASH' : 'Press F'}: 3 splashes pop the bag`, 6); }
    if (this.input.takeSplash()) s.tap(0); // input since the last drawn frame
    const bodies = this.tagBodies();
    this.tagHold[0] = this.input.splashHeld;
    if (t.bot.splash(dt, s.fair[1])) s.tap(1);
    for (const e of s.step(dt, bodies, this.tagHold, !!u && this.tagClear(u.path))) {
      if (e.kind === 'launch') {
        if (e.by === 0) { this.car.splasher.flick(); haptic([8]); }
        this.audio.bloop(e.by === 0 ? 1 : 0.35);
      } else if (e.kind === 'land') {
        const m = s.marks[(s.lastMark)]; this.splashView.burst(m.x, m.y, m.z, e.by, 0, 0, 7);
        this.audio.splat(e.by === 0 ? 0.35 : 0.25);
      } else if (e.kind === 'splash') {
        this.hudT = 0;
        const b = bodies[e.by === 0 ? 1 : 0]!;
        if (e.by === 0) {
          t.onIt++; t.bot.splashed = true;
          this.splashView.burst(b.x, b.y + 0.9, b.z, 0, Math.sin(b.h) * b.v, Math.cos(b.h) * b.v, 14);
          this.audio.splat(1, e.count); haptic([14]);
          if (t.lesson && t.step === 0) { t.step = 1; this.tagSay('3 splashes pop the bag', 5); }
        } else {
          t.onMe++; this.audio.splat(0.8); haptic([22]);
          if (e.slow) t.cap = Math.max(4, this.phys.vx * SPLASH.SLOW);
        }
      } else if (e.kind === 'pop') {
        this.hudT = 0; this.audio.pop3(); haptic([10, 30, 20]);
        if (t.lesson && e.by === 0 && t.step < 2) { t.step = 2; this.tagSay('Grab the bag, then run', 5); }
      } else if (e.kind === 'back') { this.hudT = 0; this.audio.thump(3); }
      else this.tagEvent(e);
      if (this.tag !== t) return;
    }
    // splashed as the Cop: 80 % of the speed you had, for a second (a limit in the round, never the car's handling)
    if (s.slow[0] > 0 && this.phys.vx > t.cap) this.phys.vx = Math.max(t.cap, this.phys.vx - 16 * dt);
  }
  /** (tests) what the paint is doing: the count on the bag, the tank, whether you have the other side in reach */
  splash() {
    const t = this.tag; if (!t) return null;
    const s = t.paint;
    return { count: s.count, tank: s.tank[0], fair: s.fair[0], fairOnYou: s.fair[1], loose: s.bag.on, bag: s.bag.on ? { x: s.bag.x, z: s.bag.z } : null, launched: [...s.launched], landed: [...s.landed],
      balls: s.balls.filter((b) => b.on).length, marks: s.marks.filter((m) => m.life > 0).length, slow: [...s.slow], pops: s.pops, worn: this.car.splasher.worn, tris: this.car.splasher.tris };
  }
  /** start a round where you are (the activities panel's "Cops & Robbers here", AGAIN); false where it cannot */
  startTag() {
    if (!this.tagHere || !this.city) return false;
    const own = this.tag?.cam ?? this.cam;   // (AGAIN stays in the seat; the view given back in the end is still the player's)
    const redo = this.tag && !this.tag.result ? this.tag.first : undefined;
    if (this.tag) this.tag.cam = 'cockpit';
    this.endTag();
    this.exitActivity();
    this.errand = null; this.pendingErrand = null;
    const p = this.phys;
    // the arena: the Platinum Triangle's (with Diamond Boulevard's lot) when you are in it, else 400 m round you
    const ring: Ring = Math.hypot(p.x - ARENA.x, p.z - ARENA.z) < TAG.RING - 60 ? { ...ARENA, r: TAG.RING } : { x: p.x, z: p.z, r: 400 };
    // (Restart in the middle of a round starts that round again, your side the same)
    if (redo !== undefined) this.tagFirst = redo;
    const first = this.tagFirst;
    this.tagFirst = first === 0 ? 1 : 0;
    const rules = new TagRules(first, ring);
    rules.mode = 'splash';
    const lesson = !tagTaught(), set = ladder();
    const bot = new TagBot({ graph: this.city.graph, traffic: this.city.traffic }, this.traffic, first === 0 ? 'cop' : 'robber', ring, lesson ? FIRST_TUNE : pace(set, TUNE));
    let seed = (this.starts * 7919 + Math.floor(this.time * 1000)) >>> 0;
    const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    // the Diamond Boulevard stash (step 7): once a round, where the ring holds it
    if (rules.inRing(STASH_AT.x, STASH_AT.z)) rules.stash = { ...STASH_AT };
    const lot = this.city.graph.links.find((l) => l.label === LOT57_ROAD)?.path();
    const paint = new Splash(rules, random);
    paint.scatter[1] = bot.tune.scatter;
    this.tag = { set, footTime: 0, drive: new TagDrive(), rules, bot, ring, first, paint, lesson, line: '', lineT: 0, step: 0, onMe: 0, onIt: 0, cap: 0, siren: 0, cam: own, manual: 0, auto: false, notices: 0, outSaid: false, paid: 0, random, result: null,
      stashY: lot ? lot.at(lot.len / 2, 0).y : 45, bonus: 0, moment: null, momentT: 0, beatT: 0, tickAt: 10, visit: null, back: 0, backAt: null };
    this.tagNotices = [];
    this.tagTune(true);
    // from the seat for the whole round, on the camera's own half-second blend; the mitt comes up with it
    this.setCam('cockpit', true);
    this.tagNest.set(0, 0, 0);
    this.endAbility(); this.car.setGuard('splash');
    this.input.splashLive = true; this.input.dropSplash();   // (only the paint's own press: a thumb on GAS stays on it through AGAIN)
    bot.enter(this.view(), true);
    this.tagDrop();
    this.audio.thump(3);
    this.tagSay(first === 0 ? 'You have the bag: run!' : lesson ? `Hold ${this.tagTouch ? 'GAS' : 'W'}: catch the gold car` : '3 splashes pop the bag', lesson && first === 1 ? 14 : 4);
    if (lesson && first === 0) this.tag.step = 1;
    return true;
  }
  private get tagTouch() { return this.input.touch.active || !!matchMedia?.('(pointer: coarse)').matches; }
  /** the result card's AGAIN: the next round from where you are (the other side holds the bag first) */
  tagAgain() {
    if (!this.tag?.result || !this.startTag()) return false;
    // A late frame must not charge the new round for time spent on the card.
    // Keep the pose, velocity and a thumb on GAS.
    this.last = performance.now(); this.acc = 0;
    return true;
  }
  /** leave a round (no pay unless it had finished): the patrol car off the street */
  endTag() {
    const t = this.tag;
    if (!t) return;
    t.bot.leave();
    this.city?.traffic.release();
    this.tag = null;
    this.tagFootStop();
    this.tagBeat.stop(); this.tagMarks.hide(); this.splashView.hide(); this.audio.sirenStop();
    this.car.setGuard(null); this.input.splashLive = false;
    if (this.cam === 'cockpit' && t.cam !== 'cockpit') { if (this.venueState) this.tagCam = t.cam; else this.setCam(t.cam, true); }   // (your own view back, on the same blend)
    this.tagTune(false);
    this.tagFlush();
  }
  /** (tests) the bag moves as if the Cop had touched the Robber */
  forceTag() {
    const t = this.tag;
    if (!t || t.result) return false;
    const by = t.rules.cop;
    t.rules.cash[by] += TAG.TAG_BONUS; t.rules.holder = by; t.rules.grace = TAG.GRACE; t.rules.swaps++; t.paint.clear();
    this.tagEvent({ kind: 'tag', by });
    return true;
  }
  // the next cash drop: on a street in the arena, 80-180 m from the Robber and not behind them (not a venue road, not a ramp)
  private tagDrop() {
    const t = this.tag, g = this.city?.graph;
    if (!t || !g || t.rules.drop) return;
    t.drive.nextDrop = t.rules.t + .25; // retry off the physics clock when no street fits
    const p = this.phys, holder = t.rules.holder === 0 ? { x: p.x, z: p.z, h: p.psi, path: this.path, s: p.s, d: p.d } : t.bot.unit;
    const point = holder && nextCash(g, holder, t.ring, t.random);
    if (point) { t.rules.drop = point; this.tagDropY = point.y; }
  }
  private tagDropY = 0;
  // The round's big moments (the fun pass, 2026-12-22): the bag won or lost, the Cop shaken off, a cash drop. A few words
  // and the money on the windscreen for 1.2 s (in the one line's place, not a notice), the screen's flash in the side's
  // colour, the pickups' field-of-view kick for the two best, a sting and a buzz. With reduced motion: no flash, no kick.
  readonly tagMoments: string[] = [];
  private tagFlash = '';
  private tagMoment(text: string, cash: number, good: boolean, kick = false) {
    const t = this.tag; if (!t || t.visit) return;   // (on foot the walking page shows its own)
    t.moment = { n: (t.moment?.n ?? this.tagMoments.length) + 1, text, cash, good }; t.momentT = 1.2; this.hudT = 0;
    this.tagMoments.push(text); if (this.tagMoments.length > 40) this.tagMoments.shift();
    this.tagFlash = good ? '#ffb51f' : '#2f8dff'; this.abilityFlash++;
    if (kick && !REDUCED_MOTION) this.fovKickT = 0;
  }
  // what you hear closing in: the Robber's heart while the Cop is within TAG.HOT_M, quicker as it gets nearer, and a tick
  // for each of the last ten seconds
  private tagTension(dt: number, d: number) {
    const t = this.tag!, r = t.rules;
    t.beatT -= dt;
    if (r.holder === 0 && !t.paint.bag.on && d < TAG.HOT_M && this.phys.vx > TAG.MOVING) {
      if (t.beatT <= 0) { const k = clamp(1 - (d - 6) / (TAG.HOT_M - 6), 0, 1); t.beatT = 0.8 - 0.38 * k; this.audio.beat(k); }
    } else t.beatT = Math.min(t.beatT, 0);
    if (r.left > 10) t.tickAt = 10;   // (the stash adds time: the count starts again)
    else if (r.left <= t.tickAt && r.left > 0) { t.tickAt = Math.ceil(r.left) - 1; this.audio.tick(t.tickAt < 3 ? 1 : 0); }
  }
  private tagEvent(e: TagEvent) {
    const t = this.tag;
    if (!t) return;
    const loud = !!this.raf;   // (on foot the drive's sound sleeps, and what is asked of it then would all play at once later: the walking page plays its own)
    if (e.kind === 'tag' || e.kind === 'handover') {
      this.hudT = 0; t.paint.clear();
      if (t.line === 'Grab the bag, then run') t.line = '';   // (it has been grabbed)
      t.bot.setRole(t.rules.holder === 1 ? 'robber' : 'cop');
      if (loud) this.audio.thump(e.kind === 'tag' ? 6 : 3);
      const mine = t.rules.holder === 0, bonus = e.kind === 'tag' ? TAG.TAG_BONUS : 0;
      if (loud) this.audio.tagSting(mine);
      this.tagMoment(mine ? 'You got the bag! Run!' : 'Bag gone! Get it back', mine ? bonus : 0, mine, mine);
      haptic(mine ? [30, 40, 60] : [40]);
      t.rules.drop = null; this.tagDrop();   // a new drop for the new Robber
      if (e.kind === 'tag' && e.door && t.visit) t.visit.lost = true;
    } else if (e.kind === 'bank') {
      t.bank = { at: t.rules.t, by: e.by, cash: e.cash };
    } else if (e.kind === 'drop') {
      if (loud) this.audio.pickup();
      if (t.rules.holder === 0) { this.tagMoment('Cash!', TAG.DROP, true); haptic([12]); }
      t.drive.nextDrop = t.rules.t + 4;
    } else if (e.kind === 'shake') {
      if (e.by === 0) { if (loud) this.audio.shook(); this.tagMoment('Shook the Cop!', TAG.SHAKE, true, true); haptic([12, 30, 12]); }
    } else if (e.kind === 'stash') {
      if (t.visit) t.visit.took = true;
      if (loud) this.audio.pickup();
      haptic([12, 40, 12]);
    } else if (e.kind === 'last') {
      this.tagSay('Last 15: double cash', 3);
    } else if (e.kind === 'end') {
      if (t.result) return;
      // Coasting through a restart or being bumped by traffic is not participation.
      const idle = !t.drive.played && !t.manual;
      if (idle) { t.rules.cash[0] = 0; t.rules.winner = 1; }
      const win = !idle && e.winner === 0, you = Math.round(t.rules.cash[0]), rival = Math.round(t.rules.cash[1]);
      // credits once a round: 60 s of your own driving, never with Auto-drive or on an ad-continued run
      const continued = this.unpaid;
      const why = t.auto ? 'Auto-drive · no credits' : continued ? 'Continued run · no credits' : t.manual - t.footTime < TAG.PAY_MIN_S ? 'Drive 60 s to earn credits' : '';
      const credits = why ? 0 : TagRules.credits(win);
      if (credits && !t.paid) { t.paid = credits; this.profile.reward(0, credits); }
      const rec = why ? { ...tagRecord(), newBest: false } : saveTagRecord(you, win);
      t.result = { set: finishSet(t.set, win, !!credits), win, you, rival, streak: rec.streak, best: rec.best, newBest: rec.newBest, credits, why, left: 8 };   // (s on the simulation's clock: a pause holds it)
      this.tagBeat.stop(); t.bot.rest(); this.audio.sirenStop();   // (the computer's car stops where it is while the card is up)
      if (t.lesson && !t.auto) tagTaught(true);
      this.car.setGuard(null); this.input.splashLive = false;   // (both hands back on the wheel; the view stays in the seat)
      t.line = '';
      this.tagFlush();
      if (loud) this.audio.thump(5);
    }
  }
  private tagStep(dt: number) {
    const t = this.tag;
    if (!t) return;
    // (a stop at Diamond Boulevard for the stash keeps the round: parked, on foot and back; any other venue ends it)
    if (!this.city || this.mode !== 'free' || (this.venueState && !t.visit)) { this.endTag(); return; }
    if (t.visit && !this.venueState) this.tagBackInCar();
    t.bonus = Math.max(0, t.bonus - dt);
    if (t.moment && (t.momentT -= dt) <= 0) t.moment = null;
    if (this.autoDrive && !t.result) { t.auto = true; this.endTag(); return; }   // Auto-drive ends a round, unscored
    if (t.result) { t.bot.rest(); t.result.left -= dt; if (t.result.left <= 0) this.endTag(); return; }   // ignored for 8 s: back to Free Drive
    const p = this.phys, view = this.view(), r = t.rules;
    // Holding the one button counts even on a long straight with no change of throttle.
    const held = this.input.touch.splash && !this.wrongWay && !this.unpaid && !this.pilot.on && !this.deviceRun;
    if (!this.venueState && t.drive.played && Math.abs(p.vx) > TAG.MOVING && (held || this.manualPlay)) t.manual += dt;
    if (t.back > 0) { t.back -= dt; if (t.back <= 0 && t.backAt) t.bot.enterAt(t.backAt.path, t.backAt.s); }
    else t.bot.step(dt, view, r.cash[0] - r.cash[1], r.drop, r.noBag > TAG.MERCY_S, t.paint.slow[1] > 0);
    t.lineT = Math.max(0, t.lineT - dt); if (t.lineT <= 0) t.line = '';
    if (!t.visit && !this.venueState) { this.tagPaint(dt); if (!this.tag || t.result) return; }
    const u = t.bot.unit;
    const link = this.city.graph.links[Math.floor((-this.path.id - 1) / 2)];
    // (Diamond Boulevard's lot: nothing banked in it and a limit to a stay, TAG.LOT_S; held while you step out or back in)
    const inCar = !this.venueState || this.venueState.phase === 'parked';
    const [me, it] = this.tagActors;
    me.x = p.x; me.z = p.z; me.y = p.y - p.altitude; me.v = p.vx; me.venue = !!link && handsOver(link.label); me.lot = inCar ? this.tagInLot : undefined; me.parked = !!this.venueState;
    if (u) { it.x = u.x; it.z = u.z; it.y = u.y; it.v = u.v; } else { it.x = it.z = 1e7; it.y = it.v = 0; }
    for (const e of r.step(dt, this.tagActors)) this.tagEvent(e);
    if (!this.tag) return;
    // out of bounds with the bag: one notice a round
    if (r.holder === 0 && !t.outSaid && (r.out > 0.4 || r.lot > 0.4)) { t.outSaid = true; this.tagSay('Back inside the ring in 3 s or the bag goes', 3); }
    // Once a lane pickup has gone behind its driver, offer a fresh choice up
    // the road. Neither side has to turn around to stay in the cash chase.
    if (r.drop?.lane && !r.loose && !t.visit) {
      const car = r.holder === 0 ? p : u, h = r.holder === 0 ? p.psi : u?.h;
      if (car && h !== undefined && (r.drop.x - car.x) * Math.sin(h) + (r.drop.z - car.z) * Math.cos(h) < -12) {
        r.drop = null; t.drive.nextDrop = r.t + .6;
      }
    }
    if (!r.drop && !t.result && r.t >= t.drive.nextDrop) this.tagDrop();
    if (!t.visit && !t.result) this.tagTension(dt, u ? Math.hypot(u.x - p.x, u.z - p.z) : 1e6);
    // the computer Cop's siren while it is after you: soft from 90 m, louder as it closes (a wail at a time)
    t.siren -= dt;
    if (r.holder === 0 && u && !t.visit && t.bot.hold <= 0 && !t.result) {
      const d = Math.hypot(u.x - p.x, u.z - p.z);
      if (d < 90 && t.siren <= 0) { t.siren = 2.7; this.audio.siren(1.1, 2.6, 0.75 - 0.55 * clamp((d - 12) / 78, 0, 1)); }
    } else if (t.siren > 0) { t.siren = 0; this.audio.sirenStop(); }
  }
  // ------------------------------------------------------------------ the Diamond Boulevard stash (the brief's step 7)
  // Only the Robber may stop for it: Park at Diamond Boulevard is offered in a round to the bag holder while the stash is
  // still there. The Park, Get out, walk and Drive on are the venue's own (no loading, no fade, no pause). While you are
  // parked the drive runs as ever (the round, the Cop). Once the walking page takes the view the drive's loop is held
  // (Game.hold), so the round is stepped here instead, on the drive side, by a timer (tagFootTick): the clock runs, no
  // cash is banked, the stash is taken by walking up to it (the page's passport() gives where you are). Since 2026-12-22
  // the computer gets out as well and plays the round on foot (tagRoundFor, lot57/tagChase.ts), stepped by the walking
  // page. Only where it has no way in does it wait at the lot entrance as in the first build: a fixed trip of
  // TAG.DOOR_TRIP seconds and, after 5 s there with you still on foot, it takes the bag (tagFootStep). Back in the car
  // the computer comes off that entrance. The lot is no hideout: nothing is banked in it, and TAG.LOT_S seconds there in the car
  // hand the bag over.
  get tagCanPark() {
    const t = this.tag;
    return !!t && !t.result && t.rules.canStash(0) && !this.outing && !this.attract && !this.over && this.mode === 'free';
  }
  /** Park is allowed here: anywhere outside a round as before; in a round, Diamond Boulevard for the stash only */
  // (the Studio shares Lot 57's walk and id: a round's stash is in the taproom's yard, so only the taproom counts)
  private venueOk(v: Venue | undefined) { return this.tag ? v?.id === 'lot57' && v !== STUDIO && this.tagCanPark : this.venueAllowed; }
  private tagFootTimer = 0; private tagFootLast = 0; private tagFoot: TagFoot | null = null;
  private tagVisit() {
    const t = this.tag, u = t?.bot.unit;
    if (!t || !this.city) return;
    this.splashView.hide(); t.paint.fresh();
    const door = lotDoor(this.city.graph, LOT57_ROAD, { x: this.phys.x, z: this.phys.z });
    t.visit = { door, from: u ? { x: u.x, z: u.z } : { x: this.phys.x + 150, z: this.phys.z }, eta: door ? TAG.DOOR_TRIP : 0, t: 0, took: false, lost: false, round: null, arrived: false, showT: 0, walked: false, back: 0, active: TAG.PLAYED_S };
    clearInterval(this.tagFootTimer);
    this.tagFootLast = performance.now();
    this.tagFootTimer = window.setInterval(this.tagFootTick, 100);
  }
  private readonly tagFootTick = () => {
    const now = performance.now(), dt = Math.min(1, (now - this.tagFootLast) / 1000);
    this.tagFootLast = now;
    const vs = this.venueState, t = this.tag;
    if (!t?.visit || !vs) return;
    // (the drive's own loop steps the round until the walk takes the view, and again from the step back in)
    if (this.raf || vs.phase === 'parked' || document.hidden) return;
    const hook = (window as unknown as { __onfoot?: { passport?: () => { paused: boolean; x: number; z: number } } }).__onfoot?.passport;
    let at: { paused: boolean; x: number; z: number } | null = null;
    try { at = typeof hook === 'function' ? hook() : null; } catch { at = null; }
    if (t.visit.round?.page) return;                         // (the walking page runs the round, step for step with the walk)
    if (at?.paused) return;                                  // the walking page's pause holds the round, as the game's does
    this.tagFootStep(dt, at);
  };
  /** (tests) where the Cop waits for a walker at Diamond Boulevard (the lot entrance nearest the car) */
  lotDoorFor() { return this.city ? lotDoor(this.city.graph, LOT57_ROAD, { x: this.phys.x, z: this.phys.z }) : null; }
  /** (tests) run the round on foot for `seconds`, as the timer would, with the walker where the page says */
  footForward(seconds: number) {
    const hook = (window as unknown as { __onfoot?: { passport?: () => { x: number; z: number } } }).__onfoot?.passport;
    const page = this.tag?.visit?.round?.page;
    for (let s = 0; s < seconds - 1e-9; s += DT) if (page) page.step(DT); else this.tagFootStep(DT, typeof hook === 'function' ? hook() : null);
    if (!page) this.tagFootShow(typeof hook === 'function' ? hook() : null);   // (the page's own steps show it, with where you are)
    this.tagFootLast = performance.now();
    return this.tagState();
  }
  private tagFootStep(dt: number, walker: { x: number; z: number } | null) {
    const t = this.tag, v = t?.visit;
    if (!t || !v || t.result) { this.tagFootShow(); return; }
    const r = t.rules, p = this.phys;
    // the Cop's trip to the lot entrance: TAG.DOOR_TRIP seconds from where it is when you step out (it kept chasing while
    // you sat parked)
    if (!v.t && t.bot.unit) v.from = { x: t.bot.unit.x, z: t.bot.unit.z };
    const foot = this.venueState?.phase === 'foot';   // (only while you can move: not through the step out or back in)
    if (foot) v.t += dt;
    const k = v.door && v.eta ? Math.min(1, v.t / v.eta) : 0;
    const bx = v.door ? v.from.x + (v.door.x - v.from.x) * k : v.from.x, bz = v.door ? v.from.z + (v.door.z - v.from.z) * k : v.from.z;
    const me = { x: p.x, z: p.z, y: p.y - p.altitude, v: 0, venue: false };
    const it = { x: bx, z: bz, y: me.y, v: k < 1 ? 16 : 0, venue: false };
    for (const e of r.footStep(dt, [me, it], 0, foot && !!v.door && k >= 1 && r.holder === 0)) this.tagEvent(e);
    if (walker && this.tag && r.canStash(0) && Math.hypot(walker.x - r.stash!.x, walker.z - r.stash!.z) < TAG.STASH_M)
      for (const e of r.takeStash(0)) this.tagEvent(e);
    this.tagFootShow(walker);
  }
  // The round on foot, for the walking page (src/game/footRound.ts; lot57/tagChase.ts): the same clock, rules and paint,
  // stepped with the walk. The computer gets out of its own car a few seconds after you (its distance on the street at
  // 16 m/s, 2 to 6 s) and plays them on foot. Nothing is banked by either side while you walk (v is 0 in the rules).
  private tagRoundFor(): FootRound | undefined {
    const t = this.tag, v = t?.visit;
    if (!t || !v) return undefined;
    const ev: SplashEvent[] = [], me = this.tagMe, bodies: [SplashBody, SplashBody | null] = [me, null], hold: [boolean, boolean] = [false, false];
    const actors: [Actor, Actor] = [{ x: 0, z: 0, y: 0, v: 0, venue: false }, { x: 0, z: 0, y: 0, v: 0, venue: false }];
    const round: FootRound = {
      splash: t.paint, page: null, get held() { return hold[0]; },
      live: () => this.tag === t && t.visit === v && !t.result,
      out: () => this.venueState?.phase === 'foot',
      eta: () => { const u = t.bot.unit, d = u ? Math.hypot(u.x - this.phys.x, u.z - this.phys.z) : 60; return clamp(d / 16, FOOT.ETA0, FOOT.ETA1); },
      press: (down) => { hold[0] = down && round.live(); if (down && round.live() && round.out()) t.paint.tap(0); },
      step: (dt, you, it, here, clear, gate) => {
        ev.length = 0;
        if (!round.live()) return ev;
        const r = t.rules, out = round.out();
        // Track participation on foot separately. Only seconds driven qualify for credits.
        v.active = you.v > 0.3 || hold[0] ? TAG.PLAYED_S : Math.max(0, v.active - dt);
        if (v.active > 0) { t.manual += dt; t.footTime += dt; }
        t.lineT = Math.max(0, t.lineT - dt); if (t.lineT <= 0) t.line = '';
        if (gate || this.tagNoPath) { if (!v.arrived) v.walked = false; this.tagFootStep(dt, you); return ev; }
        v.walked = true;
        if (out) v.t += dt;
        if (round.page) v.back = round.page.away();
        if (it && !v.arrived) { v.arrived = true; t.bot.leave(); this.city?.traffic.release(); }   // (its car is in this lot now)
        bodies[0] = you; bodies[1] = here ? it : null;
        if (!out) hold[0] = false;
        for (const e of t.paint.step(dt, bodies, hold, clear && out)) { ev.push(e); this.tagFootEvent(e); if (!round.live()) return ev; }
        const a = actors[0], b = actors[1];
        a.x = this.phys.x; a.z = this.phys.z; b.x = it ? it.x : v.from.x; b.z = it ? it.z : v.from.z;
        for (const e of r.step(dt, actors)) { ev.push(e); this.tagEvent(e); }
        if (round.live() && out && r.canStash(0) && Math.hypot(you.x - r.stash!.x, you.z - r.stash!.z) < TAG.STASH_M)
          for (const e of r.takeStash(0)) { ev.push(e); this.tagEvent(e); }
        v.showT -= dt;
        if (v.showT <= 0 || ev.length) { v.showT = 0.1; this.tagFootShow(you, it && v.arrived ? it : null, you.h); }
        return ev;
      },
    };
    t.paint.scatter[0] = SPLASH.FOOT_SCATTER; t.paint.scatter[1] = t.lesson ? FOOT.EASY : FOOT.SCATTER;
    return (v.round = round);
  }
  private tagFootEvent(e: SplashEvent) {
    const t = this.tag!;
    if (e.kind === 'launch') { if (e.by === 0) haptic([8]); }
    else if (e.kind === 'splash') { if (e.by === 0) { t.onIt++; haptic([14]); } else { t.onMe++; haptic([22]); } }
    else if (e.kind === 'pop') haptic([10, 30, 20]);
    else if (e.kind !== 'land' && e.kind !== 'back') this.tagEvent(e);
  }
  private tagFootShow(walker?: { x: number; z: number } | null, rival: { x: number; z: number } | null = null, yaw = 0) {
    const t = this.tag, v = t?.visit, f = this.tagFoot;
    if (!t || !v || !f) return;
    const r = t.rules;
    const s = t.paint, at = s.bag.on ? s.bag : rival, res = t.result;
    const dx = at && walker ? at.x - walker.x : 0, dz = at && walker ? at.z - walker.z : 0, rel = yaw - Math.atan2(dx, dz);
    f.update({ count: s.count, tank: s.tank[0], fair: s.fair[0], loose: s.bag.on, byMe: s.bag.by === 0, onMe: t.onMe, slow: s.slow[0] > 0, line: t.line,
      to: at && walker ? { metres: Math.round(Math.hypot(dx, dz)), turn: Math.atan2(Math.sin(rel), Math.cos(rel)) } : null, chase: v.arrived, walking: !!v.round && !(this.tagNoPath || !v.round.page), phase: v.round?.page?.phase() ?? '',
      result: res ? { win: res.win, you: res.you, rival: res.rival, text: res.credits ? '+' + res.credits + ' credits' : res.why, streak: res.streak, newBest: res.newBest } : null,
      you: r.cash[0], rival: r.cash[1], left: r.left, last: r.last, robber: r.holder === 0,
      stash: walker && r.canStash(0) ? Math.hypot(walker.x - r.stash!.x, walker.z - r.stash!.z) : null, took: v.took,
      copEta: v.round?.page && !this.tagNoPath && !v.arrived ? null : v.door && r.holder === 0 && !v.arrived ? Math.max(0, v.eta - v.t) : null, door: r.door, lost: v.lost, over: !!t.result });
  }
  /** Drive on: the round goes on in the car; the Cop at the lot entrance if it got there while you walked */
  private tagBackInCar() {
    const t = this.tag, v = t?.visit;
    if (!t || !v) return;
    t.visit = null;
    this.tagFootStop();
    // the paint you left behind stays there; a bag on the ground lies by your car now, at the lot's height
    t.paint.fresh(); t.paint.scatter[0] = SPLASH.SCATTER; t.paint.scatter[1] = t.bot.tune.scatter;
    if (t.paint.bag.on) t.paint.bag.y = this.phys.y;
    // the computer: it runs back to its car as you do to yours, and comes off the lot entrance a moment later
    if (v.arrived) { t.back = Math.max(0.05, v.back); t.backAt = v.door; }
    else if (v.door && v.eta && v.t >= v.eta && !v.walked) t.bot.enterAt(v.door.path, v.door.s, true);
    if (v.took) t.bonus = 6;
  }
  private tagCamBack() { const c = this.tagCam; this.tagCam = null; if (c && !this.tag && this.cam === 'cockpit') this.setCam(c, true); }
  private tagFootStop() {
    clearInterval(this.tagFootTimer); this.tagFootTimer = 0;
    this.tagFoot?.dispose(); this.tagFoot = null;
  }
  /** the stash for the walking page, while a round's stop is on */
  private tagStashFor(): { x: number; z: number; live: () => boolean } | undefined {
    const t = this.tag;
    if (!t?.visit || !t.rules.stash) return undefined;
    const r = t.rules, at = t.rules.stash;
    return { x: at.x, z: at.z, live: () => this.tag === t && !t.result && r.canStash(0) };
  }

  /** your car is in Diamond Boulevard's lot */
  private get tagInLot() { return !!this.city && this.city.graph.links[Math.floor((-this.path.id - 1) / 2)]?.label === LOT57_ROAD; }
  /** what the HUD shows (TagHud.tsx), ten times a second; null with no round */
  tagState() {
    const t = this.tag;
    if (!t) return null;
    const r = t.rules, p = this.phys, u = t.bot.unit;
    const guide = r.holder === 0 && this.city ? ringGuide(this.city.graph, this.path, p, t.ring) : null;
    // Give lane advice relative to the road. The car points across the lane while changing lanes.
    const h = r.drop?.lane ? this.path.heading(p.s) : 0;
    const bearing = (x: number, z: number) => {
      const dx = x - p.x, dz = z - p.z, rel = p.psi - Math.atan2(dx, dz);
      return { metres: Math.round(Math.hypot(dx, dz)), turn: Math.atan2(Math.sin(rel), Math.cos(rel)) };
    };
    return {
      you: Math.round(r.cash[0]), rival: Math.round(r.cash[1]), left: r.left, last: r.last, hot: r.hot && !this.tagInLot,
      role: r.holder === 0 ? 'robber' as const : 'cop' as const, holder: r.holder, grace: r.grace, swaps: r.swaps,
      out: r.holder === 0 ? Math.max(r.out, r.lot) : 0,
      // seconds left in Diamond Boulevard's lot before the bag goes (nothing is banked there); null: not in it
      lotLeft: r.holder === 0 && this.tagInLot ? Math.max(0, TAG.LOT_S - r.camp) / (this.venueState ? TAG.PARKED : 1) : null,
      rivalAt: u ? bearing(u.x, u.z) : null,
      edge: guide?.edge ?? null, turn: guide?.turn ?? null, assist: t.drive.assist,
      ringAt: r.holder === 0 && r.out > 0 ? bearing(t.ring.x, t.ring.z) : null,
      dropAt: r.drop && r.holder === 0 ? { ...bearing(r.drop.x, r.drop.z), lane: r.drop.lane,
        offset: (r.drop.z - p.z) * Math.sin(h) - (r.drop.x - p.x) * Math.cos(h) } : null,
      // the stash: for the Robber only, until it is taken; the chip back in the car after taking it
      stashAt: r.canStash(0) && !t.result ? bearing(r.stash!.x, r.stash!.z) : null,
      stash: r.stash ? (r.stashTaken ? 'taken' as const : 'open' as const) : null, extra: r.extra, bonus: t.bonus,
      foot: t.visit ? { phase: this.venueState?.phase ?? null, copEta: t.visit.door ? Math.max(0, t.visit.eta - t.visit.t) : null, door: r.door, took: t.visit.took, lost: t.visit.lost } : null,
      // the paint: splashes on the bag holder, your tank, the other side in reach, the bag loose on the road
      splash: { count: t.paint.count, tank: t.paint.tank[0], fair: t.paint.fair[0], loose: t.paint.bag.on, byMe: t.paint.bag.by === 0, locked: t.paint.bag.by === 1 && t.paint.bag.t < SPLASH.LOCK_S, bagAt: t.paint.bag.on ? bearing(t.paint.bag.x, t.paint.bag.z) : null,
        paintFrom: t.paint.lastGold[1] ? 'robber' : 'cop', onMe: t.onMe, onIt: t.onIt, slow: t.paint.slow[0] > 0 },
      driver: driver(t.set), drops: r.drops[0], bank: t.bank && r.t - t.bank.at < 1.05 ? t.bank : null, wrong: this.wrongWay, line: t.line, lesson: t.lesson, moment: t.moment,
      ring: t.ring, t: r.t, notices: t.notices, manual: t.manual, paid: t.paid, reentries: t.bot.reentries,
      result: t.result ? { ...t.result, left: Math.max(0, t.result.left) } : null,
    };
  }

  private city: District | null = null;
  private readonly gantry=new GantryGuard();
  private approach?: RampView;
  private clearApproach() {
    const v = this.approach;
    if (!v) return;
    v.release(this.renderer);
    this.traffic.rampView = this.approach = undefined;
    if (!v.joined) this.townGone(v);
    if (v.joined) { this.roads.clear(); this.terrain.clear(); }
  }

  private readonly rewardsDrive = new DriveEvents();
  /** the freeway whose exit put you on the streets (the street prompt's way back) */
  private cityMain = '';
  private enterCity(at: StreetStart, ramp?: number) {
    const from = ramp !== undefined ? this.net.paths[ramp]?.inc.find((j) => j.to.main)?.to : undefined;
    this.rewardsDrive.enterCity(ramp !== undefined && !this.autoDrive && this.progress.recentDriverInput);
    this.cityMain = from?.label ?? this.lastMain?.label ?? '';
    const p = this.phys;
    // Direct district starts have no upstream simulation. Driving in always
    // uses the very same graph and drivers that are already on screen.
    const preview = ramp === undefined ? undefined : this.approach;
    if (ramp !== undefined && (!preview?.visible || preview.ramp !== this.path ||
        preview.ramp.id !== ramp || !preview.city.graph.entry)) return;
    const city = this.city = preview?.city ?? new District(undefined,undefined,this.mode==='free' ? this.net : undefined);
    let start;
    if (preview) {
      this.traffic.cars = preview.handoff(this.traffic.cars);
    } else {
      this.scene.add(city.group);
      this.roads.clear(); this.terrain.clear();
      this.traffic.cars.length = 0;
    }
    const destination = preview && (this.routeVenue?.venue.name ?? this.routeTarget?.label);
    const handBack = this.autoDrive;
    if (handBack) this.input.clear();
    this.setRoute(null);
    if (preview) {
      const entry = city.graph.entry!.path();
      // Same driving session and world pose. Only the path-relative coordinates
      // change. A placement here would reset steering, speed and camera history.
      const q = entry.project(p.x,p.z,entry.len/2);
      this.path = entry; p.s = q.s; p.d = q.d;
      this.lastMain = null; this.stopMile();
      start = { path:entry, s:q.s, lane:entry.laneOf(q.d) };
    } else {
      start = city.start(at);
      this.placeCar(start.path, start.s, start.lane, 0);
      this.stream(25);
    }
    if (destination) {
      // Use the projected entry and the same vehicle. Only the navigator
      // changes at the seam. Street driving is always under player control.
      if (this.navigateTo(destination))
        this.ev.toast((handBack ? 'Auto-drive off · Take the wheel' : 'Anaheim')+' · Follow the line to '+destination, 'info');
    } else if (preview) this.ev.toast('Anaheim · ' + start.path.label, 'info');
    return start;
  }
  private departure?: RampView;
  private revealFrom?: { x:number; z:number };
  private clearDeparture() {
    const v = this.departure;
    if (!v) return;
    v.release(this.renderer);
    this.traffic.rampView = this.departure = undefined;
    if (v.joined) this.townGone(v);
    this.roads.group.position.y = this.terrain.group.position.y = 0;
    this.roads.group.visible = this.terrain.group.visible = true;
    if (!v.joined) { this.roads.clear(); this.terrain.clear(); }
  }

  // The local grade is anchored to whichever off-ramp brought us here.
  // Ease out that datum difference along the entrance. The entire district
  // (including walkers and local traffic) stays fixed relative to the tyres.
  private updateDeparture() {
    const city=this.city!, p=this.phys;
    const link=city.graph.links[(-this.path.id-1)>>1]?.departure;
    if (this.departure && this.departure.ramp !== link?.ramp) this.clearDeparture();
    city.lift=0;
    if (!link) return;
    const {ramp,station,start,rampStation,rise}=link;
    const q=ramp.project(p.x,p.z,start+p.s);
    const u=clamp((q.s-start)/station,0,1);
    city.lift=rise*u*u*(3-2*u);
    p.y=this.path.height(p.s)+city.lift;
    if (rampStation-q.s<12 && !this.departure?.visible && p.vx>0.5) this.stream(1);
    if (q.s<rampStation || Math.abs(q.d)>ramp.edgeR+0.6 || p.vx<=0.5 || Math.cos(p.psi-ramp.heading(rampStation))<0.5) return;
    const v=this.departure;
    if (!v?.visible) return;
    this.path=ramp; p.s=q.s; p.d=q.d; p.y=ramp.height(q.s);
    this.lastMain=null; this.city=null;
    this.traffic.cars=v.depart(this.traffic.cars);
    v.roadLift=this.roads.group.position.y=this.terrain.group.position.y=0;
    streamDistrict(city,v.anchor.x,v.anchor.z,1);
    // Build freeway guidance from the ramp actually taken, at the
    // player's station. The street navigator never controls the car.
    if (this.streetRoute) {
      const {label}=this.streetRoute;
      this.setRoute(null);
      this.navigateTo(label);
    }
    this.ev.toast('Joining · '+ramp.label,'info');
  }

  // Build just the overlap inside district fog, including every chunk
  // touching the cut. A full batch means there might still be work left.
  private previewRoads(v:RampView, budget:number) {
    const a=v.anchor;
    const roads=this.roads.update(a.x,a.z,Math.sin(a.h),Math.cos(a.h),budget,330);
    const tiles=this.terrain.update(a.x,a.z,budget,330);
    return roads<budget && tiles<budget;
  }

  private streamDeparture(budget:number) {
    const city=this.city!, p=this.phys;
    const link=city.graph.links[(-this.path.id-1)>>1]?.departure;
    if (!link || p.s<3 || this.approach) {
      if (this.departure) this.clearDeparture();
      return;
    }
    const {ramp,station,rampStation,rise}=link;
    const v=this.departure ??= new RampView(ramp,rampStation,this.net,city);
    v.roadLift=this.roads.group.position.y=this.terrain.group.position.y=city.lift-rise;
    if (v.visible) { v.rebase(); return; }
    const a=v.anchor, left=station-p.s;
    // A short, fog-bounded preview. Build the nearest pieces first, hidden
    // until both surfaces can be cut together. Reuse them on the freeway.
    const ready=this.previewRoads(v,left<16 ? Infinity : budget*(left<40 ? 4 : 2));
    this.roads.group.visible=this.terrain.group.visible=ready;
    if (!ready || !this.rampReady(v,left,16)) { if (ready) this.roads.group.visible=this.terrain.group.visible=false; return; }
    // Fill the trailing edge before clipping. A tile border can be less
    // than a metre from the handoff (Chapman Avenue, ramp 1055).
    streamDistrict(city,a.x,a.z,25);
    v.show(this.scene,this.renderer,this.roads.group,this.terrain.group);
    const local=this.traffic.cars;
    this.traffic.fill(this.view());
    v.previewFreeway(this.traffic.cars,this.traffic.viewAhead);
    this.traffic.cars=local; this.traffic.rampView=v;
  }

  private leaveCity() {
    this.endTag();
    this.revealFrom=undefined;
    this.clearDeparture();
    this.clearApproach();
    if (!this.city) return;
    this.townGone();
    this.streetRoute=undefined;
    this.city.dispose(); this.city = null; this.lastMain = null;
    this.traffic.cars.length = 0;
  }
  private roads!: Roads;
  private terrain!: Terrain;
  private traffic!: Traffic;
  private readonly passEvents: PassEvent[] = [];
  private car: PlayerCar;
  readonly phys = new CarPhysics();
  path!: Path;                       // the road you're on
  private lastMain: Path | null = null;
  route: Junction[] = [];            // hand-offs still to make, for the navigator and the autopilot
  routeTarget: Path | null = null;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private gtao: GTAOPass | null = null;
  private bloomBase = 0.3;
  // (freeway pass 4) what the AO's normal pass leaves out by distance: meshes wholly beyond aoFar of the camera, traffic
  // beyond aoTrafficNear of your car (applyQuality)
  aoFar = 200;
  aoTrafficNear = 60;
  private readonly stepLift = { value: new THREE.Vector2() };   // the output pass's lift during the step out of the car
  private outputSat: THREE.IUniform<number> | null = null;   // the output pass's saturation, under cloud
  private grade: ReturnType<typeof addUltraGrade> | null = null;   // Ultra's grade: vignette, edge aberration, film grain
  private settings: Settings;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private time = 0;
  private paused = false;
  private attract = true;
  private attractAtmo = true;        // the menu shows the chosen car's atmosphere, until the player touches time or weather
  private shown: { time: TimeOfDay; weather: Weather } | null = null;   // what the environment was last set to
  private mode: Mode = 'free';
  private cam: CamMode = 'cockpit';
  private camBlend = 1;
  private camCut = false;            // the view was just cut to: its field of view is there at once too
  private camFrom = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private chasePos = new THREE.Vector3();
  private chaseFwd = new THREE.Vector3(0, 0, 1);
  private cineT = 0; private cineShot = 0;   // the cinematic camera's clock and its current shot
  private head = new THREE.Vector3();
  private pullK = 0;                 // a hard pull as the picture shows it, 0..1 (PULL_FROM; updateCamera, speedFeel)
  private gearWas = 1;               // the gear at the last frame (speedFeel: the thump of the automatic's change)
  readonly streaks = new SpeedStreaks();   // wind and road streaks at speed (render/SpeedStreaks.ts)
  private shake = 0;
  private shakeTime = 0;
  private renderScale = 1;           // the preset's render scale times the governor's share of it (stats.scale)
  // ------------------------------------------------------------------ the frame-time governor (SMOOTH)
  // the preset in force, as a live copy the world reads (Roads, Terrain hold it): the governor's draw distance and
  // scenery density land on it without a rebuild (scenery density on the tiles built from then on)
  private live: QualityPreset = { ...QUALITY.low };
  readonly gov = new FrameGovernor((level) => this.applyGov(level));
  govFeed = true;                    // the frame loop feeds the governor (a test turns it off to feed it its own frame times)
  private govScale = 1;              // the governor's share of the preset's resolution (GOV_FLOOR..startScale)
  private startScale = 1;            // where it starts: 1, or the graphics check's pick for this preset
  private benchPick: BenchPick | null = loadBench();
  // what this device's display showed on earlier visits and in the graphics check's rounds (seeded into the governor in
  // the constructor; saved again when it learns more: adapt)
  private display = loadDisplay();
  private benchQ: Quality | null = null;   // the graphics check's preset while it runs (its frames, not the player's)
  private benchScale = 1;
  private bench = { on: false, n: 0, sum: 0, slow: 0, work: 0 };
  private workMs = 0; private lastDrawn = 0;
  injectMs = 0;                      // test hook: artificial work added to every frame (ms), the governor sees it as load
  private perfCalls = 0; private perfTris = 0;
  // the local reflection probe (render/probe.ts): the car's paint and glass reflect the place. High and Ultra only
  // (the presets with a composer: the probe's faces then use the main view's own programs), until the governor has
  // taken Bloom off; a step every frame on Ultra in full, every second frame below it, every third on a phone
  readonly probe = new ReflectionProbe(256, () => this.env.reflectionFilter());
  /** how far in the district's night the car is (0 on the freeway and by day), set with the city's grade */
  private cityNight = 0;
  private readonly cabinNeon = new CabinNeon();
  probeOff = false;                  // (tests and the before/after frames: the sky's map on the car, as before)
  private probeEvery(): number {
    if (this.probeOff || !this.composer || !this.live.bloom || this.style) return 0;
    return this.dev.phone ? 3 : this.live.ao ? 1 : 2;
  }
  lampsOff = false;                  // (tests and the before/after frames: no lamp lights, the painted pools alone)
  private lampLightCount(): number {
    if (this.lampsOff || !this.composer || this.style) return 0;
    return !this.dev.phone && this.live.ao ? 4 : 2;
  }
  private shadows?: VehicleShadows;
  private reflected?: ProbeDetails;
  private probeDetails = (centre: THREE.Vector3, refresh: boolean, leadSeconds: number) => {
    const d = this.reflected ??= new ProbeDetails();
    if (refresh) d.update(centre, this.traffic, this.probeHide, this.env.daylight, leadSeconds);
    return d.group;
  };
  private probeMaterials() {
    const list = this.car.outsideMaterials(this.probeSet);
    if (this.live.ao) {
      this.traffic.probeMaterials(list);
      this.car.trimMaterials(list);
    }
    this.probe.setMaterials(list);
    list.clear();
  }
  private probeArgs() {
    const e = this.env, far = Math.min(PROBE_FAR, this.camera.far);
    // what the map leaves out: the car itself and what rides with it; the traffic (its instanced meshes are never
    // culled: every face would draw every car, 0.8 M triangles a face on Ultra); and the roadside's heavy instanced
    // sets (a tile's trees and shrubs: 0.5 M triangles a face). The road, its walls, decks, signs and lamps, the
    // ground and the buildings stay.
    const hide = this.probeHide; hide.length = 0;
    hide.push(this.car.root, this.chevrons.mesh, this.pickups.group, this.chaseMarks.group, this.airShow.group, this.drops.group, this.loop.group, this.jets.mesh, this.traffic.group);
    if (this.shadows) hide.push(this.shadows.mesh);
    if (this.fire) hide.push(this.fire.mesh);
    if (e.rainLines) hide.push(e.rainLines);
    if (e.film) hide.push(e.film.mesh);              // (its map twin is in mapSky)
    for (const tile of this.terrain.group.children) for (const o of tile.children) {
      const im = o as THREE.InstancedMesh;
      if (!im.isInstancedMesh) continue;
      const ud = im.userData as { probeTris?: number };
      ud.probeTris ??= ((im.geometry.index ? im.geometry.index.count : im.geometry.attributes.position.count) / 3) * im.count;
      if (ud.probeTris > PROBE_HEAVY) hide.push(im);
    }
    return { district: this.city, details: this.live.ao ? this.probeDetails : undefined, far, skyFar: this.camera.far, sky: [e.mapSky, e.stars, e.mountains, e.clouds, e.lampRing] as THREE.Object3D[], hide,
      key: `${this.settings.time}|${this.settings.weather}|${e.daylight.toFixed(2)}|${this.shell}` };
  }
  private probeTick(dt: number) {
    const every = this.probeEvery(), pr = this.probe;
    if (!every || this.covered) { if (pr.stats.on && !every) pr.dispose(); pr.frameCalls = 0; pr.frameTris = 0; return; }
    const p = this.phys;
    // (the sky map's own sky and lamp glints stand round the car for the faces, and go back to their scene's centre after)
    this.probeBackdrop(true);
    pr.update(this.renderer, this.scene, this.car.root.position, this.carVel.set(Math.sin(p.psi) * p.vx, 0, Math.cos(p.psi) * p.vx), p.psi, { ...this.probeArgs(), every, dt });
    this.probeBackdrop(false);
    if (pr.stats.cycles !== this.probeCycle) { this.probeCycle = pr.stats.cycles; this.probeMaterials(); }
  }
  private probeBackdrop(on: boolean) {
    for (const o of [this.env.lampRing, this.env.mapSky]) { if (on) o.position.copy(this.car.root.position); else o.position.set(0, 0, 0); o.updateMatrixWorld(true); }
  }
  private probeCycle = -1;
  private probeHide: THREE.Object3D[] = [];
  private probeSet = new Set<THREE.Material>();
  /** the probe's whole map now (the warm-up, tests, proof frames): six faces and the filter in one call */
  probeFlush() {
    if (!this.probeEvery()) { this.probe.dispose(); return false; }
    this.probeBackdrop(true);
    this.probe.flush(this.renderer, this.scene, this.car.root.position, this.phys.psi, this.probeArgs());
    this.probeBackdrop(false);
    this.probeCycle = this.probe.stats.cycles; this.probeMaterials();
    return true;
  }
  private fpsN = 0; private fpsT = 0; private fps = 60;
  private hudT = 0;
  private hudOn = true;
  private mapCanvas: HTMLCanvasElement | null = null;
  private mapT = 0;
  // run state
  private distance = 0; private score = 0; private combo = 1; private comboT = 0; private overtakes = 0;
  private top = 0; private over = false;
  // the run's scores (bests.ts): Fastest Minute's window, the drift chain, and the board and traffic mode the run counts on
  private manualUntil = 0;
  readonly bests = { minute: new MinuteMeter(), drift: new DriftTracker(), diff: null as Difficulty | null, board: 'open' as Board, stored: 0, toasted: false, eased: false, crashes: 0, forgiven: 0, forgiveUntil: 0, banked: true,
    held: null as { when: number; v: number; score: number; best: number } | null };   // (what was filed when the page was hidden: holdScores)
  // the traffic a difficulty's run starts with (null: Free Drive's own, settings.density) and how fast it cruises
  private runDiff: Difficulty | null = null;
  // Pursuit (owner, 2026-11-29: "chased by the cops until you crash", in place of the timed runs): the difficulty picks
  // the starting heat; the heat rises every HEAT_STEP s of the run; each heat sends one more patrol car, faster and
  // quicker to ram; a real crash ends it (Speed Survival's rule, Easy forgiving two), and so does being Busted (under
  // the heat's pace, PACE_MPH, with a cop within CHASE.bustM for BUST_S)
  // tail: metres back to the nearest patrol car behind you on your road within 150 m (-1: none), which opens the rear view
  private highlights = new RunHighlights();
  // (the floor: `under` the seconds under it so far, `free` the seconds left with no floor after a crash or a heat rise;
  // `cause` what filled the meter last: 'unit' (a unit on you, under its pace), 'floor', or 'both')
  private pur = { on: false, heat: 1, t: 0, bust: 0, spawnT: 0, near: -1, tail: -1, warnT: 0, left: 0, block: 0, lane: 0, blockHeat: 0, under: 0, free: 0, cause: '' };
  // Pursuit, crazier with every heat (owner, 2026-12-21; src/game/pursuit/): the heat bar, the waves, spikes, nitro, the
  // searchlight and the jets. Its rules are its own; Game runs it (pursuitTick) and makes its noise (chaseEvent)
  readonly chase = new Chase();
  readonly chaseMarks = new ChaseMarks();              // what it all looks like on the road (src/game/pursuit/show/)
  private showAt: GroundCtx | null = null;
  private showCtx(dt: number): GroundCtx {
    const p = this.phys, o = this.showAt ??= { dt: 0, time: 0, day: 1, retro: false, low: false, still: REDUCED_MOTION, height: 800, roof: new THREE.Vector3(0, 0, 9), root: this.car.root.position, psi: 0, vx: 0, vy: 0, traffic: this.traffic, eye: this.camera.position, net: this.net, streets: null };
    o.dt = this.paused ? 0 : dt; o.time = this.time; o.day = this.env.daylight; o.retro = !!this.style; o.low = this.settings.quality === 'low'; o.floats = !!this.car.hover; o.height = this.renderer.getSize(this.tmpSize).y;
    o.lock = this.fx.on('grip') ? p.lock : 0; o.wave = this.traffic.sweepT > 0 ? this.traffic.sweepAge : -1;
    o.psi = p.psi; o.vx = p.vx; o.vy = p.vy; o.traffic = this.traffic; o.net = this.net; o.streets = this.city?.graph ?? null;
    const view = this.view3(); o.back = !!this.photo || this.input.c.lookBack; o.wide = this.camera.aspect > 1.1; o.side = Math.tan((this.camera.fov / 2) * DEG) * this.camera.aspect; o.seat = (view === 'cockpit' || view === 'free' || view === 'hood') && !this.input.c.lookBack && !this.introOutside;
    const W = this.tmpSize.x, H = this.tmpSize.y, R = this.rearRect, roof = o.roof!; if (R.w && !this.photo && this.rearShown()) roof.set((2 * R.x) / W - 1, (2 * (R.x + R.w)) / W - 1, 1 - (2 * (R.top + R.h + 3)) / H); else roof.set(0, 0, 9);
    return o;
  }
  // the air show (src/game/pursuit/show/airShow.ts): the helicopters, the searchlight, the jets, the sky of each heat
  readonly airShow = new AirShow();
  private airAt: AirFrame | null = null;
  private airFrame(dt: number) {
    const view = this.view3(), at = this.view(), o = this.airAt ??= { chase: this.chase, view: at, traffic: this.traffic, env: this.env, scene: this.scene, camera: this.camera, root: this.car.root.position, show: false, street: false, high: false, retro: false, hdr: false, still: REDUCED_MOTION, outside: false, gap: { l: 0, r: 0 } };
    { const W = this.renderer.getSize(this.tmpSize).x, R = this.rearRect; o.gap!.l = R.w ? Math.max(0, (2 * (R.x + R.w)) / W - 1) : 0; o.gap!.r = this.skyR ? (2 * this.skyR) / W - 1 : 0; }      // (the helicopters keep to it)
    o.view = at; o.traffic = this.traffic; o.show = this.pur.on && !this.attract; o.street = !!this.city; o.high = this.live.post; o.retro = !!this.style; o.hdr = !!this.style || !!this.composer;
    o.outside = view === 'chase' || view === 'cinematic' || this.introOutside;
    o.hold = this.comicWant || this.comicT > 0;
    this.airShow.sky.ribbon = this.loop.violet; this.airShow.sky.aloft = this.loop.aloft;
    if (this.airShow.frame(o, this.paused ? 0 : dt)) this.env.touch();
  }
  private beginChase() {
    const car = tuneFor(carById(this.driving), 'survival');
    this.chase.on = (e, info) => this.chaseEvent(e, info); this.unwreck(); this.wallFree = 0;
    if (this.chaseMarks) { this.chaseMarks.ground.reset(); this.traffic.dress = this.chaseMarks.ground; }   // (none in the Node runs, tests/max-heat-sim.mjs)
    if (this.mode === 'survival') this.audio.beginPursuit(); else this.audio.endPursuit();
    if (this.audio.pursuit) this.audio.pursuit.driver = playableCharacter(this.settings)?.id ?? '';
    this.chase.reset({ seed: 1 + Math.floor(Math.random() * 1e6), heat: this.pur.heat, top: topSpeed(car), mass: car.mass });
  }
  // what the chase sounds like now (audio/pursuitSound.ts); a new line on the police radio is said once
  private readonly ears = { heat: 1, near: -1, side: 0, units: 0, calm: false, light: 0, jets: -1, flat: 0, nitro: 0, link: 0, v: 0, six: false };
  private heardLine: unknown = null;
  private listen() {
    const X = this.chase, e = this.ears, p = this.phys, log = X.radio.log, last = log.length ? log[log.length - 1] : null;
    let d = 1e9; e.side = 0;
    for (const c of this.traffic.cops) { const dx = c.x - p.x, dz = c.z - p.z, m = Math.hypot(dx, dz); if (m < d) { d = m; e.side = (dz * Math.sin(p.psi) - dx * Math.cos(p.psi)) / Math.max(4, m); } }
    e.near = d < 400 ? d : -1; e.heat = X.heat; e.units = this.traffic.cops.length; e.calm = X.squad.air > 0; e.light = X.light.state === 'off' ? 0 : X.light.state === 'locked' ? 2 : 1;
    e.jets = X.jets.called ? Math.max(0, X.jets.in(X.t)) : -1; e.flat = X.tyres.flat; e.nitro = X.burn.left; e.link = X.burn.link; e.v = Math.abs(p.vx); e.six = X.six && this.comicT <= 0;
    if (last !== this.heardLine) { this.heardLine = last; const l = X.radio.line; if (last && l) this.audio.radioSay(last.id, l.from, l.text, CHASE.radio.show, last.shout); }
    return e;
  }
  private rearCam = new THREE.PerspectiveCamera(30, 2.4, 0.3, 900);
  rearDraws = 0;                                       // frames the rear view was drawn (the suite reads it)
  deviceRun?: import('./DriveSoak').DriveSoak;
  private measuring = false;
  beginMeasurement() {
    (window as Window & { __gpuMem?: import('./render/gpu-memory.mjs').GpuEstimate }).__gpuMem?.resetPeak();
    this.lastDrawn = 0;
    this.measuring = true;
  }
  // The owner's test ride of the loop track (testRide.ts): decided as a run starts, and it lasts until the next start or the menu
  private riding = false;
  get testRide() { return TEST_RIDE && this.riding; }
  /** a run that earns and records nothing: the test ride, and in the app build a run an ad continued */
  private get unpaid() { return (TEST_RIDE && this.riding) || (IOS_APP && adHooks.run.continued); }
  private get density(): Density { return this.deviceRun ? 'moderate' : this.runDiff ? DIFFICULTY[this.runDiff].density : this.settings.density; }
  private streak = 0; private bestStreak = 0; private nearMisses = 0; private collisions = 0; private wrongWay = false;
  private scrape = 0;
  private ctxLost = false;
  private steps = 0;
  private cands: Hit[] = [];
  readonly profile = new ProfileBook();
  // the miles, Road Points, cash bonuses, venue passport and daily goals (progress.ts): saved on this device. The wallet is
  // the profile's credits (the one currency, shown as cash): earned only, never sold.
  readonly progress = new Progress((() => { try { return localStorage; } catch { return null; } })(),
    { cash: () => this.profile.p.credits, add: (n) => { this.profile.p.credits = Math.max(0, this.profile.p.credits + n); } }, Date.now, this.profile.p.vehicles);
  private wardrobe = driverWardrobe();
  private offWardrobe: () => void = () => {};
  private offStore: () => void = () => {};
  private offFinish: () => void = () => {};
  // the abilities (owner, 2026-12-06): no driver or character gives one; Pursuit's pickups do (pickups.ts). `held` is the
  // item in hand (one at a time), `fx` the effects running (each on its own clock, no cooldown)
  held: AbilityId | null = null;
  readonly fx = new Effects();
  private fxEnded: AbilityId[] = [];
  readonly pickups = new Pickups();
  // Pursuit's two finds (pursuit/Drops.ts): the Autopilot, the gems, and what the run has found
  readonly drops = new Drops(typeof localStorage === 'undefined' ? null : localStorage, found, findsLeft, (cash) => { this.profile.reward(0, cash); });
  // and the rarest thing in it: the Golden Ribbon (pursuit/loop/)
  readonly loop = new LoopTrack(typeof localStorage === 'undefined' ? null : localStorage, this.drops.gems, this.drops.finds, () => calendar(Date.now()).day);
  private loopSound: LoopSound | null = null;
  get pilot() { return this.drops.pilot; }
  private worldScale = 1;            // Focus Time slows the world (not you)
  // an item's Focus Time never changes the world's pace while the car is in a hop: the hop's arc is planned for the
  // traffic at the pace it took off in, so a Focus Time that runs out in the air holds the world at 0.7x until
  // touchdown (abilityEndHeld), and one asked for in the air starts on touchdown (focusOnLand)
  private abilityEndHeld = false;
  private focusOnLand = false;
  private gripBoost = 1;
  private carGrip = 1;
  // the OC Hypercar's own systems (Ground Lock, and THRUST's one job: the Thrust Hop) and the hop's jets; a camera dip on a landing
  readonly hyper = new HyperAbility();
  private jets!: ThrustJets;
  // Founder Fire (vehicle/FounderFire.ts; owner, 2026-12-21): the flames past 150 mph. It exists only while the car is
  // your Founder Edition and Settings' "Founder flames" is on: for any other car, and for the earned standard Hypercar,
  // nothing of it is made or in the scene
  private fire: FounderFire | null = null;
  private fireLit = 0;               // the lightings heard so far (the whoosh plays once for each)
  private syncFire() {
    const want = this.driving === FOUNDER_CAR && this.hypercarEdition === 'founder' && this.settings.founderFlames;
    const tier = this.settings.quality === 'high' || this.settings.quality === 'ultra' ? 'high' : 'low', old = this.fire;
    if (want && old?.tier === tier) return;
    this.fire = want ? new FounderFire(tier) : null;
    if (this.fire) { this.fire.reduced = reducedMotion(); this.scene.add(this.fire.mesh); if (old) this.fire.carryOn(old); }
    else this.fireLit = 0;
    old?.dispose();
  }
  private dip = { a: 0, t: 1 };
  private fulls = 0;
  // the last hop, for the HUD and the tests: its arc, what it went over, the apex and the air time seen, the landing
  // (`short`: a plain hop that came down short of a vehicle too far ahead to clear; `warn`: it came down with traffic
  // close ahead), and the last refusal (`block`: the vehicle behind the plan's refusal, its distance ahead and to the side
  // in this road's frame, its speed, and whether it was on another road projected onto this one)
  hopLog = { n: 0, peak: 0, T: 0, cost: 0, over: '' as string | null, short: null as string | null, warn: false, apex: 0, air: 0, landV: 0, landMph: 0, refused: '', refusedN: 0,
    refusedAt: -1e9, block: null as { kind: string; ds: number; dd: number; v: number; other: boolean } | null };
  private driving = 'rossini-gt';    // the car applyCarChoice last put into the physics and the scene
  private ownerPick: string | null | undefined;   // owner mode's car, kept on this device apart from the profile (undefined: not read yet)
  // a story errand (story.ts): set from the phone before a Free Drive, live during it (the sign, the time left)
  private pendingErrand: ErrandJob | null = null;
  errand: { job: ErrandJob; sign: Sign; t: number } | null = null;
  readonly radio = new Radio(() => this.audio.context, () => this.audio.musicBus, () => this.audio.noiseBuffer);
  private tunnel = 0;
  private prof = { t: 0, dist: 0, paid: 0, flush: 0 };
  private pace = 0;                  // your speed over the last few seconds (m/s), for the navigation card's time estimate
  // the blue chevrons on the road along the route (U2)
  readonly chevrons = new RouteChevrons({ diverge: (p, j) => this.sideOf(p, j), merge: (r, j) => this.sideOfMerge(r, j) });
  // the distance-earnings cap in m/s (cars.ts earnCapFor: the hypercar Unleashed in Free Drive), 0 for none
  private earnCap = 0;
  // Proximity chat (early), step 1 (src/net/chat.ts, loaded only when the owner turns it on): its frame hook, run after
  // the camera moves and before the frame is drawn; null while chat is off (nothing runs). adopt() puts its objects in the
  // scene (in the Retro style's materials while that style is on) or takes them out.
  chatFrame: ((dt: number) => void) | null = null;
  adopt(o: THREE.Object3D, on: boolean) {
    if (on) { this.scene.add(o); this.style?.restyle(o); } else { this.style?.unstyle(o); this.scene.remove(o); }
  }
  frames = 0;
  switches = 0;                      // how many times you've moved from one road to another (for tests)
  visited = new Set<string>();       // freeways driven this session (for tests and the profile)

  constructor(private host: HTMLElement, settings: Settings, private ev: GameEvents) {
    this.settings = graphicsFor(settings);     // (Ultra only for who has it: store/ultra.ts)
    // Cops & Robbers: pop-ups stay rare while a round is live (its own at most 3 lines go on the windscreen: tagSay). The game's other
    // notices (a clean mile, Rerouting...) wait for the round to end.
    const toast = ev.toast;
    // Held, not dropped (the brief's must-fix 2): critical and result notices, and the hourly break reminder, show when
    // the round's result card is up (or the round is left); tips and rewards are dropped as before
    this.ev = { ...ev, toast: (text, kind, prio) => {
      if (this.tag && !this.tag.result) {
        if ((prio === 'critical' || prio === 'result' || text === GOAL_COPY.breakNote) && !this.tagHeld.some((h) => h[0] === text)) this.tagHeld.push([text, kind, prio]);
        return;
      }
      toast(text, kind, prio);
    } };
    this.seedDisplay();
    const canvas = document.createElement('canvas');
    canvas.className = 'game-canvas';
    canvas.setAttribute('aria-label', 'The view from the driver\'s seat on an Orange County freeway');
    host.appendChild(canvas);
    // (a phone: no MSAA on the canvas itself; render/budget.ts says why)
    this.dev = deviceClass();
    leanTextures(this.dev.phone);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.dev.phone, powerPreference: 'high-performance', stencil: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    STEP_HOLD.into.drive = this.renderer;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    configureTextures(capPreset(QUALITY[settings.quality], this.dev).texture, this.renderer.capabilities.getMaxAnisotropy());
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 2000);
    this.scene.add(this.camera);
    this.env = new Environment(this.scene, this.renderer);
    this.programs = new Programs(this.renderer, this.env.rainMat); this.scene.add(this.programs.group);
    this.env.nightLights = true;   // (freeway pass 4) the environment map's night: a dark ground, the lamps' glints
    this.env.set(settings.time, settings.weather, true);
    this.car = new PlayerCar();
    this.scene.add(this.car.root);
    this.scene.add(this.chevrons.mesh);
    this.scene.add(this.pickups.group, this.chaseMarks.group, this.airShow.group, this.drops.group, this.loop.group);
    this.env.mood = this.airShow.sky;
    this.scene.add(this.tagMarks.group, this.splashView.group);
    this.drops.on = (e, n) => this.dropEvent(e, n); this.drops.join(this.chase); this.loop.on = (e, n) => this.loopEvent(e, n);
    this.jets = new ThrustJets(settings.quality === 'high' || settings.quality === 'ultra' ? 24 : 12);
    this.scene.add(this.jets.mesh);
    this.scene.add(this.streaks.lines); this.camera.layers.enable(STREAK_LAYER);   // (only this camera draws them)
    this.lend();
    this.driving = this.carId;
    this.applyDriver();
    // the earned cars first: syncGarage drops any store-only car (the OC Hypercar) the profile doesn't know it owns, and
    // would reset the chosen car to the first one, so a boot sync must see the earned Hypercar already in place
    // the Tempesta comes only from After Hours Cases now (src/ultra/rules.ts TEMPESTA): the Ultra wallet says whether a case
    // gave it; a save that had it before keeps it (progress.ts legacyTempesta). A case that gives it announces it at once.
    this.progress.caseCars = () => (ownsUltra(TEMPESTA.item) ? [TEMPESTA.car] : []);
    onUltra(() => { this.progress.caseUnlocks(); this.earnedCars(); });
    this.earnedCars();       // the cars miles, cases and Founders' Road have opened, outside the slot count
    this.syncStoreCars();                                         // a car from the store, outside the slot count
    this.progress.on((e) => this.onProgress(e));
    this.offFinish = watchFinish(() => this.configureCar());
    setFounderSerial(serialOf('plaque-founder-edition'));         // the plaque's number: the server's, on the entitlement row
    this.applyCarChoice();
    // a store paint equipped or no longer owned; a store car bought, restored on sign-in, refunded or signed out (the
    // car you drive changes on the menu at once, and mid-run at the next start, like the garage)
    if (BLOCKY_HANDS) this.offWardrobe = this.wardrobe.watch(() => this.configureCar());
    this.offStore = onStoreChange(() => { setFounderSerial(serialOf('plaque-founder-edition')); if (this.syncStoreCars() && this.attract) this.applyCarChoice(); else this.configureCar(); });
    this.syncAtmosphere(true);         // the menu opens in the car's atmosphere, no fade from the settings' sky
    this.input = new Input(canvas);
    // (after three's own listeners, added in the renderer's constructor: by the time ours runs it has a new context)
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestore);
    addEventListener('resize', this.onResize); addEventListener('ocu:bar', this.askBar);
    // the stage's own size, too: iOS can lay out a turned phone or a resized viewer's iframe after its resize event has
    // fired (the handler reads the old size), which left the drawing buffer at the old shape, stretched to the new one
    if (typeof ResizeObserver === 'function') { this.resizeObs = new ResizeObserver(this.onStageResize); this.resizeObs.observe(host); }
    document.addEventListener('visibilitychange', this.onVisibility);
    for (const k of ['pointerdown', 'pointerup', 'pointercancel']) window.addEventListener(k, this.onFinger, { capture: true, passive: true });
    // test hook: the sky camera's fallback from the start (renderSkyDirect); window.__game.setSkyFallback does it live
    try { if (new URLSearchParams(location.search).get('skyfallback') === '1') { this.setSkyFallback(true); this.skyCheck = 'forced (?skyfallback=1)'; } } catch { /* no query */ }
  }
  private resizeObs: ResizeObserver | null = null;

  // ----------------------------------------------------------------------------------------- set up
  async init() {
    this.ev.loading(true, 'Loading Orange County');
    // the crash mark goes in before the world is built, not only before the warm-up: a browser takes a few seconds to make
    // a write safe from a crash (warmJob marks again, riskTick clears it)
    if (this.dev.phone && this.warmNeeded()) { armGpuRisk(this.settings.quality, 'Loading'); this.riskArmed = true; this.riskAt = 0; this.riskFrames = 0; }
    try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]); } catch { /* fonts are optional */ }
    this.net = await Network.load();
    this.net.streetExitOpen = ramp => this.venueAllowed && !!ANAHEIM_EXITS[ramp.id];
    this.buildWorld();
    this.applyQuality();
    this.onResize();
    this.input.attach();
    this.startAttract();
    // (the app build: what the ad chunk may see and do; src/ads/hooks.ts)
    if (IOS_APP) adHooks.game = {
      camera: this.camera, net: this.net,
      adopt: (o, on) => this.adopt(o, on),
      run: () => (this.attract || this.over || this.foot ? null : this.mode === 'survival' ? 'pursuit' : 'free'),
      paused: () => this.paused || adHooks.run.hold,
      daylight: () => this.env.daylight,
      quality: () => this.settings.quality,
      player: () => ({ x: this.phys.x, z: this.phys.z }),
      continueChase: () => {
        const r = adHooks.run, P = this.pur;
        if (!r.hold || this.over) return;
        r.hold = false; r.continued = true; this.drops.close(); this.dropHeld();
        // back to where the car last was clear of the Busted meter, at the speed it had there; the units drop back
        // behind and come again as the heat sends them; the meter starts empty and can't fill for 8 s
        const sn = r.snap, path = (sn.ok ? sn.path : this.path) as Path;
        this.traffic.cars = this.traffic.cars.filter((c) => !c.cop); this.traffic.cops.length = 0;
        this.chase.squad.off(this.traffic);      // (their roadblock, truck or wedge is called off with them, so nothing warns of it)
        this.chase.tyres.reset();                // (and on good tyres: on the rims the car would brake itself from the speed it is given back)
        // (never into a car: the lane beside it where somebody is in the way)
        const at = sn.ok ? sn.s : this.phys.s, v = sn.ok ? Math.max(0, sn.v) : Math.max(PACE_MPH[P.heat], this.floorMph) / MPH;
        if (!this.streetChase) this.placeCar(path, at, this.landing(path, at, path.laneOf(sn.ok ? sn.d : this.phys.d), v), v);
        // (and nobody close round it, more the faster it goes: he has just looked up from an ad)
        if (!this.streetChase) this.traffic.clearAround(this.phys.x, this.phys.z, clamp(60 + this.phys.vx * 1.5, 120, 200));
        // (a wall you had passed is ahead of you again: it is called again)
        for (const k of this.chase.strips.list) if (k.passed) k.live = false;      // (spikes you had driven over are used up: they are pulled off the road, not ahead of you again)
        for (const w of this.chase.wall.list) if (w.live && w.path === this.path && w.s > this.phys.s) { w.passed = w.called = w.hit = false; w.gap = 99; }
        this.highlights.cancelGap();
        P.bust = P.left = P.block = 0; P.near = -1; P.tail = -1; P.spawnT = 6; r.graceUntil = P.t + 8;
        if (this.walled) { this.unwreck(); this.wallFree = this.bests.forgiveUntil = this.time + CHASE.swat.grace; }
        this.audio.resume(); this.last = performance.now(); this.acc = 0;
        this.ev.toast('Chase continued · this run is off the leaderboard', 'info');
      },
      endBusted: () => { const r = adHooks.run; if (!r.hold || this.over) return; r.hold = false; this.audio.resume(); this.endRun(this.walled ? WALLED : 'Busted'); },
      resultsUp: () => (this.stage === 'over' && !this.paused ? this.starts : 0),
      quiet: (on) => { if (on) this.audio.suspend(); else if (!this.paused) this.audio.resume(); },
    };
    this.drops.finds.flush();                                    // gems an earlier page found and could not write yet
    const warm = this.warmNeeded();
    await this.prebuild('Building the freeway', 0, warm ? 0.6 : 1);
    await this.warmUp('Building the freeway', 0.6, 1);           // High and Ultra: the menu's drive ready before it shows
    this.ready = true; this.publish();
    this.ev.loading(false);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    window.setTimeout(() => this.menuSound(), 300);               // (after the menu's first frames; a link that goes straight to a venue has left it by then)
  }

  private buildWorld() {
    this.programs.release();
    if (this.roads) { this.roads.clear(); this.scene.remove(this.roads.group, this.roads.lampGroup); }
    if (this.terrain) { this.terrain.clear(); this.terrain.dispose(); this.scene.remove(this.terrain.group); }
    this.syncLive();
    const q = this.live;                 // the live preset: the governor's draw distance and scenery reach the world
    this.roads = new Roads(this.net, q); this.scene.add(this.roads.group, this.roads.lampGroup);
    this.terrain = new Terrain(this.net, q, () => this.env.daylight); this.scene.add(this.terrain.group);
    if (!this.traffic) { this.traffic = new Traffic(this.net); this.scene.add(this.traffic.group); this.traffic.sunBox = this.env.castsNear; this.traffic.viewer = this.camera; this.traffic.setHero(this.preset().post && !retroOn(this.settings)); }
    this.traffic.drawReach = q.drawDistance * 1.15;     // (what is drawn; which cars there are is the same in every look: TRAFFIC_REACH)
    this.env.setFlareOccluders([this.roads.group, this.traffic.group], [this.terrain.group], (o, d) => this.car.sunBlocked(o, d));
    this.applyDensity();
  }
  private applyDensity() {
    const d = DENSITY[this.density];
    this.traffic.level = { perKmLane: d.perKmLane, bold: d.bold, speed: d.speed };
  }

  // build everything in view before showing it (yielding now and then so the page stays alive). The loading bar runs
  // from..to as the chunks and tiles in reach are built (what is left is counted at each yield: Roads.pending, Terrain.left)
  private async prebuild(text: string, from = 0, to = 1) {
    this.ev.loading(true, text, from);
    if (this.city) { this.stream(25); return; }
    const p = this.phys, h = p.psi;
    let done = 0, slice = performance.now();
    for (let i = 0; i < 1800; i++) {
      // A three-level interchange costs much more than an open road.
      // Check the elapsed budget after each small batch, not every 36 chunks.
      const a = this.roads.update(p.x, p.z, Math.sin(h), Math.cos(h), 2), b = this.terrain.update(p.x, p.z, 1);
      if (a === 0 && b === 0) break;
      done += a + b;
      if (performance.now() - slice >= 8) {
        const left = this.roads.pending(p.x, p.z) + this.terrain.left;
        this.ev.loading(true, text, from + (to - from) * (done / Math.max(1, done + left)));
        await new Promise((r) => setTimeout(r, 0));
        slice = performance.now();
      }
    }
    this.ev.loading(true, text, to);
  }

  // ----------------------------------------------------------------------------------------- the warm-up
  // (owner, 2026-11-24: "make sure it doesn't lag when choosing ultra ... have everything set and working smoothly before
  // the game starts playing ultra"). Measured on SwiftShader (PROJECT_OC_TECHNICAL_NOTES, "The warm-up"): what landed
  // on the first driven frames of an Ultra run was not chunk building (the prebuild already builds everything within
  // the draw distance) but first-use work on the GPU: the cockpit's and the mirrors' first draws, the post passes' and
  // mirrors' render targets, the geometry buffers three uploads at a first draw, and the GPU's own pipeline for each
  // new draw state, which a browser builds at the first draw, not at the shader compile. So on the presets with post
  // (High and Ultra) that work is done behind the loading screen, in order: every texture the scene's materials hold
  // is uploaded (initTexture, the hidden parts too); every material's program is compiled (compileAsync, in parallel
  // where the browser can) for the render target the main view draws into (three keys a program on its output's tone
  // mapping and colour space: the composer's linear target, not the screen); then one hidden frame from every camera
  // View cycles to (the shadow map and its depth materials, the mirrors, the post passes and their targets at the final
  // size, the GPU's pipelines), each finished on the GPU (a one-pixel read) before the bar moves on. The frame loop
  // draws nothing meanwhile (`warming`), and the governor doesn't see the gap. Low, Medium and Retro prepare their
  // actual shaders and shadow storage only. Warm-ups run one at a time (warmChain).
  private warming = 0;
  private starts = 0;                // runs started (a switch's sheet doesn't take down a newer run's loading screen)
  // A new preset, in place (owner's brief, 2026-12-21: "no loading screen, fade or restart"): the last picture is held as a
  // still over the canvas while the new preset is built and warmed up underneath, and goes with the first real frame of it.
  // The drive is where it was: nothing moves meanwhile (the frame loop waits for the warm-up), paused or not. The still is
  // one frame in memory for as long as the change takes, then freed.
  private still: HTMLCanvasElement | null = null;
  private holdStill() {
    if (this.still || this.gpuGone() || !this.raf || !this.roads || document.hidden || this.covered) return;
    try {
      const cv = this.renderer.domElement;
      this.draw(performance.now(), 0);                           // (the drawing buffer keeps nothing between frames: draw, then copy at once)
      const s = document.createElement('canvas'); s.width = cv.width; s.height = cv.height;
      const x = s.getContext('2d'); if (!x) return;
      x.drawImage(cv, 0, 0);
      s.className = 'game-still'; s.setAttribute('aria-hidden', 'true');
      cv.after(s); this.still = s;
    } catch (e) { console.warn('still', e); }
  }
  // the frame loop waits from the moment the preset changes until its warm-up is over
  private swaps = 0;
  private swapUnder() {
    this.swaps++;
    void this.warmUp(null).finally(() => { this.swaps--; this.lastDrawn = 0; this.last = performance.now(); });
  }
  private dropStill() { const s = this.still; if (!s) return; this.still = null; s.remove(); s.width = s.height = 0; }
  /** the graphics choice that is drawn now (the gate's answer, not always the saved choice) */
  get graphics() { return graphicsOf(this.settings); }
  /** a change of preset is still on its way to the screen */
  get switching() { return !!this.still || this.swaps > 0 || this.warming > 0; }
  // the seconds of the free Ultra try, as they are driven in Free Drive (store/ultra.ts keeps the count)
  private tryMs = 0;
  /** (tests, through App's __ultra) the try's last second was spent by hand */
  tryEnded() { this.ev.tryOver?.(); }
  private tryTick(intervalMs: number) {
    if (!tryRunning()) { this.tryMs = 0; return; }
    if (this.paused || this.attract || this.intro || this.foot || this.mode !== 'free' || this.settings.quality !== 'ultra') return;
    this.tryMs += Math.min(1000, Math.max(0, intervalMs));
    if (this.tryMs < 500) return;
    const s = this.tryMs / 1000; this.tryMs = 0;
    // (every effect stepped down, and still aiming at a steady 30: this device can't hold Ultra)
    if (spendTry(s, this.govOn() && this.gov.target === T30 && this.gov.level >= this.gov.rungs.length) === 'over') this.ev.tryOver?.();
  }
  private warmChain: Promise<void> = Promise.resolve();
  // the crash-loop breaker (render/budget.ts): when the last phone warm-up finished (0: none pending), frames since
  private riskArmed = false;
  private riskAt = 0;
  private riskFrames = 0;
  // the mark goes once the preset has drawn 30 frames over 15 s after its warm-up: it held. (A phone that dies before
  // that boots on Retro Low next time; a preset left for Retro or Medium clears it at once.)
  private riskTick() {
    if (!this.riskArmed) return;
    if (!this.preset().post) { this.riskArmed = false; this.riskAt = 0; clearGpuRisk(); return; }
    if (this.riskAt && this.warming === 0 && ++this.riskFrames >= 30 && performance.now() - this.riskAt > 15000) { this.riskArmed = false; this.riskAt = 0; clearGpuRisk(); }
  }
  /** the last warm-up (tests): why, how long, programs before and after, textures, the views drawn */
  warmLog: { why: string; ms: number; programs: [number, number]; textures: number; views: string[] } | null = null;
  warmNeeded() { const q = this.preset(); return q.post && !this.style; }
  /** (tests) resolves once every warm-up asked for so far is done */
  warmIdle(): Promise<void> { return this.warmChain; }
  private warmUp(text: string | null, from = 0, to = 1, views: CamMode[] = CAMS): Promise<void> {
    const job = this.warmChain.then(() => this.warmJob(text, from, to, views)).catch((e) => console.warn('warm-up', e));
    this.warmChain = job;
    return job;
  }
  // what only speed brings on (the Founder flames, the streaks of air, the hop's jets): drawn once in the unseen frames too. A program
  // is made there with the rest, but a phone's chip finishes it at its first draw, and that was at 150 mph in the middle of a drive
  private warmSpeed(on: boolean) {
    this.fire?.warm(on); this.jets.warm(on);
    if (on ? !this.streaks.lines.visible : !this.streaks.shown) this.streaks.lines.visible = on;
  }
  private async warmJob(text: string | null, from: number, to: number, views: CamMode[]) {
    if (this.ctxLost || !this.net || !this.roads) return;
    if (!this.attract) this.car.armsReady();
    const world = this.roads, composer = this.composer;
    const r = this.renderer, gl = r.getContext(), stale = () => this.ctxLost || gl.isContextLost() || world !== this.roads || composer !== this.composer;
    const t0 = performance.now(), p0 = r.info.programs?.length ?? 0;
    const say = (k: number) => { if (text) this.ev.loading(true, text, from + (to - from) * k); };
    // on a phone (2026-11-24, the iPhone crash) the work is staged: the yields wait for a display frame (the browser
    // composites, and frees what was let go, between the steps), textures go up four at a time, and only those of parts
    // that can show: a part hidden now that a camera View shows (the cockpit from outside) is uploaded by that View's
    // hidden frame below, one View per frame
    const phone = this.dev.phone;
    const breathe = () => new Promise<void>((res) => { if (phone && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(res, 0)); else setTimeout(res, 0); });
    // the crash-loop breaker (render/budget.ts): marked before a phone's High or Ultra warm-up, cleared once it has drawn
    const post = this.warmNeeded();
    if (phone && post) { armGpuRisk(this.settings.quality, text ?? 'quiet'); this.riskArmed = true; this.riskAt = 0; this.riskFrames = 0; }
    const px = new Uint8Array(4);
    const finish = () => { try { r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } catch { /* a lost context */ } };
    this.warming++;
    try {
      if (!post) {
        // Queue the actual programme variants before the first live frame,
        // without uploading the hidden parts of a low-tier car or world.
        // (with the lamps and beams of this hour first: they were still the menu's, so a set was made that was never used
        // and what was missing came on the first driven frames)
        this.weatherTick(0);
        if (this.style) this.style.precompile(this.scene, this.camera);
        else r.compile(this.scene, this.camera);
        if (this.prepareShadowStorage()) { await breathe(); if (stale()) return; }
        this.near(); this.ahead();
        // (a run that may meet the Golden Ribbon: its programs drawn with once, here, so none is finished on the road)
        if (this.loop.warm(true)) try { await this.compiled(new Set(this.loop.look!.materials)); if (!stale()) { this.draw(performance.now(), 0); finish(); } } finally { this.loop.warm(false); }
        return;
      }
      // the scene as the first frame will have it: the lamps and beams for this hour and weather, and the environment
      // map for this sky (a run's start sets its atmosphere: the map would otherwise be made on its first seconds)
      this.weatherTick(0);
      await this.env.warmSky(breathe, stale); if (stale()) return;
      this.env.flushEnv();
      // 1. textures (a traffic class not on the road yet, the cockpit while the view is outside: hidden, still uploaded)
      const tex = this.sceneTextures(phone);
      for (const v of [this.scene.environment, this.scene.background]) {
        if (v instanceof THREE.Texture && !v.isRenderTargetTexture) tex.add(v);
      }
      let i = 0, batch = 0, slice = performance.now();
      for (const t of tex) {
        i++;
        if (!t.image) continue;
        // initTexture is idempotent. A texture shared with the last view
        // shouldn't cost another display frame just for being in the set.
        const resident = r.info.memory.textures;
        r.initTexture(t); this.warmTex.add(t);
        if (r.info.memory.textures > resident) batch++;
        if (batch >= (phone ? 4 : 12) || performance.now() - slice >= 5) {
          say((0.25 * i) / tex.size);
          await breathe(); if (stale()) return;
          slice = performance.now(); batch = 0;
        }
      }
      say(0.25); await breathe();
      if (stale()) return;
      // 2. programs, for the target the main view draws into (the composer's; the live mirrors draw into the same kind)
      const prev = r.getRenderTarget();
      r.setRenderTarget(this.composer ? this.composer.renderTarget1 : null);
      let made: Set<THREE.Material>;
      try { made = r.compile(this.scene, this.camera) as unknown as Set<THREE.Material>; } finally { r.setRenderTarget(prev); }
      this.near(); this.ahead();
      await this.compiled(made);
      if (stale()) return;
      // Split the six cube faces and PMREM filter over display turns. Never
      // yield with a hidden mesh or shifted sky still installed.
      if (this.probeEvery()) {
        const steps = this.probe.flushSteps(r, this.scene, this.car.root.position, this.phys.psi, this.probeArgs());
        let face = 0;
        for (;;) {
          this.probeBackdrop(true);
          let done: boolean;
          try { done = !!steps.next().done; } finally { this.probeBackdrop(false); }
          if (done) break;
          say(0.35 + ++face * 0.025);
          await breathe(); if (stale()) return;
        }
        this.probeCycle = this.probe.stats.cycles; this.probeMaterials();
      } else this.probe.dispose();
      if (this.prepareShadowStorage()) { await breathe(); if (stale()) return; }
      say(0.55); await breathe();
      if (stale()) return;
      // 3. a hidden frame from each camera (on the menu its own film camera only), finished on the GPU
      const list: CamMode[] = this.attract ? ['cinematic'] : views;
      const keep = { cam: this.cam, blend: this.camBlend, free: this.input.freeLook, p: this.camera.position.clone(), q: this.camera.quaternion.clone(), fov: this.camera.fov,
        near: this.camera.near, chase: this.chasePos.clone(), fwd: this.chaseFwd.clone(), cineT: this.cineT, cineShot: this.cineShot, dip: this.dip.t };
      let mine: CamMode | null = null;                           // the camera this warm-up put in (a View press meanwhile wins)
      this.loop.warm(true);                                      // (a run that may meet the Golden Ribbon: drawn with here once, unseen)
      this.warmSpeed(true);
      try {
        for (let k = 0; k < list.length; k++) {
          if (mine !== null && this.cam !== mine) break;           // the camera was changed while this one yielded
          this.cam = mine = list[k]; this.camBlend = 1; this.input.freeLook = list[k] === 'free';
          this.updateCamera(1);                                  // (a whole second: the chase and film cameras settle where they'd be)
          this.draw(performance.now(), 0);
          finish();
          say(0.55 + (0.45 * (k + 1)) / list.length);
          await breathe();
          if (stale()) return;
        }
      } finally {
        this.loop.warm(false); this.warmSpeed(false);
        if (mine === null || this.cam === mine) { this.cam = keep.cam; this.camBlend = keep.blend; this.input.freeLook = keep.free; }
        this.camera.position.copy(keep.p); this.camera.quaternion.copy(keep.q); this.camera.fov = keep.fov; this.camera.near = keep.near; this.camera.updateProjectionMatrix();
        this.chasePos.copy(keep.chase); this.chaseFwd.copy(keep.fwd); this.cineT = keep.cineT; this.cineShot = keep.cineShot; this.dip.t = keep.dip;
        const v = this.view3(); this.car.setOutsideView(!(v === 'cockpit' || v === 'free'));
      }
      // the driver's own word that it ran short (a phone's warm-up is where the memory is asked for): Ultra's lighter
      // version from here on, prepared at once behind the same screen, rather than losing the context a minute later
      if (phone && !leanUltra()) {
        let short = false;
        for (let i = 0; i < 8; i++) { const e = gl.getError(); if (e === gl.NO_ERROR) break; if (e === gl.OUT_OF_MEMORY) short = true; }
        if (short && !this.ctxLost) { markLean(); this.applyQuality(); await this.warmJob(text, from, to, views); return; }
      }
      this.warmLog = { why: text ?? 'quiet', ms: Math.round(performance.now() - t0), programs: [p0, r.info.programs?.length ?? 0], textures: tex.size, views: list };
      if (phone) this.riskAt = performance.now();                // the breaker's clock starts: riskTick clears the mark
    } finally {
      this.warming--;
      this.lastDrawn = 0;                                        // the next frame's interval isn't the loading screen's
      this.last = performance.now();
    }
  }

  // The programs of what is not there yet (render/Programs.ts), behind the same loading screen. `sky`: the hour or the weather
  // was changed in Settings during a drive, so both light sets are made there, while it is paused.
  private programs!: Programs;
  private withLamps(on: boolean, f: () => void) {
    const all: THREE.Light[] = [...this.car.beams, ...this.roads.activeLamps.slice(0, this.lampLightCount())], was = all.map((l) => l.visible);
    for (const l of all) l.visible = on;
    try { f(); } finally { all.forEach((l, i) => { l.visible = was[i]; }); }
  }
  // what this very drive draws: the shadow's casters, the reflection's sky
  private near() {
    const P = this.programs, r = this.renderer;
    if (!this.city) P.see([this.roads.group, this.terrain.group]);
    if (r.shadowMap.enabled) P.shadows(this.camera);
    this.env.compileEnv(); if (!this.style) this.env.compileFlare();   // (the sun's flare: on the screen, over the finished frame)
    if (this.attract) return;
    if (this.city && this.style) P.one(this.city.paving, this.camera, this.scene, this.style.pass.target);
  }
  // everything in the scene, for the lights set now
  private wholeScene() {
    const r = this.renderer, prev = r.getRenderTarget();
    try { r.setRenderTarget(this.composer?.renderTarget1 ?? this.style?.pass.target ?? null); return this.programs.everything(this.camera, this.scene); }
    finally { r.setRenderTarget(prev); }
  }
  // Anaheim's streets, from the freeway: their programs with the lamps lit or not, laid out for townStep. From a
  // sample of them, made for it and let go again, or from the district a ramp is coming to (`city`)
  private townAhead(on: boolean, city?: District) {
    if (this.programs.busy) return;
    const target = this.composer?.renderTarget1 ?? this.style?.pass.target ?? null;
    this.townLit = on;
    this.programs.town({ key: String(on), camera: this.camera, scene: this.scene, target, shadow: this.renderer.shadowMap.enabled, mirror: !!this.composer,
      also: this.style ? (d) => d.paving : undefined,      // (a tile that streams in later is drawn once with the district's own, before Retro's)
      district: () => {
        if (city) return city;
        const q = this.benchQ ?? this.settings.quality;
        return District.sample(q === 'high', q === 'ultra');
      }, dress: city ? [] : [(d) => { const at = lotPlan('stoppage').at; syncLotNeon(d, at[0], at[2], !!this.style); }, (d) => { this.style?.restyle(d.group); }], close: (d) => { if (city) return; this.style?.unstyle(d.group); d.dispose(); } });
  }
  private townLit = false;
  private townStep(ms: number, wait = false) { if (this.programs.busy) try { this.withLamps(this.townLit, () => this.programs.step(ms, wait)); } catch (e) { console.warn('programs ahead', e); } }
  // A ramp between Anaheim and the freeway whose programs are not there (a drive started the moment the menu showed): asked for
  // a few a frame from the first metres of the ramp, by the browser beside the drive, and the far side is shown once they
  // are done, `last` m before the seam at the latest. Then the rest is made by the frame that shows it, as it always was.
  private rampReady(v: RampView, left: number, last: number) {
    const P = this.programs, lit = this.car.beams[0]?.visible ?? false;
    if (this.townAsked !== v) {
      if (P.busy) return left < last;                            // (another ramp's, still being asked for)
      this.townAsked = v;
      P.see([this.roads.group, this.terrain.group]);
      if (P.knows(String(lit))) return true;
      this.style?.restyle(v.city.group);                         // (as the show itself does: Retro's own materials are what is drawn)
      this.townAhead(lit, v.city);
    }
    return P.settled || left < last;
  }
  private townAsked?: RampView;
  // (its district went: so does what was still to be asked for from it)
  private townGone(v?: RampView) { if (!v || this.townAsked === v) { if (this.townAsked) this.programs.drop(); this.townAsked = undefined; } }
  // and what it can only come to later: the other light set. Asked for behind the loading screen and not waited for: the driver
  // makes it beside the rest of the loading. Anaheim's are the menu's work or the ramp's (drawUnderCover, rampReady): no start
  // waits for them
  private ahead(sky = false): Set<THREE.Material> {
    const made = new Set<THREE.Material>();
    if (this.attract) return made;
    const lit = this.car.beams[0]?.visible ?? false, both = sky || this.env.lampsMayChange(90);
    for (const on of both ? [lit, !lit] : [lit]) this.withLamps(on, () => {
      if (on === lit) return;
      for (const m of this.wholeScene()) made.add(m);
      if (this.city && this.style) this.programs.one(this.city.paving, this.camera, this.scene, this.style.pass.target);
    });
    return made;
  }
  // Settings, over a paused drive: another hour or weather may light the lamps or put them out. Asked for at once, and not waited
  // for: the frames go on, and Resume is never held (the sound and the HUD would run over a still picture)
  private otherSky() {
    this.warmChain = this.warmChain.then(() => {
      if (this.attract || this.over || this.ctxLost || !this.roads || this.driveParked) return;
      const T = this.settings;
      if (this.env.lampsOnAt(T.time, T.weather) !== (this.car.beams[0]?.visible ?? false) || this.env.lampsMayChange(90)) this.ahead(true);
    }).catch((e) => console.warn('the other sky', e));
  }

  // Wait for a compile's programs. three's compileAsync never settles once the context is lost (the programs are never
  // ready), so a loss there left `warming` up and the page black and dead for good (2026-12-22). This one ends on a
  // loss, and after 30 s in any case: a program not ready by then is finished by its first draw.
  private async compiled(made: Set<THREE.Material>) {
    const end = performance.now() + 30000, props = this.renderer.properties, seen = this.losses;
    for (;;) {
      for (const m of made) {
        const p = (props.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram;
        if (!p || p.isReady()) made.delete(m);
      }
      if (!made.size || this.ctxLost || seen !== this.losses || performance.now() > end) return;
      await new Promise((res) => setTimeout(res, 10));
    }
  }

  findMain(label: string) { return this.net.mains.find((m) => m.label === label) ?? this.net.mains[0]; }
  // every real exit on a carriageway, from the guide signs in the map data, in order along the road
  exitsFor(label: string): Exit[] {
    const out: Exit[] = [], seen = new Set<string>();
    for (const g of this.net.signs) {
      if (!g.path.main || g.path.label !== label) continue;
      const key = `${label} @ ${Math.round(g.s)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, text: g.text.join(' / '), s: g.s, mi: g.s / 1609.344, side: g.side });
    }
    return out.sort((a, b) => a.s - b.s);
  }
  // the real exit nearest a place (a home, homes.ts): its carriageway, its Settings.exit key, and how far its sign is
  // from the place in metres. Every direction is considered; the nearest sign wins.
  nearestExit(x: number, z: number): { label: string; exit: Exit; dist: number } | null {
    let best: { label: string; exit: Exit; dist: number } | null = null;
    const p = { x: 0, y: 0, z: 0, h: 0 };
    for (const g of this.net.signs) {
      if (!g.path.main || NOT_AN_EXIT.test(g.text.join(' '))) continue;
      g.path.at(g.s, 0, p);
      const d = Math.hypot(p.x - x, p.z - z);
      if (best && d >= best.dist) continue;
      const label = g.path.label;
      best = { label, dist: d, exit: { key: `${label} @ ${Math.round(g.s)}`, text: g.text.join(' / '), s: g.s, mi: g.s / 1609.344, side: g.side } };
    }
    return best;
  }
  // the sign a Settings.exit key names, if the data still has it
  private resolveExit(key: string): Sign | null {
    const m = /^(.+) @ (\d+)$/.exec(key);
    if (!m) return null;
    const s = Number(m[2]);
    let best: Sign | null = null;
    for (const g of this.net.signs) if (g.path.main && g.path.label === m[1] && Math.abs(g.s - s) < 20 && (!best || Math.abs(g.s - s) < Math.abs(best.s - s))) best = g;
    return best;
  }

  private ghostRun: MileRun | null = null;
  private stopMile() { this.ghostRun?.dispose(); this.ghostRun = null; }
  private placeCar(path: Path, s: number, lane: number, speed: number) {
    this.stopMile(); this.drops.off(); this.loop.off();
    this.bests.minute.broken();                                 // a reset or a teleport breaks the 60 s stretch
    this.apPush = 0;                                            // (and Auto-drive's gas-held speed)
    this.path = path;
    // StreetGraph paths also use main-road geometry. Only freeway
    // carriageways count toward visits and interchange awards.
    if (this.city) this.lastMain = null;
    else if (path.main) { this.lastMain = path; this.visited.add(path.label); }
    this.phys.placeAt(path, s, path.laneCenter(clamp(lane, 0, path.lanes - 1)), speed);
    this.phys.ext.fx = 0; this.phys.ext.fz = 0;
    this.jets?.clear(); this.fire?.clear();
    this.focusOnLand = false;                                   // a Focus Time queued in a hop is dropped by a reset
    this.phys.auto = true; this.manualUntil = 0;     // automatic for everyone (a shift holds the gear for a moment: actions())
    this.phys.handling = this.settings.handling;
    { const a = assistsFor(this.settings); this.phys.abs = a.abs; this.phys.tc = a.tc; }   // ABS always, TCS by the handling (settings.ts assistsFor)
    this.shake = this.shakeTime = 0; this.dip.t = 1; this.head.set(0, 0, 0);
    this.car.teleport(this.phys, true);
    this.recentre();
  }
  private recentre() {
    const dx = Math.round(this.phys.x - ORIGIN.x), dz = Math.round(this.phys.z - ORIGIN.z);
    if (Math.abs(dx) < 1 && Math.abs(dz) < 1) return;
    ORIGIN.x += dx; ORIGIN.z += dz;
    this.roads?.rebase(); this.terrain?.rebase(this.phys.x, this.phys.z);
    this.camera.position.x -= dx; this.camera.position.z -= dz;
    this.chasePos.x -= dx; this.chasePos.z -= dz;
    this.camFrom.p.x -= dx; this.camFrom.p.z -= dz;
    this.car.update(0, 1, this.phys, false, this.time);
  }

  private startAttract() {
    this.exitActivity();
    this.endTag();
    this.streetChase = undefined;
    this.leaveCity();
    this.soundtrack?.stop(); this.soundtrack?.free();
    addEventListener('pointerdown', this.menuTouch, true); addEventListener('keydown', this.menuTouch, true);
    if (this.audio?.ready && this.settings) { this.menuMusic.setVolume(this.settings.pursuitMusic); this.menuMusic.play(); }
    this.attract = true; this.over = false; this.endCard = false; this.starting = false; this.mode = 'free'; this.unwreck(); this.endComic();
    if (this.loan?.used) this.loan = null;                    // (the one drive is over)
    if (this.driving !== this.carId) this.applyCarChoice();   // (a car chosen over the drive that just ended: takeCar)
    this.publish();
    this.held = null; this.pickups.reset(false); this.loop.begin(false, 0, REDUCED_MOTION); this.loopSound?.free(); this.drops.begin(false);
    if (this.gov.rungs.length) this.govLadder(true);
    this.syncAtmosphere();
    this.setHyper(false);
    const m = this.findMain('I-405 North');
    this.placeCar(m, m.len * 0.12, 1, 28);
    this.apLane = 1;
    this.setRoute(null);
    this.traffic.reseed(405);
    this.traffic.fill(this.view());
    this.cam = 'cockpit'; this.camBlend = 1;
    this.audio.silence();
  }

  // `diff`: one of the menu's three difficulties (a timed run, Speed Survival's rules: pass 'survival'); null is Free Drive, with the
  // player's own traffic (settings.density). A difficulty sets its own traffic for the run, never the saved setting.
  // `opts.intro`: the player's own start (App's Start run, Restart, Drive again): a Pursuit run opens with its intro
  // (introPlan). A start without it (the suite's, restart()) has none.
  // Every start ends in a drive that obeys the controls or on the menu, whatever fails (2026-12-22).
  async start(...a: Parameters<Game['prepareRun']>): Promise<void> {
    const run = this.starts + 1;
    try { await this.prepareRun(...a); } catch (e) {
      console.warn('start', e);
      if (run !== this.starts) return;                           // (a newer start has the screen)
      try { this.quitToMenu(); } catch (err) { console.warn('back to the menu', err); this.paused = false; this.starting = false; this.over = false; this.attract = true; }
      this.ev.loading(false); this.publish();
      this.ev.toast('That drive could not start. Try again', 'bad');
    }
  }
  private async prepareRun(mode: Mode, startLabel = this.settings.start, diff: Difficulty | null = null, opts: { intro?: boolean; explicitStart?: boolean; ghost?: Ghost | null; activity?: string; tag?: boolean; testRide?: boolean } = {}) {
    mode = modeOf(mode);
    this.exitActivity();
    this.endTag();
    this.endIntro('start');               // only Free Drive and Speed Survival exist; anything older starts Free Drive
    const run = ++this.starts;
    this.starting = true;
    this.cancelMenuStills();
    // a graphics check still running on the menu ends here, and the player's preset is back before the warm-up prepares
    // it (the check would otherwise put it back mid-drive, a new composer and its targets on a driven frame)
    if (this.stopBench()) this.applyQuality();
    this.bankRun();                    // a run left by Restart keeps what it scored (Free Drive's Best drift, a timed run's Fastest Minute)
    const test = this.riding = TEST_RIDE && !!opts.testRide && canTestRide(this.settings.owner);      // (from here on: what was left has been kept)
    this.runDiff = mode === 'survival' ? (diff ?? 'medium') : null;   // a timed run always has a difficulty: Medium's normal rule when none is named
    this.applyDensity();
    this.leaveVenue(); this.leaveCity();
    if (mode === 'free' && !opts.tag) this.programs.drop(); else this.programs.letGo();      // (nothing of Anaheim's is made beside a start)
    fullModelOff(); this.underTex.clear(); this.car.cabinMirror?.forget();
    if (this.loan) { if (this.loan.used) this.loan = null; else this.loan.used = true; }   // (Restart is another drive: your own car)
    this.applyCarChoice(mode);
    this.releaseShowroomMaps();
    // the car's own ability comes with its tune (tuneFor): the hypercar's Unleashed tune in Free Drive has it, its race
    // tune in Speed Survival does not
    this.setHyper(tuneFor(carById(this.driving), mode).ability === 'hyper');
    this.audio.start();
    this.audio.vol = { master: this.settings.master, engine: this.settings.engine, ambient: this.settings.ambient };
    this.audio.applyVolumes();
    // Pursuit's music: fetched and decoded behind the loading screen (never in Free Drive, never at volume 0)
    this.menuMusic.stop(0.6);
    this.soundtrack.stop(); if (this.hotLow) { this.hotLow = false; this.soundtrack.duck(1); } this.scoreHot = false; this.heat5For = 0; this.endComic(); this.soundtrack.setVolume(this.settings.pursuitMusic);
    if (mode === 'survival') this.soundtrack.prepare(); else this.soundtrack.free();
    this.mode = mode; this.attract = false; this.over = false; this.endCard = false;
    releasePictures();                 // (the menu's pictures, about 3 MB each decoded: the way back asks for them again)
    this.publish();
    this.govLadder(true);              // Speed Survival's ladder has no traffic step: the steps taken carry over
    this.syncAtmosphere(true);         // a run opens in the player's own time and weather, behind the loading screen
    const st = STARTS.find((x) => x.label === startLabel) ?? STARTS[0];
    // "start at your exit": on that exit's carriageway, 450 m before its sign, so the first thing you see is your exit
    const outing = mode==='free' && opts.activity ? ACTIVITY_ROUTES.find(r=>r.id===opts.activity) : undefined;
    if (opts.explicitStart || outing) this.pendingErrand = null;
    const exit = opts.explicitStart || outing ? null : this.resolveExit(this.settings.exit);
    // A saved Free Drive street must never opt a normal Pursuit into an unranked run.
    const challenge = mode === 'survival' && opts.explicitStart ? STREET_CHASES.find(r => r.label === startLabel) : undefined;
    const district = outing?.points[0] ?? ((mode === 'free' || challenge) && !exit && !this.pendingErrand ? CITY_STARTS.find(a => a.label === startLabel) : undefined);
    const street = district && this.enterCity(district);
    if (outing && this.city) {
      const at=outing.points[0], q=this.city.graph.locate(at.x,at.z,at.h);
      this.placeCar(q.path,q.s,q.path.laneOf(q.d),0);
      this.outing = new ActivityRun(outing,this.boardNow());
    }
    // the menu's Cops & Robbers card: the Platinum Triangle's streets, in the middle of the arena
    const tagStart = mode === 'free' && opts.tag && this.city && !outing;
    if (tagStart && this.city) {
      // A quick tap can beat the menu's first Retro screen pass. Warm its unlit quad before the first drive frame.
      if (this.style) this.programs.one(this.style.pass.mat, this.camera, new THREE.Scene(), null);
      const q = this.city.graph.locate(ARENA_START.x, ARENA_START.z, ARENA_START.h);
      this.placeCar(q.path, q.s, q.path.laneOf(q.d), 0);
    }
    this.streetChase = challenge && this.city ? new StreetChase(this.city, challenge) : undefined;
    const m = street ? street.path : exit ? exit.path : this.findMain(st.label);
    const s0 = street ? street.s : exit ? clamp(exit.s - 450, 40, Math.max(40, m.len - 200)) : m.len * st.at;
    if (!street) this.placeCar(m, s0, test ? Math.floor((m.lanes - 1) / 2) : Math.min(1, m.lanes - 1), test ? RIDE_AT : mode === 'survival' ? 30 : 0);
    if (opts.ghost !== undefined && mode === 'free' && !exit && m.label === MILE_START && this.driving === MILE_CAR) {
      this.ghostRun = new MileRun(m, s0, this.phys.d, opts.ghost, (o, on) => this.adopt(o, on));
    }
    if (mode === 'free' && !street && !opts.explicitStart) this.startErrand(m, s0); else { this.errand = null; this.pendingErrand = null; }
    if (!street && !this.deviceRun && !test) this.earned(this.profile.add({ freeway: m.label }));
    this.setRoute(null);
    this.traffic.reseed(1000 + Math.floor(Math.random() * 1e6));
    if (!street) this.traffic.fill(this.view());
    this.highlights = new RunHighlights();
    this.pur = { on: mode === 'survival', heat: test ? 5 : HEAT_START[this.runDiff ?? 'medium'], t: 0, bust: 0, spawnT: 3, near: -1, tail: -1, warnT: 0, left: 0, block: 0, lane: 0, blockHeat: 0, under: 0, free: 0, cause: '' };
    this.traffic.heatPace = this.traffic.share = 1;
    if (IOS_APP) adRunReset(adHooks.run);
    this.copTune();
    this.beginChase();
    if (test) this.heatNow();
    this.streetChase?.patrol(this.traffic, this.view(), this.pur.heat, true);
    this.progress.runStart(); this.rewardsDrive.start();
    this.distance = 0; this.score = 0; this.combo = 1; this.comboT = 0; this.overtakes = 0; this.top = 0; this.pace = 0;
    this.streak = 0; this.bestStreak = 0; this.nearMisses = 0; this.collisions = 0;
    this.beginScores();
    if (test) this.bests.toasted = true;
    this.endAbility(); this.held = null;
    this.pickups.reset(mode === 'survival' && !challenge);   // Pursuit's pickups; Free Drive has none
    this.drops.begin(mode === 'survival' && !challenge && !this.deviceRun, this.chase.seed + 17);   // (its own seed: nothing else in the run draws another number for it)
    if (test) this.drops.close();      // (it finds nothing, as a run an ad continued)
    this.loop.begin(mode === 'survival' && !challenge && !this.deviceRun, this.chase.seed + 29, REDUCED_MOTION, () => new LoopLook(this.loop.laid!.n), test);
    if (this.loop.chosen) this.loopHear(); else this.loopSound?.free();
    this.input.recenter();
    const intro = this.introPlan(mode, !challenge && !!opts.intro);
    this.introPrewarm(intro);
    // A context lost while this ran (2026-12-22): the same start is prepared again once it is back, on Retro Low if the
    // game stepped down. The loading screen stays up meanwhile, under the "Graphics reset" card.
    for (;;) {
      const seen = this.losses, warm = this.warmNeeded();
      // Yielding in a busy interchange must not run the race clock or draw
      // unfinished chunks under the menu before the player has control.
      this.warming++;
      try {
        await this.prebuild(district ? district.label : 'Merging onto ' + m.label, 0, warm ? 0.5 : 1);
      } finally { this.warming--; }
      this.trimTextures();                                       // (before the warm-up adds this place's own)
      await this.warmUp(`Preparing ${presetFor(this.settings).label}`, 0.5, 1);   // High and Ultra: every camera ready before you drive
      if (run !== this.starts) return;                           // (a newer start, or the menu, has the screen)
      if (seen === this.losses && !this.ctxLost) break;
      await this.graphicsBack();
      if (run !== this.starts) return;
    }
    this.car.armsReady();                                          // (nothing left to cut, but for a driver changed while this ran)
    this.starting = false;
    // (a lost context's card still up: the drive waits, paused, under it; its Resume starts it)
    const wait = this.gfx !== 'ok';
    this.setPaused(wait);
    this.publish();
    this.ev.loading(false);
    if (this.driving === FOUNDER_CAR) this.wakeFounder();          // the Founder Edition's lights wake on the line
    this.car.startUp(reducedMotion());                             // (a prize car's own cockpit: its needles swing)
    this.last = performance.now();
    const what = (mode === 'survival' ? 'Coast Patrol is on you: stay ahead' : 'Free Drive') + (hasRaceTune(this.driving) ? (mode === 'free' ? ' · Unleashed' : ' · race tune') : '');
    if (tagStart) { this.tagFirst = 1; this.startTag(); }
    else if (outing) this.ev.toast(outing.points[0].label, 'info');
    else if (challenge) this.ev.toast(`Escape in ${distanceUS(challenge.metres)} · Braking assist at lights`, 'info');
    else if (this.ghostRun) this.ev.toast('Standing mile · Stay on I-405 North', 'info');
    else this.ev.toast(exit ? `${m.label} · your exit ahead: ${exit.text.join(' / ')}` : `${m.label} · ${what}`, 'info');
    if (!wait) this.beginIntro(intro); else this.traffic.setGhost(null);
    if (this.pur.on && !this.intro) this.soundtrack.play();   // (with the two shots up: from the second, introStep)
  }
  // ------------------------------------------------------------------------------------------ Pursuit's intro
  // (pursuitIntro.ts; owner, 2026-12-07.) The run is already made when it plays: start() has placed the car, filled
  // the traffic and set Pursuit's clock, and none of that is stepped until control. While a shot is up the frame loop
  // runs introStep in place of the simulation: the player's car is drawn back along its road and brought up to its
  // start at its start speed (phys.placeAt, the same call that placed it; control puts it back with the same
  // arguments), the traffic is drawn back with it (Traffic.rewind), and the patrol car is Traffic's ghost. So the
  // chase clock, the Busted meter, the pickups and the patrol cars' own logic begin at control exactly as without it
  // (introSnap before and after is the suite's check). Any key, tap or click ends it at once; so do a pause, the
  // suite's fastForward and a new start. The full intro plays on the session's first Pursuit run the player starts;
  // later ones get the lights' half-second flash over the HUD, with control at once. Reduced motion: one still.
  private intro: { kind: 'full' | 'still'; t: number; path: Path; s0: number; d0: number; v0: number; run: number; copD: number; hud: boolean; siren: boolean; before: string } | null = null;
  private introSeen = false;
  // after control: the shots' patrol car easing off behind the player (drawn only), until it is well back or 4 s pass
  private ghostOut: { t: number; path: Path; s: number; d: number; v: number } | null = null;
  /** (tests) the dropping-back patrol car: its gap behind the player (m), or null once it has gone */
  get ghostGap() { const g = this.ghostOut; return g ? this.phys.s - g.s : null; }
  private ghostOutStep(dt: number) {
    const g = this.ghostOut; if (!g) return;
    g.t += dt; g.v = Math.max(0, g.v - 3.5 * dt); g.s += g.v * dt;
    const gap = this.phys.s - g.s;
    // gone once well back, after 4 s, off the player's road, at the run's end, or if the player falls back onto it
    if (g.t > 4 || gap > 75 || gap < 6 || this.path !== g.path || this.over || !this.pur.on) { this.ghostOut = null; this.traffic.setGhost(null); return; }
    this.traffic.setGhost(g.path, g.s, g.d, g.v);
  }
  private introOutside = false;      // the shot is from outside the car (the seat's cabin view waits for the sweep's end)
  private introHoldT: number | null = null;
  private introN = 0;
  private icam: IntroCam = { p: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50, w: 0, shot: 1 };
  private iC = new THREE.Vector3(); private iF = new THREE.Vector3(); private iQ = new THREE.Quaternion(); private iM = new THREE.Matrix4();
  /** (tests) every intro this session: its kind, how it ended, the intro clock then, the run's state before and after */
  introLog: { kind: IntroKind; end: string; t: number; same: boolean; purT: number; steps: number }[] = [];
  /** (tests) the intro now: null with none up */
  get introState() { const I = this.intro; return I ? { kind: I.kind, t: I.t, shot: I.kind === 'still' ? 1 : this.icam.shot, w: this.icam.w, hud: I.hud, s: this.phys.s, s0: I.s0 } : null; }
  /** (tests) hold the intro's clock at t (null: let it run), for a frame at a chosen moment; and forget the session's first */
  introHold(t: number | null) { this.introHoldT = t; }
  introForget() { this.introSeen = false; }
  skipIntro() { this.endIntro('skip'); }
  /** (tests) where the two cars are on the screen in the intro's frame (-1..1 across and up; `front`: ahead of the camera) */
  introFrame() {
    const g = this.traffic.ghostCar; if (!this.intro || !g) return null;
    this.camera.updateMatrixWorld();
    const at = (v: THREE.Vector3) => { const front = v.clone().applyMatrix4(this.camera.matrixWorldInverse).z < 0; v.project(this.camera); return { x: v.x, y: v.y, front }; };
    const p = this.car.root.position;
    return { player: at(new THREE.Vector3(p.x, p.y + 0.6, p.z)), cop: at(new THREE.Vector3(g.x - ORIGIN.x, g.y + 0.7, g.z - ORIGIN.z)),
      cam: this.camera.position.toArray().map((v, i) => v + (i === 0 ? ORIGIN.x : i === 2 ? ORIGIN.z : 0)), fov: this.camera.fov, steady: this.traffic.barsSteady };
  }
  private introPlan(mode: Mode, asked: boolean): IntroKind | null {
    if (!asked || mode !== 'survival') return null;
    return this.introSeen ? 'flash' : reducedMotion() ? 'still' : 'full';
  }
  // behind the loading screen: the patrol car and its light bar drawn once by the warm-up's hidden frames, so the
  // first shot's first frame has nothing to build
  private introPrewarm(kind: IntroKind | null) {
    if (kind !== 'full' && kind !== 'still') return;
    const p = this.phys, path = this.path;
    this.traffic.setGhost(path, Math.max(0, p.s - 10), this.introCopD(), p.vx);
    this.traffic.render(0, 0);
  }
  private introCopD() { const path = this.path, lane = path.laneOf(this.phys.d); return lane + 1 < path.lanes ? path.laneCenter(lane + 1) : lane > 0 ? path.laneCenter(lane - 1) : this.phys.d + 1.9; }
  // the run's state the intro must leave as it found it
  private introSnap() {
    const p = this.phys, T = this.traffic;
    let ts = 0, tv = 0; for (const c of T.cars) { ts += c.s; tv += c.v; }
    return JSON.stringify([this.path.id, p.s, p.d, p.x, p.z, p.y, p.psi, p.vx, p.vy, p.r, p.gear, p.rpm, this.pur, this.score, this.distance, this.steps, this.top, this.held, this.overtakes, T.cars.length, T.cops.length, ts, tv, this.pickups.stats]);
  }
  private beginIntro(kind: IntroKind | null) {
    this.ghostOut = null;
    if (!kind) return;
    if (kind === 'flash') {
      this.traffic.setGhost(null);
      this.introLog.push({ kind, end: 'flash', t: 0, same: true, purT: this.pur.t, steps: this.steps });
      this.ev.intro?.('flash');
      const n = ++this.introN;
      setTimeout(() => { if (this.introN === n && !this.intro) this.ev.intro?.('off'); }, INTRO.FLASH * 1000);
      return;
    }
    this.introSeen = true; this.introN++;
    const p = this.phys, span = INTRO.TOTAL + INTRO.LEAD;
    const run = kind === 'full' && p.vx > 1 ? Math.max(0, Math.min(p.vx * span, p.s - 30)) : 0;
    this.intro = { kind, t: -INTRO.LEAD, path: this.path, s0: p.s, d0: p.d, v0: p.vx, run, copD: this.introCopD(), hud: false, siren: false, before: this.introSnap() };
    this.traffic.barsSteady = kind === 'still';
    this.introOutside = true; this.acc = 0;
    this.introPose();
    addEventListener('keydown', this.introSkip, true); addEventListener('pointerdown', this.introSkip, true);
    this.ev.intro?.(kind);
    if (kind === 'still') { this.intro.siren = true; this.audio.siren(1.1, INTRO.STILL + 0.3); }
  }
  private introSkip = (e: Event) => {
    if (!this.intro || (e as KeyboardEvent).repeat) return;
    e.stopImmediatePropagation();                                  // (the key or tap that skips does nothing else: no pause, no gear)
    if (e.type === 'keydown' && e.cancelable) e.preventDefault();
    this.endIntro('skip');
  };
  // the cars where the intro's clock has them: the player's car `run` metres back at the start, at its start at the end
  private introPose() {
    const I = this.intro!, span = INTRO.TOTAL + INTRO.LEAD;
    const left = I.kind === 'full' ? clamp((INTRO.TOTAL - I.t) / span, 0, 1) : 0, s = I.s0 - I.run * left;
    this.phys.placeAt(I.path, s, I.d0, I.v0);
    this.car.teleport(this.phys);
    this.traffic.setGhost(I.path, Math.max(0, s - copGap(I.kind === 'full' ? I.t : STILL_AT)), I.copD, I.v0);
    this.traffic.rewind = I.v0 > 1 ? (I.run * left) / I.v0 : 0; this.traffic.rewindPath = I.path; this.traffic.rewindV = I.v0;
  }
  private introStep(dt: number) {
    const I = this.intro!;
    if (this.introHoldT !== null) I.t = this.introHoldT; else I.t += dt;
    if (I.t >= (I.kind === 'full' ? INTRO.TOTAL : INTRO.STILL)) { this.endIntro('done'); return; }
    if (I.kind === 'full' && !I.siren && I.t >= INTRO.SHOT1 - 0.15) { I.siren = true; this.audio.siren(1.3, 2.5); }   // the siren rises into the cut
    if (I.t >= (I.kind === 'full' ? INTRO.SHOT1 : 0)) this.soundtrack.play();                       // the music comes in with the second shot
    if (I.kind === 'full' && !I.hud && I.t >= INTRO.HUD_AT) { I.hud = true; this.ev.intro?.('hud'); }
    this.acc = 0;
    this.introPose();
  }
  // the shot's camera, over the driving camera updateCamera has just worked out (wantP, wantQ, its field of view)
  private introCamera(fov: number): number {
    const I = this.intro!, g = this.traffic.ghostCar;
    if (!g) return fov;
    const psi = this.phys.psi;
    this.iC.set(g.x - ORIGIN.x, g.y, g.z - ORIGIN.z); this.iF.set(Math.sin(psi), 0, Math.cos(psi));
    const c = introCam(I.kind === 'full' ? I.t : STILL_AT, this.camera.aspect < 0.95, this.car.root.position, this.iC, this.iF, this.icam);
    this.iQ.setFromRotationMatrix(this.iM.lookAt(c.p, c.look, UP));
    // a driving camera inside the car's body (the seat, the hood): the sweep ends behind the car, where the chase camera
    // would stand, and cuts to it at the end, so the camera never passes through the tail and rear glass (2026-12-07)
    const P = this.car.root.position, inside = this.wantP.distanceToSquared(P) < 2.8 * 2.8, CUT = 0.93;
    let w = c.w, f1 = fov;
    if (inside && c.w < CUT) {
      const portrait = this.camera.aspect < 0.95;
      this.wantP.copy(P).addScaledVector(this.iF, portrait ? -8.2 : -6.6); this.wantP.y = P.y + (portrait ? 2.9 : 2.25);
      this.tmpV.copy(P).addScaledVector(this.iF, 3.5); this.tmpV.y += 0.9;
      this.wantQ.setFromRotationMatrix(this.iM.lookAt(this.wantP, this.tmpV, UP));
      this.iQ.setFromRotationMatrix(this.iM.lookAt(c.p, c.look, UP));
      w = smoothstep(0, 1, c.w / CUT); f1 = portrait ? 80 : 60;
    }
    if (inside && c.w >= CUT) w = 1;                                   // the cut into the car
    if (w <= 0) { this.wantP.copy(c.p); this.wantQ.copy(this.iQ); }
    else if (w < 1) {
      this.wantP.lerpVectors(c.p, this.wantP, w); this.wantP.y += Math.sin(Math.PI * w) * 0.4;   // a low arc over the patrol car's shoulder
      this.iQ.slerp(this.wantQ, w); this.wantQ.copy(this.iQ);
    }
    this.introOutside = c.w < CUT;
    const f = w >= 1 ? fov : lerp(c.fov, f1, w);
    this.camBlend = 1;
    if (this.camera.fov !== f) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
    return f;
  }
  // control: the run as start() made it, the driving camera, the HUD
  private endIntro(why: string) {
    const I = this.intro;
    if (!I) return;
    this.intro = null; this.introOutside = false;
    removeEventListener('keydown', this.introSkip, true); removeEventListener('pointerdown', this.introSkip, true);
    this.phys.placeAt(I.path, I.s0, I.d0, I.v0);
    this.car.teleport(this.phys);
    // the shots' patrol car stays on after control and drops back out of sight (it was gone on the frame control came:
    // 2026-12-07's "what looks off"). Drawn only, as in the shots: not one of the run's units, nothing it does counts.
    const gh = this.traffic.ghostCar;
    this.ghostOut = gh && (why === 'done' || why === 'skip') && I.kind === 'full' ? { t: 0, path: I.path, s: Math.min(gh.s, I.s0 - 8), d: I.copD, v: I.v0 } : null;
    if (!this.ghostOut) this.traffic.setGhost(null);
    this.traffic.rewind = 0; this.traffic.rewindPath = null; this.traffic.barsSteady = false;
    this.chaseFwd.set(Math.sin(this.phys.psi), 0, Math.cos(this.phys.psi));
    this.acc = 0; this.camBlend = 1; this.last = performance.now();
    if (why !== 'done') this.audio.sirenStop();
    if (this.pur.on && !this.over && !this.attract && (why === 'done' || why === 'skip' || why === 'pause' || why === 'test')) this.soundtrack.play();
    this.introLog.push({ kind: I.kind, end: why, t: I.t, same: this.introSnap() === I.before, purT: this.pur.t, steps: this.steps });
    this.ev.intro?.('off');
  }

  quitToMenu() { this.starts++; if (this.starting) this.ev.loading(false); this.endIntro('quit'); this.bankRun(); this.runDiff = null; this.applyDensity(); this.leaveVenue(); this.errand = null; if (!this.testRide) this.profile.save(); this.riding = false; this.radio.stop(); this.radio.station = -1; this.setPaused(false); this.startAttract(); }
  cycleRadio() { if (this.attract) return; this.audio.tunable(); this.audio.setMusicVolume(this.settings.music); this.ev.toast(this.radio.cycle(), 'info', 'result'); }   // ('result': the answer to the player's own press, never rationed: noticeQueue.ts quiet)
  // tune a station directly (the radio card), -1 for off
  tuneRadio(i: number) { if (this.attract) return; this.audio.tunable(); this.audio.setMusicVolume(this.settings.music); this.radio.tune(i); }
  // Ultra Realism opens at level 5; then each of its parts can be switched on its own
  get ultraOpen() { return this.profile.level >= 5; }
  private ultraOn() { return this.settings.ultra && this.ultraOpen && !this.attract; }

  // what this car does flat out (from its gearing and drag): Auto-drive's cruise stays under it
  private carTop() {
    const wheelTop = ((SPEC.redline * Math.PI) / 30) * SPEC.wheelR / (SPEC.gears[SPEC.gears.length - 1] * SPEC.final);
    const dragTop = Math.cbrt((SPEC.power * 0.9) / (0.5 * 1.225 * SPEC.CdA));
    return Math.min(wheelTop, dragTop);
  }
  /** the owner's test ride: Pursuit at Heat 5, the Golden Ribbon first thing, and nothing of the run is kept. False where there is no
   *  such thing (every build but the owner's, and owner mode off) */
  rideLoop() {
    if (!TEST_RIDE || !canTestRide(this.settings.owner)) return false;
    void this.start('survival', RIDE_FROM, 'medium', { explicitStart: true, testRide: true });
    return true;
  }
  // Heat 5 as it is once a run has got there: the road as empty and as fast
  private heatNow() {
    const T = this.traffic, X = this.chase;
    T.share = X.thin; T.heatPace = X.pace(this.heat4Traffic, this.heat5Traffic);
    T.fill(this.view());
    for (const c of T.cars) c.v = c.v0 * T.heatPace;
  }
  restart() {
    if (this.testRide) { if (!this.rideLoop()) this.quitToMenu(); return; }
    if (this.outing) void this.start('free',this.settings.start,null,{activity:this.outing.route.id});
    else if (this.streetChase) void this.start(this.mode, this.streetChase.route.label, this.runDiff, { explicitStart: true });
    else void this.start(this.mode);
  }

  // ------------------------------------------------------------------- driving or menu: one answer (2026-12-22)
  // (the owner's iPhone, v96: the menu's self-driving car with the driving controls over it, and none of them worked.
  // The App kept its own idea of the screen and "Resume" on the lost-context card set it to driving on the menu.) The
  // screen is now read off the game's state, and told to the App whenever it changes: at every transition, and on every
  // display frame in case something changed the state without saying so.
  private ready = false;                                       // init() is done
  private starting = false;                                    // a run is being prepared behind the loading screen
  private onFoot = false;
  private endCard = false;                                     // the finished run's result has been handed to the App
  private told: Stage | null = null;
  testHold = false;                                            // a test holds the world with `paused` and keeps the driving screen
  get stage(): Stage { return this.onFoot ? 'foot' : this.attract ? 'menu' : this.over && this.endCard ? 'over' : this.paused && !this.starting && !this.testHold ? 'paused' : 'playing'; }
  private publish() {
    if (!this.ready) return;
    const s = this.stage;
    if (s !== this.told) { this.told = s; this.ev.stage(s); }
  }
  private setFoot(on: boolean) {
    this.onFoot = on; this.ev.foot?.(on);
    if (!on) wiped.n++;   // (the car's pictures are sent again after a walk, its displays from canvases a phone may have emptied meanwhile)
    clearInterval(this.walkWatch); this.walkWatch = on ? window.setInterval(() => this.checkWalk(), 500) : 0;
    if (!on && this.gfx !== 'ok' && !this.attract) this.setPaused(true);   // (a loss while walking is answered back at the car)
    this.publish();
  }
  setPaused(on: boolean) {
    if (this.attract && on) return;
    if (this.paused === on) return;
    if (on && this.measuring) this.deviceRun?.stop('Paused');
    if (on) this.endIntro('pause');                              // a pause (or a hidden tab) ends the intro: control, then the pause
    if (!on) { this.photoMode(false); this.car.armsReady(); }
    this.paused = on; this.testHold = false;
    if (on && this.armsDue) this.configureCar();
    // (the HUD, and the car's cluster with it, gets the paused state on the next frame: 2026-12-21)
    if (on) { this.audio.suspend(); this.input.clear(); if (!this.testRide) { this.profile.save(); this.progress.save(); } this.hudT = 0; } else { this.audio.resume(); this.last = performance.now(); if (this.pur.on && !this.over && this.chase.radio.resume(this.audio.rise)) this.heardLine = null; }     // (Heat 5's shout, cut off by the pause, is shouted again)
    this.publish();
    if (!on) this.restage();
  }
  get isPaused() { return this.paused; }
  private photo: PhotoRig | null = null;
  photoMode(on: boolean) {
    if (on && this.paused) return this.photo ??= new PhotoRig(this.camera);
    this.photo?.restore(); this.photo = null;
    return null;
  }
  // Read immediately after drawing so the normal swap chain can stay discardable.
  photoFrame() {
    if (!this.paused || !this.photo) throw new Error('Photo mode closed');
    this.updateCamera(0); this.draw(performance.now(), 0);
    return this.renderer.domElement;
  }
  // The cars only the store gives, into the garage outside the slot count (entitlements.ts storeCars, profile
  // setStoreCars): the OC Hypercar while its grant is owned (a Founder Edition or the regular one), and the Rossini Scarlatta while the pack's
  // car is unlocked (castPack.ts: its grant, or a test-mode build's TEST switch). One that is no longer held leaves the
  // garage, and the chosen car falls back to the first you own. Returns whether the garage changed.
  private syncStoreCars(): boolean {
    const c = storeCars();
    // (the pack's car is tied to its grant in castPack.ts, not by a `vehicle` field in cosmetics.json: see that entry)
    const all = c.all.includes(PACK_CAR.id) ? c.all : [...c.all, PACK_CAR.id];
    const owned = packCarUnlocked(this.settings) && !c.owned.includes(PACK_CAR.id) ? [...c.owned, PACK_CAR.id] : c.owned;
    return this.profile.setStoreCars(owned, all);
  }

  /** the game's running clock, for the tests and the owner's copy (gameClock.ts): where it stands, put it at an hour, move it on, run it
   *  faster or hold it (0) */
  readonly clock = { now: () => ({ day: gameNow().day, hour: gameNow().hour }), set: setGameClock, skip: skipGameClock, speed: gameClockSpeed };
  updateSettings(asked: Settings) {
    const s = graphicsFor(asked);              // (Ultra only for who has it: store/ultra.ts)
    if (s.quality !== this.settings.quality || s.style !== this.settings.style) this.holdStill();
    const q = this.settings.quality !== s.quality, d = this.settings.density !== s.density, st = this.settings.style !== s.style;
    const ad = this.settings.adaptive !== s.adaptive || this.settings.qualityChosen !== s.qualityChosen;
    const atmo = s.time !== this.settings.time || s.weather !== this.settings.weather;
    const who = s.driver !== this.settings.driver || s.presentation !== this.settings.presentation || s.skin !== this.settings.skin || s.character !== this.settings.character || s.packTest !== this.settings.packTest;
    const owner = s.owner !== this.settings.owner, pack = s.packTest !== this.settings.packTest;
    const cur = carById(this.shell);
    const repaint = paintFor(cur, s.paints) !== paintFor(cur, this.settings.paints) || wheelFor(cur, s.wheels) !== wheelFor(cur, this.settings.wheels);
    const flames = s.founderFlames !== this.settings.founderFlames || owner;
    this.settings = s;
    if (owner) this.lend();
    if (flames) this.syncFire();
    // the player touched time or weather: from now on the menu shows their choice, not the car's atmosphere (the
    // settings themselves never take the car's atmosphere; it lives only in the environment)
    if (atmo) { this.attractAtmo = false; this.syncAtmosphere(); if (!q && !st) this.otherSky(); }
    if (who) this.applyDriver();             // (a pick: only the menu and Settings offer one, and Settings pauses the drive)
    else if (repaint) this.configureCar();   // the garage's Paint and Wheels tabs: the car changes live
    // the pack's TEST switch: its car comes into the garage or leaves it (on the menu the car you drive follows at once)
    const garage = pack && this.syncStoreCars();
    if ((owner || garage) && this.attract) this.applyCarChoice();   // on the menu; a run keeps its car until the next start
    this.phys.handling = this.pilot.on ? DROPS.autopilot.handling : s.handling;      // (the Autopilot's ride keeps its own; the new one comes back with the wheel)
    { const a = assistsFor(s); this.phys.abs = a.abs; this.phys.tc = a.tc; }   // ABS always, TCS by the handling (settings.ts assistsFor)
    this.audio.vol = { master: s.master, engine: s.engine, ambient: s.ambient }; this.audio.applyVolumes();
    this.audio.setMusicVolume(s.music);
    this.soundtrack.setVolume(s.pursuitMusic); this.menuMusic.setVolume(s.pursuitMusic); this.loopSound?.setVolume(s.pursuitMusic);
    if (d && this.traffic) this.applyDensity();
    if (q) {
      this.stopBench();                    // a graphics check running on the menu is moot once the player picks a preset
      configureTextures(capPreset(QUALITY[s.quality], this.dev).texture, this.renderer.capabilities.getMaxAnisotropy()); this.applyQuality(true);
      // the new preset prepared before it is seen: mid-drive every camera, on the menu its film camera (the run's warm-up
      // does the rest at its start), both under the held still
      this.swapUnder();
    }
    else if (st) this.applyQuality();
    else if (ad || d) { if (ad) this.startScale = this.pickStart(); this.govLadder(!ad); }   // Adaptive quality switched (from the top of the ladder, at its start scale), or a traffic step came or went
    this.onResize();
  }

  // the car you drive: your profile's, or in owner mode the one picked from the whole garage. Owner mode never
  // writes the profile, so turning it off brings back the car you own and chose.
  get carId() {
    if (this.loan) return this.loan.id;
    if (this.settings.owner) {
      if (this.ownerPick === undefined) { this.ownerPick = null; try { this.ownerPick = localStorage.getItem(OWNER_CAR); } catch { /* fine */ } }
      if (this.ownerPick && CARS.some((c) => c.id === this.ownerPick)) return this.ownerPick;
    }
    return this.profile.p.car;
  }
  // ---- Run the bar (owner, 2026-12-29; bar/): over the menu or over Vega & Vinnie's, whichever you are in. Neither is left and nothing loads: what is
  // under it stops drawing (html[data-bar]) and goes on where it was. It pays the game's cash, and its last prize is one drive in the Rovente.
  bar: BarHandle | null = null;
  /** the Rovente for one drive: from its start until the menu, or the next start. Its tune is the pack's (fast in Free Drive only) */
  private loan: { id: string; used: boolean } | null = null;
  private barSave() { try { return readBar(JSON.parse(localStorage.getItem(BAR_KEY) ?? 'null')); } catch { return readBar(null); } }
  get ownsRovente() { return this.profile.p.vehicles.includes(ROVENTE_CAR); }
  /** drives in the Rovente won in the bar and not taken yet */
  get barRides() { return this.ownsRovente ? 0 : this.barSave().rides; }
  /** take one: the next start is in the Rovente. False: there is none */
  takeBarRide() {
    const s = this.barSave(); if (this.ownsRovente || !this.attract || s.rides < 1) return false;
    s.rides--; try { localStorage.setItem(BAR_KEY, JSON.stringify(s)); } catch { return false; }
    this.loan = { id: ROVENTE_CAR, used: false }; return true;
  }
  openBar(onDrive?: () => void, onClosed?: () => void) {
    if (this.bar || this.starting || (!this.attract && !this.venueState)) return;
    if (this.attract) this.menuMusic.stop(0.5);               // (the bar has its own songs)
    let owed = 0; const bank = () => { if (owed) { this.profile.reward(0, owed); owed = 0; } };
    this.bar = openBar(document.body, {
      pay: (n) => { owed += n; }, load: () => this.barSave(), keep: (s) => { bank(); try { localStorage.setItem(BAR_KEY, JSON.stringify(s)); } catch { /* a convenience */ } },
      onClose: () => { bank(); this.bar = null; if (this.attract) this.menuTouch(); this.last = performance.now(); this.publish(); onClosed?.(); }, onDrive: this.attract ? onDrive : undefined, ownsRide: this.ownsRovente,
      sound: () => this.settings.master, music: () => this.settings.master * this.settings.pursuitMusic, reduced: REDUCED_MOTION, me: barLook(this.settings.character, this.settings.skin), dpr: Math.min(this.dev.phone ? 1.75 : 2, devicePixelRatio),
    });
  }
  private askBar = () => this.openBar();
  /** its name as the menus say it: the OC Halo while it is on (its figures stay the driven car's) */
  get carName() { return this.bodyOn(this.carId) === HALO_BODY ? bodyName(HALO_BODY) : carById(this.carId).name; }
  get ownerMode() { return this.settings.owner; }
  /** owner mode in the owner's own copy lends every body, every wrap, every store paint and Luna (ultra/bridge.ts) */
  private lend() { lendUltra(this.settings.owner && ownerAllowed() && ownerTestBuild() ? ITEMS.filter((i) => i.slot === 'body' || i.slot === 'paint' || i.slot === 'character').map((i) => i.id) : null); }
  // owner mode's Drive button: any car, no credits, level or slot, and nothing saved to the profile
  chooseOwnerCar(id: string) {
    if (!this.settings.owner || !CARS.some((c) => c.id === id)) return;
    this.ownerPick = id;
    try { localStorage.setItem(OWNER_CAR, id); } catch { /* a convenience */ }
  }
  /** the cars progress has opened, into the garage. A player in the OC Halo who has just earned the Vela E stays in the Halo
   *  (haloDrive.ts carry), so every place that opens earned cars goes through here. The car on the road is not touched: a run ends in the car it began in */
  private earnedCars() {
    const p = this.profile, was = [...p.p.vehicles]; p.setEarnedCars(this.progress.earnedCars());
    const to = carry(p.p.car, was, p.p.vehicles); if (to !== p.p.car) p.choose(to);
  }
  // the car whose shell is on the road: the one driven, or the one the OC Halo was made on (its eye, cabin and doors are fitted to
  // that one). Looks only: the numbers, the sound, the records and the boards go by `driving`
  private shell = 'rossini-gt';
  // the car from your garage: its numbers into the physics, its body and cockpit into the scene
  applyCarChoice(mode: string = this.mode) {
    const c = carById(this.carId), was = this.driving;
    this.driving = c.id; haloRoad(this.profile.p.vehicles);
    this.carGrip = applyCar(c, mode);
    this.earnCap = earnCapFor(c, mode);
    // a car whose tune has no ability of its own never keeps the hypercar's (it is latched again at the next start)
    if (this.hyper.live && tuneFor(c, mode).ability !== 'hyper') this.setHyper(false);
    // start() banks the prior run before publishing the new mode. Match the tune already selected above.
    this.configureCar(mode, true);             // (the player's own pick: the car that is driven and the one that is seen never part)
    if (this.attract) this.syncAtmosphere();   // the menu's attract drive takes the car's atmosphere
    // chosen in the garage: the Founder Edition's lights wake
    if (c.id === FOUNDER_CAR && was !== c.id) this.wakeFounder();
    return c;
  }
  /** the Garage's Drive: on the menu the car changes at once; over a paused drive the choice waits for the next start (prepareRun
   *  applies it, startAttract on the way back to the menu), so a run ends in the car it began in. True: it is on the road now */
  takeCar() { if (this.attract) this.applyCarChoice(); return !this.carWaits; }
  /** the car chosen is not the one on the road: it is the next drive's */
  get carWaits() { return !this.attract && this.driving !== this.carId; }
  // The atmosphere on screen (owner, 2026-10-21: "every car we choose represents a different atmosphere"). On the
  // menu the attract drive runs in the chosen car's time and weather (cars.ts); a run runs in the player's settings.
  // The rule: the car's atmosphere holds on the menu only until the player touches time or weather in Settings this
  // session (attractAtmo); from then on the menu shows what they chose, so a change made on the menu is seen. The
  // car's atmosphere never reaches the saved settings: it lives only in the environment. Same env.set as always:
  // eased over a few seconds, or instant behind a loading screen (instant also re-snaps an unchanged atmosphere).
  // the menu's theme sets the hour of its scene (owner, 2026-11-18: a night freeway behind Midnight); the car's weather stays
  private menuTime: TimeOfDay | null = null;
  // `instant`: behind the loading screen the scene starts at that hour, not easing to it once the menu is up
  setMenuTime(t: TimeOfDay | null, instant = false) { if (this.menuTime === t) return; this.menuTime = t; if (this.attract) this.syncAtmosphere(instant); }
  private syncAtmosphere(instant = false) {
    const car = carById(this.driving).atmosphere, s = this.settings, fromCar = this.attract && this.attractAtmo;
    const time = fromCar ? (this.menuTime ?? car.time) : s.time, weather = fromCar ? car.weather : s.weather;
    if (!instant && this.shown && this.shown.time === time && this.shown.weather === weather) return;
    this.shown = { time, weather };
    this.env.set(time, weather, instant);
  }
  // the Founder Edition's LED wake-up on the player's car (reduced motion: on at once)
  // (the paid edition's alone: the earned standard car has no Founder Ice to wake)
  wakeFounder() { if (this.hypercarEdition === 'founder') this.car.wake(reducedMotion()); }
  // what a run's result says about its car
  private runCar() {
    return { car: this.driving, tune: hasRaceTune(this.driving) ? (this.mode === 'free' ? 'Unleashed' : 'Race tune') : '', edition: this.driving === FOUNDER_CAR && this.hypercarEdition === 'standard' ? 'standard' as const : undefined };
  }

  // ------------------------------------------------------------------- the Founder Edition's reveal stage
  // The OC Hypercar's garage card shows it on a stage (src/preview/reveal.ts). The stage renders with the game's own
  // renderer, into a corner of the game's canvas just before the frame's own render covers it, and is copied into the
  // card's canvas; it renders only while it moves (then the card keeps the last frame, and so does the session, so
  // opening the garage again shows it without building anything). openReveal plays it once if asked (the first time
  // on this device); reduced motion shows the last frame, still. Test hooks: revealState, revealHold.
  //
  // The garage's SHOWROOM (owner, 2026-11-24: the Vehicles carousel's centred car and the Paint tab's car) is the same stage
  // with another car on the turntable: openReveal(canvas, false, { car, paint }) shows that car still at its hero angle
  // (built once, rendered once, then kept as a picture per car and look for the session); setRevealPaint repaints it live
  // (a material swap, as PlayerCar.setPaint). The Founder Edition's own reveal is the same car in the same look, played
  // (`reveal`; it always wore Glacier Silver until 2026-12-21, whatever paint its neighbour's picture showed).
  //
  // (owner, 2026-12-21: "make sure they look HD on the main menu as well too when navigating between cars") The card already
  // shows the car's picture (carPicture, below) when its live car is ready: the same car, angle and light at the same
  // resolution, so it takes over in a short cross-fade (`fade`, `faded`: when it began, how far it is; `dirty` until it is
  // done). `live`: the live car is what the canvas shows. `pic`: when to keep the car's own picture from the stage. `over`: the
  // canvas lies over the card's picture (src/ui/CarPicture.tsx LiveCar) and is this big once its live car draws; until then,
  // and whenever the picture stands in for the live car, it is empty, holds no memory, and the picture shows through it.
  // `buildAt`: when to build the live car of a card that has its own picture up already. `soon`: a canvas whose picture is all
  // it needs, still decoding. `shown`: how many times the live car, or a picture in a canvas of its own, has been drawn.
  private rv: { stage: RevealStage | null; canvas: HTMLCanvasElement; t: number; kind: RevealKind; playing: boolean; dirty: boolean; hold: number | null;
    calls: number; tris: number; tiles?: number; frames: number; buildMs: number; compiled: boolean; show?: StageShow; reveal?: StageShow; shown?: number; blank: number;
    doors?: { fraction: number; target: number }; back?: boolean;
    q?: 'high' | 'phone'; live?: boolean; fade?: number; faded?: number; pic?: number; retry?: number; tries?: number; over?: [number, number]; buildAt?: number; soon?: boolean } | null = null;
  // the pictures made this session, one per car and look: encoded images, never canvases (carPictures.ts)
  private showStills = new Map<string, CarPic>();
  // the looks whose live car has been shown this session: from then on the picture stands in for it (nothing is built twice)
  private liveSeen = new Set<string>();
  // A completed card is a 2D still. Its lamp, lettering and contact maps
  // otherwise keep occupying GPU memory for every car seen on the menu.
  private showroomMaps = new Set<THREE.Texture>();
  // (the showroom's textures: at a drive's start; and on a phone, whose full models carry more of them, a moment after each
  // car leaves the stage and before the next is built, those of the car on it now kept: a look round six cars held 49 MB, 2026-12-21)
  private mapsDue = 0;
  private releaseShowroomMaps() {
    this.mapsDue = 0;
    if (!this.showroomMaps.size) return;
    // Wait until the selected car is fitted. The car and any shared world
    // materials keep their textures. Three can upload the remaining maps
    // from the CPU cache if the player later reopens a live preview.
    const live = this.sceneTextures(), on = this.rv?.stage ? this.sceneTextures(false, this.rv.stage.car) : null;
    for (const map of this.showroomMaps) if (!live.has(map) && !on?.has(map)) { map.dispose(); this.showroomMaps.delete(map); }
    if (!on) this.showroomMaps.clear();
  }
  private showroomTidy() {
    if (!this.mapsDue || performance.now() < this.mapsDue || this.stillJob || (this.rv?.stage && (this.rv.dirty || this.rv.pic))) return;
    this.releaseShowroomMaps();
  }
  // (a fitted body covers the paint, the finish and the wheels: one picture whatever they are. The driving setting is not in
  // it: the menu shows the full model on all of them)
  private showKey(sh: StageShow) { return sh.body ? `${sh.car}|${sh.body}|${sh.trim.key}` : `${sh.car}|${sh.paint}${sh.look ? '~' + sh.look.id : ''}|${sh.std ? 's' : 'f'}|${sh.rim ?? ''}|${sh.trim.key}`; }
  private stageShow(car: string, hex: number, look?: StageLook | null, rim?: WheelStyle, preview?: string, own = false, fit = false, only?: Body): StageShow {
    // Product cards, paint picks and other stills never borrow the driver's kit. The garage stage of the car you drive
    // (`own`, no try-on) shows its equipped lighting: Prism garage lighting is drawn by this stage alone, so without it
    // an owned, equipped Prism never showed anywhere (review 2026-12-16).
    own = own && !preview && car === this.carId;
    const trim = carFinish(preview, own ? OWN_STAGE_SLOTS : false);
    if (trim.paint) look = { ...look, ...trim.paint };
    // (`fit`: the menu's cards show the body fitted to the car, `only`: the garage's this one; a paint pick or a try-on shows what is picked)
    const body = preview ? '' : only ?? (fit ? this.bodyOn(car) : '');
    if (body === HALO_BODY) car = HALO.after;   // (made on the Vela E, whichever car it drives as)
    return { car, trim, paint: look ? look.hex : this.stagePaint(car, hex), std: car === FOUNDER_CAR && this.hypercarEdition !== 'founder', ...(look ? { look } : {}), rim: rim ?? wheelFor(carById(car), this.settings.wheels), ...(own ? { own } : {}), ...(body ? { body } : {}) };
  }
  /** the body fitted to a car, '' for none (its card's swatch: ultra/atelier.ts bodyRow) */
  bodyOn(car: string): Body | '' { return fittedBody(car, this.hasCar(car), this.profile.p.vehicles); }
  // yours to drive: in your garage, or lent by owner mode (test builds only: settings.ts ownerAllowed). A body has to be collected either way
  private hasCar(car: string) { return this.ownerMode || this.profile.p.vehicles.includes(car); }
  private lookShow(l: CarLook, preview?: string) { return this.stageShow(l.car, l.paint, l.look, l.rim, preview, l.own, l.fit, l.body); }
  // the showroom's stage with a show's car on it, built in its colour and dressed. Every car view and every picture is this
  private buildStage(sh: StageShow, q = this.revealQuality(), doors = false): RevealStage {
    this.releaseUnderCover();
    if (q === 'high') fullModelBuilding(this.dev);
    const stage = buildReveal(this.renderer, q, sh.car as CarId, { doorMirror: doors && !sh.body ? 'both' : false, paint: sh.paint, edition: sh.std ? 'standard' : 'founder', rim: sh.rim ?? wheelFor(carById(sh.car), this.settings.wheels) }, sh.trim);
    try { this.dressStage(stage, sh, q); } catch (e) { try { stage.dispose(); } catch { /* half built */ } throw e; }
    return stage;
  }
  // a stage's car in its show's store look (the finish and the matching calipers) and its fitted body
  private dressStage(stage: RevealStage, sh: StageShow, q = this.revealQuality()) {
    if (sh.look) this.restyleStage(stage, sh, q);
    if (sh.body) wearBody(stage, sh.body, q);
    for (const map of this.sceneTextures(false, stage.car)) this.showroomMaps.add(map);
  }
  // a stage's car in its show's paint and finish, and the Aurora wrap's own pearl over them (ultra/pearl.ts)
  private restyleStage(stage: RevealStage, sh: StageShow, q: 'high' | 'phone') {
    takePearlOff(stage.car);   // (a stage that wore Aurora: its panels take the new paint again)
    restyleCar(stage.car, q, sh.car as CarId, { paint: sh.paint, finish: sh.look?.finish ?? null, caliper: sh.look?.caliper ?? null });
    if (sh.look?.id === AURORA) wearPearl(stage, sh.car as CarId, q);
  }
  // the paint a car shows in the garage for a garage paint pick (as configureCar paints the player's car)
  stagePaint(carId: string, hex: number) { return founderPaint(carId, hex, shapeFor(carId as CarId).paint); }
  previewFinish(canvas: HTMLCanvasElement, preview: string) {
    const car = carById(this.carId);
    const paint = paintForEdition(car, this.settings.paints, this.hypercarEdition);
    this.openReveal(canvas, false, { car: car.id, paint, look: equippedPaint(car.id), preview });
  }
  // the live car on a card's canvas: a car in a look (`show`), or the Founder Edition's reveal (`reveal`: the same car in its
  // look, played once if `autoplay`). The card has the car's picture first, under the canvas (`over`) or drawn into it; the
  // live car takes over from it once a look a session (after that the picture is that very car, and nothing is built again).
  // `wait`: with the car's own picture up there is no hurry: its live car is built once the player has rested on it this long
  // (ms), and after the pictures of the cars beside it
  openReveal(canvas: HTMLCanvasElement, autoplay: boolean, show?: CarLook & { preview?: string; reveal?: boolean; butterfly?: boolean; over?: [number, number]; wait?: number }): 'playing' | 'still' {
    this.closeReveal();
    const sh = show ? this.lookShow(show, show.preview) : undefined, reveal = !show || !!show.reveal;
    this.rv = { stage: null, canvas, t: reveal ? REVEAL_SECONDS : WAKE_ONLY_SECONDS, kind: reveal ? 'reveal' : 'wake', playing: false, dirty: true, hold: null, calls: 0, tris: 0, frames: 0, buildMs: 0, compiled: false, blank: 0, over: show?.over, ...(reveal ? { reveal: sh } : { show: sh }) };
    if (show?.butterfly) this.rv.doors = { fraction: 0, target: 0 };
    if (reveal && autoplay && !reducedMotion()) { this.playReveal('reveal'); return 'playing'; }
    const up = this.drawStill();
    if (up && this.pictureStands(sh!)) this.rv.dirty = false;
    else if (!up && sh && this.pictureStands(sh) && this.hasPicture(sh)) { this.rv.soon = true; this.rv.buildAt = performance.now() + 1500; }   // (drawn once it is decoded: renderReveal; the live car if it never is)
    else if (up && show?.wait) this.rv.buildAt = performance.now() + show.wait;
    else this.buildRevealStage();
    return 'still';
  }
  // The garage preview works even on a locked car or a card showing a cached picture.
  showDoors(open: boolean) {
    const r = this.rv; if (!r?.doors) return;
    r.doors.target = open ? 1 : 0;
    r.soon = false; r.dirty = true; r.fade = r.pic = 0;
    this.buildRevealStage();
  }
  /** the garage's car from behind, or from the front again (the pill on its picture) */
  showBack(on: boolean) {
    const r = this.rv; if (!r) return;
    r.back = on; r.soon = false; r.dirty = true; r.fade = r.pic = 0;
    this.buildRevealStage();
    if (r.stage) r.stage.car.rotation.y = on ? Math.PI : 0;
  }
  // the live car of a card whose picture is up: its turn has come (never while the carousel moves; the pictures of the cars
  // on each side go first, for 4 s at the most)
  private liveDue(r: NonNullable<Game['rv']>) {
    const now = performance.now(), at = r.buildAt || r.retry || 0;
    if (!at || now < at || now < this.stillHold) return false;
    return now >= at + 4000 || !(this.stillJob || this.stillQueue.some((q) => (q.near ?? 9) <= 1));
  }
  // the car's own picture is all a card needs: its live car has been shown this session, or this phone keeps the simpler
  // model, which would take over from a picture that shows more (fullModel.ts)
  private pictureStands(sh: StageShow) { return this.liveSeen.has(this.showKey(sh)) || this.revealQuality() !== 'high'; }
  // play the reveal from the start, or only the lights' wake-up ('wake': when the car is chosen in the garage)
  playReveal(kind: RevealKind = 'reveal') {
    const r = this.rv; if (!r) return;
    this.buildRevealStage();
    r.kind = kind; r.dirty = true; r.fade = 0;
    if (reducedMotion()) { r.t = kind === 'wake' ? WAKE_ONLY_SECONDS : REVEAL_SECONDS; r.playing = false; } else { r.t = 0; r.playing = true; }
  }
  // (a stage still compiling is disposed once its compile settles: three's compileAsync polls the programs it started,
  // and a carousel swiped past a car closes its stage within moments)
  closeReveal() {
    const r = this.rv;
    if (r?.stage) { if (r.compiled) r.stage.dispose(); else this.revealDead.add(r.stage); if (this.dev?.phone) this.mapsDue = performance.now() + 300; }
    this.rv = null;
    this.studyDuration = undefined;
    freeCanvas(this.stageScratch); this.stageScratch = null;
  }
  // the garage is open on a car's picture: what its live car shares with every other (the full model's surface maps, about
  // half a second of work on a slow core) is made now, one map at a time in the gaps, never while the carousel moves
  private warmed = false;
  warmFullModel() {
    if (this.warmed || this.revealQuality() !== 'high') return;
    this.warmed = true;
    const left = [...FULL_MODEL_MAPS], next = () => { if (!this.attract) { this.warmed = false; return; } if (performance.now() >= this.stillHold) left.shift()?.(); if (left.length) window.setTimeout(next, 24); };
    window.setTimeout(next, 200);
  }
  private studyDuration: number | undefined;
  openStudy(canvas:HTMLCanvasElement,car:CarId,design:Study,view:View) {
    this.closeReveal();
    const q=this.revealQuality(), stage=buildReveal(this.renderer,q,car);
    const duration=this.studyDuration=study(stage,design,view,this.ownerMode);
    this.rv={stage,canvas,t:duration?0:WAKE_ONLY_SECONDS,kind:'wake',playing:!!duration,dirty:true,
      hold:null,calls:0,tris:0,frames:0,buildMs:stage.buildMs,compiled:false,blank:0};
    this.compileStage(stage);
  }
  private revealDead = new Set<RevealStage>();
  // the showroom's car in another garage paint, live (from the session's frame when it was shown in it before)
  // (look: a store finish on it, with its own finish numbers and matching calipers; null: the garage paint `hex`)
  setRevealPaint(hex: number, look: StageLook | null = null) {
    const r = this.rv; if (!r?.show) return;
    const next = this.stageShow(r.show.car, hex, look, r.show.rim, undefined, r.show.own, false, r.show.body);
    if (next.paint === r.show.paint && (next.look?.id ?? '') === (r.show.look?.id ?? '')) return;
    r.show = next;
    if (next.body) return;                                          // (covered by the fitted body: nothing to see change)
    if (r.stage) {
      this.restyleStage(r.stage, next, r.q ?? this.revealQuality());
      r.dirty = true; r.fade = 0; r.live = true;                    // (a pick shows at once: no fade from the paint before it)
    } else if (!this.drawStill() || !this.pictureStands(next)) { r.dirty = true; r.live = false; this.buildRevealStage(); }   // (its picture was up: the new paint fades in over it, as any live car does)
  }
  /** (tests) what the open car view shows of its car: the live car, its own picture with no live car over it, or neither yet */
  get cardShows(): 'live' | 'picture' | '' { const r = this.rv, sh = r?.show ?? r?.reveal; return !r ? '' : r.stage && r.live && r.shown ? 'live' : !r.stage && !r.dirty && sh && this.hasPicture(sh) ? 'picture' : ''; }
  /** (tests) the showroom's car and paint, null when the stage is the Founder Edition's reveal or closed */
  get revealShow() { const r = this.rv; return r?.show ? { ...r.show, stills: this.showStills.size, shown: r.shown ?? 0 } : null; }
  // the model the menu shows: the full one whatever the driving setting (owner, 2026-12-21), on a phone while it holds it
  private revealQuality(): 'high' | 'phone' { return this.settings.quality === 'high' || this.settings.quality === 'ultra' || fullModelOk(this.dev) ? 'high' : 'phone'; }
  /** (tests) the model the menu shows, why, and the one the car behind the menu wears */
  get menuModel() { return { model: this.revealQuality(), why: fullModelWhy(this.dev).why, hero: this.car.config?.quality ?? '' }; }
  revealHold(t: number | null) { if (this.rv) { this.rv.hold = t; this.rv.dirty = true; this.rv.fade = 0; } }
  get revealState() {
    const r = this.rv;
    const still = !!this.founderPicture();
    return r ? { open: true, built: !!r.stage, t: r.hold ?? r.t, kind: r.kind, playing: r.playing, calls: r.calls, tris: r.tris, tiles: r.tiles ?? 0, frames: r.frames, buildMs: r.buildMs, compiled: r.compiled, live: !!r.live, still }
      : { open: false, built: false, t: 0, kind: 'reveal', playing: false, calls: 0, tris: 0, tiles: 0, frames: 0, buildMs: 0, compiled: false, live: false, still };
  }
  private buildRevealStage() {
    const r = this.rv; if (!r || r.stage) return;
    r.buildAt = r.retry = 0;
    const q = r.q = this.revealQuality(), sh = r.show ?? r.reveal;
    // (a stage that can't be built, its lamp and lettering canvases refused by iOS when the canvas memory is full: the card
    // keeps the car's picture, and the live car is tried again after a pause, three times: renderReveal)
    try { r.stage = sh ? this.buildStage(sh, q, !!r.doors) : buildReveal(this.renderer, q); } catch (e) {
      r.tries = (r.tries ?? 0) + 1; r.retry = r.tries < 4 ? performance.now() + 1000 * r.tries : 0; if (!r.retry) r.dirty = false;
      if (!this.stageWarned) { this.stageWarned = true; console.warn('showroom stage', e); }
      return;
    }
    r.buildMs = r.stage.buildMs;
    if (r.back) r.stage.car.rotation.y = Math.PI;
    // its shaders compile off the main thread where the browser can; until then it waits (the card shows the car's picture)
    this.compileStage(r.stage);
  }
  private compileStage(st: RevealStage) {
    this.renderer.compileAsync(st.scene, st.camera).catch(() => undefined).then(() => {
      if (this.revealDead.delete(st)) { st.dispose(); return; }
      if (this.rv?.stage === st) { this.rv.compiled = true; this.rv.dirty = true; }
    });
  }
  // the car's own picture on the open stage's card: into its canvas, or, under one that lies over it, let through (false: it
  // has none yet, or the canvas can't be drawn on)
  private drawStill(): boolean {
    const r = this.rv, sh = r?.show ?? r?.reveal; if (!r || !sh || !this.hasPicture(sh)) return false;
    if (r.over) { if (!r.stage && this.pictureStands(sh)) freeCanvas(r.canvas); return true; }
    const img = this.ownPicture(sh), g = img && r.canvas.getContext('2d'); if (!img || !g || !drawPicture(g, img, r.canvas.width, r.canvas.height)) return false;
    r.shown = (r.shown ?? 0) + 1;
    return true;
  }
  private tmpSize = new THREE.Vector2();
  private tmpColor = new THREE.Color();
  private stageScratch: HTMLCanvasElement | null = null;
  // a stage's frame into a canvas: rendered into a corner of the game's own drawing buffer (just before the frame's own
  // render covers it) and copied out.
  // `fine` (a still: the showroom's car at rest, a neighbour's still, the reveal's last frame): the picture is rendered
  // at twice the card's own resolution, in tiles that each fit the game's buffer (the camera's view offset), and scaled
  // down into the card, so it is sharp and smooth-edged whatever the game's own resolution (owner, 2026-12-01, from his
  // iPhone: "Keep rendering the cars on the display menu"; on a phone the game draws at Low's pixel ratio of 1 with no
  // anti-aliasing, so the card's car was drawn at about half the card's pixels and stretched: stair-stepped edges).
  // A playing frame (the Founder Edition's reveal) is drawn at the card's own pixels, not twice them: one render, or two
  // side by side where the card is wider than the game's buffer (a phone's 963 pixels in Retro Low's 786).
  private drawStage(stage: RevealStage, t: number, kind: RevealKind, cv: HTMLCanvasElement, fine = false) {
    // (null: the canvas has no 2D context, iOS Safari past its canvas memory. This threw in the frame, before the game's
    // own render, so the menu's live scene stopped too: the owner's v88 menu with no hero car and no card cars)
    const g = cv.getContext('2d'); if (!g) return null;
    const buf = this.renderer.getDrawingBufferSize(this.tmpSize), bw = buf.x, bh = buf.y;
    // (a still over the pixel budget, a wide garage's large stage on a desktop: at the card's own resolution, in tiles)
    const k = fine ? (cv.width * cv.height * STAGE_SS * STAGE_SS <= STAGE_PX ? STAGE_SS : 1) : Math.min(1, (2 * bw) / cv.width, bh / cv.height);
    const W = Math.max(1, Math.floor(cv.width * k)), H = Math.max(1, Math.floor(cv.height * k));
    // tiles of an even size (each 2 x 2 block of the fine picture lands in one tile, so the scaled-down tiles meet
    // without a seam)
    const tw = Math.min(W, Math.max(2, bw - (bw % 2))), th = Math.min(H, Math.max(2, bh - (bh % 2)));
    const tiled = tw < W || th < H;
    const pose = stage.pose(t, kind);
    const wake = WAKE.value, exposure = this.renderer.toneMappingExposure, pr = this.renderer.getPixelRatio();
    WAKE.value = pose.wake; this.renderer.toneMappingExposure = pose.exposure;
    // (the car's lamps are the road car's own shared materials, turned up at night and on the brakes by PlayerCar: the stage
    // has them as they are by day, so a car's picture and its live car are the same at any hour, 2026-12-21)
    const kit = stage.car.userData.materials as Record<string, THREE.MeshStandardMaterial | undefined> | undefined, lamp = kit?.lamp, tail = kit?.tail, lit = [lamp?.emissiveIntensity ?? 0, tail?.emissiveIntensity ?? 0];
    if (lamp) lamp.emissiveIntensity = 2.4;
    if (tail) tail.emissiveIntensity = (tail.userData.levels as [number, number] | undefined)?.[0] ?? 1.6;
    const cam = stage.camera;
    cam.aspect = W / H;
    if (!tiled) cam.clearViewOffset();
    cam.updateProjectionMatrix();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const sx = cv.width / W, sy = cv.height / H;
    const gl = this.renderer.getContext();
    let calls = 0, tris = 0, tiles = 0;
    this.renderer.setScissorTest(true);
    for (let y = 0; y < H; y += th) for (let x = 0; x < W; x += tw) {
      const w = Math.min(tw, W - x), h = Math.min(th, H - y);
      if (tiled) cam.setViewOffset(W, H, x, y, w, h);
      // (a quarter pixel over, so three's floor of size x pixel ratio lands on the whole tile at any pixel ratio)
      this.renderer.setScissor(0, 0, (w + 0.25) / pr, (h + 0.25) / pr); this.renderer.setViewport(0, 0, (w + 0.25) / pr, (h + 0.25) / pr);
      this.renderer.render(stage.scene, cam);
      const ri = this.renderer.info.render; calls = Math.max(calls, ri.calls); tris = Math.max(tris, ri.triangles); tiles++;
      // The frame made opaque before it is copied (owner, 2026-11-24 from his iPhone: Obsidian picked, the stage showed the
      // hypercar silver). The hypercar's paint writes the bloom's share (0.3) into the frame's ALPHA (car.ts carPaint
      // `bloom`, car-mats paint), which the game's bloom pass reads; the stage has no such pass, so its body pixels were
      // copied out at alpha 0.3 and drawn OVER the card's last picture: 70 % of the previous frame, or of the seeded still
      // in the car's factory silver, showed through every new paint, dark ones most. The alpha is set to 1 in the
      // scissored corner only (colour untouched), and three's cached colour-buffer state is reset after the raw calls.
      gl.colorMask(false, false, false, true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.colorMask(true, true, true, true);
      this.renderer.state.buffers.color.reset();
      g.drawImage(this.renderer.domElement, 0, bh - h, w, h, x * sx, y * sy, w * sx, h * sy);
    }
    if (tiled) { cam.clearViewOffset(); cam.updateProjectionMatrix(); }
    this.renderer.setScissorTest(false);
    const size = this.renderer.getSize(this.tmpSize);
    this.renderer.setViewport(0, 0, size.x, size.y);
    WAKE.value = wake; this.renderer.toneMappingExposure = exposure;
    if (lamp) lamp.emissiveIntensity = lit[0];
    if (tail) tail.emissiveIntensity = lit[1];
    this.stageCost = { calls, tris, tiles }; this.stageDrew = true;
    return pose;
  }
  /** (the last stage picture: one render's draw calls and triangles, the largest of its tiles', and how many tiles) */
  private stageCost = { calls: 0, tris: 0, tiles: 0 };

  // The cars' PICTURES (owner, 2026-11-24: "make the car selection display the cars"; 2026-12-21: "make sure they look HD on
  // the main menu as well too when navigating between cars"): every card of the menu and the garage shows its car as an
  // image (carPictures.ts), sharp at a phone's full resolution. carPicture(look) is what a card shows now, and there is
  // always one: the car's own (shipped with the game for its default look, made here for any other), or, until its own is
  // made, the shipped picture of the same car. A picture is made on the live stage at its hero angle, one car at a time, the
  // nearest to the middle card first, only while the live stage is idle; the listeners are called as each lands.
  private stillQueue: StageShow[] = [];
  private stillJob: { stage: RevealStage; show: StageShow; compiled: boolean; blank: number } | null = null;
  private stillSaving = new Set<string>();   // (drawn, and being encoded off the frame)
  private stillListeners = new Set<() => void>();
  onShowroomStill(fn: () => void) { this.stillListeners.add(fn); return () => { this.stillListeners.delete(fn); }; }
  private stillLanded = () => { for (const fn of [...this.stillListeners]) fn(); };
  // the shipped picture that is this very look (carPictures.ts SHIPPED), '' for none: the car in its first paint on its first
  // rims with nothing on it, the earned OC Hypercar in its Platinum, or a fitted body, which covers paint and wheels
  private shippedLook(sh: StageShow): string {
    if (sh.trim.key !== PLAIN_TRIM) return '';
    if (sh.body) return SHIPPED[sh.body] ? sh.body : '';            // (one with no picture yet is drawn as any other look)
    const c = carById(sh.car);
    if (sh.look || sh.rim !== wheelFor(c)) return '';
    const id = sh.std ? sh.car + '-standard' : sh.car;
    return SHIPPED[id] && sh.paint === this.stagePaint(sh.car, paintForEdition(c, undefined, sh.std ? 'standard' : null)) ? id : '';
  }
  /** is there a picture of exactly this look? */
  private hasPicture(sh: StageShow) { return !!this.shippedLook(sh) || this.showStills.has(this.showKey(sh)); }
  /** the picture of exactly this look, decoded, for a canvas, or null: there is none, or it is decoding (the listeners are told) */
  private ownPicture(sh: StageShow): HTMLImageElement | null {
    const id = this.shippedLook(sh);
    return id ? shippedPicture(id, this.stillLanded) : heldPicture(this.showStills.get(this.showKey(sh))?.src ?? '', this.stillLanded);
  }
  /** what a card shows for a car in a look, now: its own picture, else (its own asked for) the shipped one of the same car.
   *  `near`: how many cards it is from the middle one, 0 the middle itself: the next on each side are made first. `who`: the
   *  car, its edition and the body on it: what no paint or wheel changes */
  carPicture(look: CarLook, near = 9): { src: string; own: boolean; who: string } {
    const sh = this.lookShow(look), id = this.shippedLook(sh), have = id ? undefined : this.showStills.get(this.showKey(sh)), who = `${sh.car}|${sh.std ? 's' : 'f'}|${sh.body ?? ''}`;
    const stand = id || (sh.body && SHIPPED[sh.body] ? sh.body : (sh.std ? sh.car + '-standard' : sh.car));
    if (have) { releaseShipped(stand); return { src: have.src, own: true, who }; }   // (3 MB decoded: a repainted car's stand-in is no longer needed)
    if (!id) this.askStill(sh, near);
    // (held decoded from here on, so the next card that shows it, another screen's, has it in its first frame)
    if (this.attract) shippedPicture(stand);   // (never in a drive: releasePictures)
    return { src: SHIPPED[stand] ?? '', own: !!id, who };
  }
  /** which picture that is, as a string: it changes when the car's look does (its paint, finish, wheels, edition, body, lights) */
  pictureKey(look: CarLook) { return this.showKey(this.lookShow(look)); }
  // one more picture to make, or its place in the queue changed (the middle card has moved)
  private askStill(sh: StageShow, near: number, asked = false) {
    const key = this.showKey(sh);
    if (this.showStills.has(key) || this.stillSaving.has(key) || (this.stillJob && this.showKey(this.stillJob.show) === key)) return;
    const q = this.stillQueue.find((x) => this.showKey(x) === key);
    if (!q) this.stillQueue.push({ ...sh, near, asked }); else { if (near < 9) q.near = near; q.asked ||= asked; }   // (9: asked by something that is not in the row of cards)
  }
  // how many cards want each look's picture
  private stillWants = new Map<string, number>();
  /** a card shows this look from now on. What it answers is called when the card goes or its look changes: a picture nobody
   *  wants any more comes off the queue (each is a whole car built on the main thread, and a player taps through ten paints) */
  wantPicture(look: CarLook): () => void {
    const key = this.pictureKey(look); let on = true;
    this.stillWants.set(key, (this.stillWants.get(key) ?? 0) + 1);
    return () => {
      if (!on) return;
      on = false;
      const n = this.stillWants.get(key)! - 1;
      if (n > 0) { this.stillWants.set(key, n); return; }
      this.stillWants.delete(key);
      const i = this.stillQueue.findIndex((q) => !q.asked && this.showKey(q) === key);
      if (i >= 0) this.stillQueue.splice(i, 1);
    };
  }
  private nextStill(): StageShow | undefined {
    let k = 0;
    for (let i = 1; i < this.stillQueue.length; i++) if ((this.stillQueue[i].near ?? 9) < (this.stillQueue[k].near ?? 9)) k = i;
    return this.stillQueue.splice(k, 1)[0];
  }
  /** the decoded picture of a car in a look, for a canvas (a product card, a stage's seed), or null and asked for; `urgent`: made next */
  showroomStill(car: string, hex: number, urgent = false, look: StageLook | null = null, rim?: WheelStyle, own = false): HTMLImageElement | null {
    const sh = this.stageShow(car, hex, look, rim, undefined, own), img = this.ownPicture(sh);
    if (!img && !this.hasPicture(sh)) this.askStill(sh, urgent ? 0 : 9, true);
    return img;
  }
  // The car view is never black (owner, 2026-11-24 from his iPhone: "fix how it blacks out still when rotating cars"; a
  // card centred by a swipe mounted a fresh, empty canvas over the stage's near-black room and kept it empty until the
  // stage was built a beat later). The garage's cards have the car's picture under the live car's canvas (LiveCar). A car
  // view that is a canvas alone (the Showcase, the Ultra collection) is seeded the moment it is mounted, before the browser
  // paints it, with the car's own picture or, without one, the empty showroom drawn in 2D; the live stage replaces it only
  // with a frame that has really drawn (renderReveal).
  seedStage(cv: HTMLCanvasElement, show?: CarLook & { preview?: string }): 'still' | 'room' {
    const g = cv.getContext('2d'); if (!g || !cv.width || !cv.height) return 'room';
    const sh = show && this.lookShow(show, show.preview), img = sh && this.ownPicture(sh);
    if (img && drawPicture(g, img, cv.width, cv.height)) return 'still';
    emptyShowroom(g, cv.width, cv.height);
    return 'room';
  }
  // a shipped picture's own show: the stage it was drawn on (tools/car-pictures.mjs), and is compared with (tests/menu-cars-hd.mjs)
  private shippedShow(id: string): StageShow {
    const std = id.endsWith('-standard'), body = carById(id).id === id || std ? undefined : (id as Body), car = body ? bodyRow(body)!.donor : std ? id.slice(0, -9) : id, c = carById(car);
    return { car, trim: carFinish(undefined, false), paint: this.stagePaint(car, paintForEdition(c, undefined, std ? 'standard' : null)), std, rim: wheelFor(c), ...(body ? { body } : {}) };
  }
  /** (tools, tests) the pictures that ship with the game, and one of them */
  get shippedCars() { return Object.keys(SHIPPED); }
  shippedImage(id: string) { return decodedImage(SHIPPED[id]); }
  /** (tools/car-pictures.mjs, tests/menu-cars-hd.mjs) a shipped picture's car, drawn live now by the showroom's own stage with the full model */
  async drawShipped(id: string, w: number = SHIPPED_SIZE[0], h: number = SHIPPED_SIZE[1], q: 'high' | 'phone' = 'high'): Promise<HTMLCanvasElement> {
    const stage = this.buildStage(this.shippedShow(id), q), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    try {
      await this.renderer.compileAsync(stage.scene, stage.camera);
      for (let i = 0; i < 40; i++) {
        if (this.drawStage(stage, WAKE_ONLY_SECONDS, 'wake', cv, true) && frameLit(cv)) return cv;
        await new Promise((r) => requestAnimationFrame(r));
      }
      throw new Error(`the stage drew nothing for ${id}`);
    } finally { stage.dispose(); }
  }
  /** (tests) stills waiting to be rendered, and whether one is being built */
  get showroomQueue() { return this.stillQueue.length + (this.stillJob ? 1 : 0) + this.stillSaving.size; }
  // (owner, 2026-12-02: "when clicking the arrow fast between cars ... it tends to stutter / lag") while the garage's
  // carousel is moving, the stills wait: each is a car built on the main thread, which held up the taps and the scroll
  private stillHold = 0;
  /** the garage's carousel is moving: no showroom still is built for `ms` */
  holdStills(ms = 900) { this.stillHold = Math.max(this.stillHold, performance.now() + ms); }
  // A quick start can leave the menu's car pictures queued. Each would build a showroom
  // and an environment map during the drive, even in the middle of Ultra's camera warm-up.
  // Keep the finished pictures. Remounting a card requests its missing picture again.
  // (one being encoded has its answer still to come: `stillRun` tells keepStill that a drive has started since)
  private stillRun = 0;
  private cancelMenuStills() {
    this.stillRun++;
    this.stillQueue.length = 0; this.stillRetryAt = 0;
    const job = this.stillJob;
    if (!job) return;
    if (job.compiled) job.stage.dispose();
    else this.revealDead.add(job.stage); // compileAsync still owns the programs
    this.stillJob = null;
  }

  // (owner, 2026-12-21 from his iPhone, v88: "Figure out why the cars wont display there - they do majority of the time
  // but sometimes they don't") A still is kept only when it really shows the car: never a frame that drew nothing (a
  // canvas iOS gave no memory, a stage whose maps were not ready, a context on its way out). Such an attempt is thrown
  // away and the car goes to the back of the queue, tried again after a pause that grows to 8 s (to 30 s
  // after eight tries: each builds a car, and its card has a picture meanwhile); it is never given up.
  private stillRetryAt = 0;
  private stillFails = new Map<string, number>();
  // a drawn frame kept as the look's picture: encoded off the frame, its canvas handed back, decoded, and only then told
  private keepStill(show: StageShow, cv: HTMLCanvasElement) {
    const key = this.showKey(show), run = this.stillRun;
    this.stillSaving.add(key);
    void encodePicture(cv).then((pic) => {
      this.stillSaving.delete(key);
      if (!pic) { if (run === this.stillRun) this.stillFailed(show, null); return; }   // (a drive has started: nothing is built again in it)
      this.showStills.delete(key); this.showStills.set(key, pic);
      this.stillFails.delete(key);
      while (this.showStills.size > 24) this.showStills.delete(this.showStills.keys().next().value!);   // (at most 24, the oldest first)
      this.stillLanded();
    });
  }
  /** (menus pass, 2026-12-21) the OC Hypercar's picture for the Founders' Road card: the one its card in the garage and the
   *  home strip shows. An image, never a canvas of its own (iOS's canvas memory: the menu car pictures fix). */
  founderStillUrl(): string {
    const c = carById(FOUNDER_CAR);
    return this.carPicture({ car: FOUNDER_CAR, paint: paintForEdition(c, this.settings.paints, this.hypercarEdition), look: equippedPaint(FOUNDER_CAR) }).src;
  }
  // the Founder Edition as its reveal ends: its shipped picture (decoded, or null)
  private founderPicture() { return shippedPicture(FOUNDER_CAR); }
  private stillFailed(show: StageShow, cv: HTMLCanvasElement | null) {
    freeCanvas(cv);
    const key = this.showKey(show), n = (this.stillFails.get(key) ?? 0) + 1;
    this.stillFails.set(key, n);
    this.stillRetryAt = performance.now() + (n > 8 ? 30000 : Math.min(8000, 500 * 2 ** Math.min(4, n - 1)));   // (each try builds a car on the main thread, and the card has a picture meanwhile)
    if ((show.asked || this.stillWants.has(key)) && !this.stillQueue.some((q) => this.showKey(q) === key)) this.stillQueue.push(show);   // (unless no card wants it by now)
  }
  /** (tests) the session's stills, how many attempts drew nothing, and whether the queue is pausing before a retry */
  get stillsInfo() { return { kept: this.showStills.size, failed: [...this.stillFails.values()].reduce((a, b) => a + b, 0), waiting: performance.now() < this.stillRetryAt }; }
  /** (tests) the cars' own pictures kept, encoded, and every picture held decoded (carPictures.ts) */
  get pictureMemory() { return { kept: this.showStills.size, keptBytes: [...this.showStills.values()].reduce((s, p) => s + p.src.length, 0), ...heldPictures() }; }
  private renderStills() {
    if (this.benchQ) return;   // (never during the graphics check: a car built on the main thread would be counted in its frames)
    if (performance.now() < this.stillHold && !this.stillJob?.compiled) return;
    if (!this.stillJob && performance.now() < this.stillRetryAt) return;
    const r = this.rv;
    if (r && ((r.dirty && !r.buildAt) || r.playing || r.pic || (r.stage && !r.compiled))) return;   // the live stage first (it keeps its own picture: renderReveal), unless it waits its turn (liveDue)
    if (!this.stillJob) {
      const next = this.nextStill(); if (!next) return;
      if (this.showStills.has(this.showKey(next)) || this.stillSaving.has(this.showKey(next))) return;   // (the live stage kept it meanwhile)
      // (a stage that can't be built, its lamp and lettering canvases refused by iOS when the canvas memory is full, threw
      // here with the car already taken off the queue: its card then waited for a still nobody would make. It goes back
      // in the queue, tried again after a pause; 2026-12-21)
      let stage: RevealStage;
      try { stage = this.buildStage(next); } catch (e) {
        this.stillFailed(next, null);
        if (!this.stageWarned) { this.stageWarned = true; console.warn('showroom still', e); }
        return;
      }
      const job = { stage, show: next, compiled: false, blank: 0 };
      this.stillJob = job;
      this.renderer.compileAsync(stage.scene, stage.camera).catch(() => undefined).then(() => {
        if (this.revealDead.delete(stage)) stage.dispose();
        else job.compiled = true;
      });
      return;
    }
    const job = this.stillJob;
    if (!job.compiled) return;
    const cv = this.pictureOf(job.stage, WAKE_ONLY_SECONDS, 'wake');
    if (!cv) {
      // (a blank frame is never kept as a car's still: tried again next frame; after 20, the stage is let go and the car
      // goes back in the queue. Until 2026-12-21 the 20th blank frame was kept, and with it an empty card for the session)
      if (++job.blank < 20) return;
      job.stage.dispose(); this.stillJob = null;
      this.stillFailed(job.show, null);
      return;
    }
    job.stage.dispose(); this.stillJob = null;
    if (this.dev?.phone) this.mapsDue = performance.now() + 300;
    this.keepStill(job.show, cv);
  }
  // a stage's frame at a picture's own size (the largest card's real pixels), or null when it drew nothing
  private pictureOf(stage: RevealStage, t: number, kind: RevealKind): HTMLCanvasElement | null {
    const cv = document.createElement('canvas'); [cv.width, cv.height] = pictureSize(innerWidth, devicePixelRatio);
    if (this.drawStage(stage, t, kind, cv, true) !== null && frameLit(cv)) return cv;
    freeCanvas(cv);
    return null;
  }
  // the garage's stage and the menu's stills, each on its own: a failure in either is reported once and never stops the
  // frame's own render (the menu's live scene behind the car's name)
  private stageWarned = false;
  private stageFrame(dt: number) {
    fullModelUp();
    for (const step of [() => this.renderReveal(dt), () => this.renderStills(), () => this.showroomTidy()]) {
      try { step(); } catch (e) {
        if (!this.stageWarned) { this.stageWarned = true; console.warn('showroom stage', e); }
        if (this.renderer.getScissorTest()) { this.renderer.setScissorTest(false); const z = this.renderer.getSize(this.tmpSize); this.renderer.setViewport(0, 0, z.x, z.y); }
      }
    }
  }
  private renderReveal(dt: number) {
    const r = this.rv;
    if (!r) return;
    if (r.soon && this.drawStill()) { r.soon = r.dirty = false; r.buildAt = 0; }
    if (!r.stage) { if (r.dirty && this.liveDue(r)) this.buildRevealStage(); return; }
    if (!r.compiled) return;
    const T = this.studyDuration || (r.kind === 'wake' ? WAKE_ONLY_SECONDS : REVEAL_SECONDS);
    if (r.doors && (r.dirty || r.playing || r.doors.fraction !== r.doors.target)) {
      const d = r.doors, times = DOOR_TIMES.butterfly;
      const step = reducedMotion() ? 1 : dt / (d.target ? times.open : times.close);
      d.fraction = d.target ? Math.min(1, d.fraction + step) : Math.max(0, d.fraction - step);
      r.stage.setDoors?.(THREE.MathUtils.smootherstep(d.fraction, 0, 1));
      r.dirty = true; r.playing = d.fraction !== d.target;
    } else if (r.playing && r.hold === null) { r.t += dt; if (r.t >= T) { r.t = T; r.playing = false; r.dirty = true; } }
    if (!r.playing && !r.dirty) { this.keepLook(r); return; }
    const cv = r.canvas;
    if (r.over && (cv.width !== r.over[0] || cv.height !== r.over[1])) [cv.width, cv.height] = r.over;
    const g = cv.getContext('2d');
    if (!g || !cv.width || !cv.height || !cv.isConnected) return;
    if (r.fade) { this.fadeLive(r, g); return; }
    // a frame is drawn off screen first and reaches the card only when it really shows the room and the car (a frame
    // from a stage whose programs or environment are not ready yet, or from a lost context, is blank): the card keeps the
    // picture or the empty room it was seeded with until then (the Founder Edition's reveal plays from the dark on purpose,
    // so its playing frames go straight through)
    const off = this.stageScratch ??= document.createElement('canvas');
    if (off.width !== cv.width || off.height !== cv.height) { off.width = cv.width; off.height = cv.height; } else off.getContext('2d')?.clearRect(0, 0, off.width, off.height);
    const pose = this.drawStage(r.stage, r.hold ?? r.t, r.kind, off, !r.playing);
    if (!pose) { this.stageScratch = null; return; }   // (no 2D canvas to draw into: stays dirty, tried again next frame with a new one)
    r.calls = this.stageCost.calls; r.tris = this.stageCost.tris; r.tiles = this.stageCost.tiles; r.frames++;
    const lit = r.playing || frameLit(off);
    if (!lit && ++r.blank < 20) return;   // (stays dirty: the next frame tries again; 20 blank frames: a truly dark picture, shown)
    r.blank = 0;
    // the live car's first frame over the car's picture: a short cross-fade (none with reduced motion)
    if (!r.live && !r.playing && lit && !reducedMotion()) { r.fade = performance.now(); r.faded = 0; return; }
    // (the Founder Edition's reveal opens from the dark: over its picture it comes in on its first moments, not in a cut)
    const come = r.over && r.playing && r.kind === 'reveal' ? Math.min(1, r.t / (LIVE_FADE_MS / 1000)) : 1;
    if (come < 1) { g.clearRect(0, 0, cv.width, cv.height); g.globalAlpha = come; }
    g.drawImage(off, 0, 0); g.globalAlpha = 1;
    // the light sweep's band across the card as the light passes (none with reduced motion: nothing moves then)
    if (pose.band !== null) {
      const x = (pose.band * 1.4 - 0.2) * cv.width, bw = cv.width * 0.12, a = Math.sin(Math.PI * pose.band);
      const gr = g.createLinearGradient(x - bw, 0, x + bw, cv.height * 0.3);
      gr.addColorStop(0, 'rgba(200,230,255,0)'); gr.addColorStop(0.42, `rgba(200,230,255,${0.12 * a})`); gr.addColorStop(0.5, `rgba(225,242,255,${0.36 * a})`);
      gr.addColorStop(0.58, `rgba(200,230,255,${0.12 * a})`); gr.addColorStop(1, 'rgba(200,230,255,0)');
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height); g.restore();
    }
    r.dirty = false; r.live = true;
    r.shown = (r.shown ?? 0) + 1;
    if (!r.playing) this.liveShown(r, lit);
  }
  // the cross-fade: the frame is drawn already, so each step only lays more of it over the picture; the last lays it whole
  private fadeLive(r: NonNullable<Game['rv']>, g: CanvasRenderingContext2D) {
    const off = this.stageScratch, was = r.faded ?? 0, k = Math.min(1, (performance.now() - r.fade!) / LIVE_FADE_MS);
    if (!off || off.width !== r.canvas.width || off.height !== r.canvas.height) { r.fade = 0; return; }   // (the frame went, or the card changed size: drawn again)
    g.globalAlpha = k >= 1 ? 1 : (k - was) / (1 - was); g.drawImage(off, 0, 0); g.globalAlpha = 1;
    r.faded = k;
    if (k < 1) return;
    r.fade = 0; r.dirty = false; r.live = true;
    r.shown = (r.shown ?? 0) + 1;
    this.liveShown(r, true);
  }
  // the live car is up and still: its frame's own canvas is handed back, and its look, if it has no picture yet, is kept
  // once the player has rested on it (a frame that drew nothing never is, 2026-12-21)
  private liveShown(r: NonNullable<Game['rv']>, lit: boolean) {
    freeCanvas(this.stageScratch); this.stageScratch = null;
    const sh = r.show ?? r.reveal;
    if (r.doors?.fraction || r.back || !lit || r.hold !== null || this.studyDuration !== undefined || !sh) return;
    this.liveSeen.add(this.showKey(sh));
    r.pic = this.shippedLook(sh) || this.showStills.has(this.showKey(sh)) ? 0 : performance.now() + KEEP_LOOK_MS;
  }
  // the look's own picture from the stage that is already built and drawn, at a picture's own size
  private keepLook(r: NonNullable<Game['rv']>) {
    const sh = r.show ?? r.reveal;
    if (!r.pic || !sh || !r.stage || performance.now() < r.pic) return;
    r.pic = 0;
    if (this.showStills.has(this.showKey(sh)) || this.stillSaving.has(this.showKey(sh))) return;
    const cv = this.pictureOf(r.stage, r.t, r.kind);
    if (cv) this.keepStill(sh, cv);
  }
  // the Founder Edition's rules as the game holds them (for the suite): the plaque, the reserved paint and LEDs
  /** (tests) the cars as the game holds them: each one's numbers, both tunes, its paints and wheels, the card's figures */
  get garageInfo() {
    return CARS.map((c) => ({ id: c.id, name: c.name, pack: c.pack ?? null, founder: !!c.founder, ability: c.ability ?? null, paint: c.paint,
      spec: [c.mass, c.power, c.torque, c.redline, c.CdA, c.ClA, c.grip, c.final], race: c.race ? [c.race.mass, c.race.power, c.race.torque, c.race.final, c.race.CdA, c.race.ClA, c.race.grip] : null,
      paints: (PAINTS[c.id] ?? []).map((p) => [p.name, p.hex] as [string, number]), wheels: (WHEELS[c.id] ?? []).map((w) => [w.name, w.style] as [string, string]), figures: figures(c) }));
  }
  get founder() {
    return {
      car: FOUNDER_CAR, made: FOUNDER_LIMIT, from: this.hypercarFrom, serial: founderSerial(), plaque: plaqueLine(), number: plaqueNumber(),
      paint: GLACIER_SILVER, led: FOUNDER_ICE,
      finishes: Object.fromEntries(CARS.map((c) => [c.id, finishesFor(c.id).map((f) => f.name)])),
      ledCars: CAR_IDS.filter((id) => shapeFor(id).led?.color === FOUNDER_ICE.core),   // (the Scarlatta's strips are its own gold)
      paints: Object.fromEntries(CARS.map((c) => [c.id, founderPaint(c.id, GLACIER_SILVER.hex, c.paint)])),
      wake: { value: WAKE.value, t: this.car.wakeTime, waking: this.car.waking },
    };
  }
  // the car, its paint, the graphics quality and the driver's look: PlayerCar rebuilds only what changed. Live
  // mirrors (the road and the traffic behind, one extra low-resolution render a frame) come with High and Ultra on
  // a device with a fine pointer; phones keep the environment map whatever the preset.
  private readonly offBodywork=watchBodywork(()=>{
    this.configureCar();
  });
  // A person's arms take up to half a second to build on a phone, so never while they drive (2026-12-24): what comes in from outside during a
  // drive (an outfit changed in another tab, a sign-in, a purchase or a refund that takes a character, sleeves or a plaque's number with it)
  // waits, whole, for the next pause, start or menu. `picked`: the player's own pick, made there.
  private armsDue = false;
  private haloShown = false;                         // the OC Halo is on the car that is seen now
  private get driven() { return !this.attract && !this.paused && !this.over && !this.starting && !this.warming && !this.swaps && !this.still && !this.ctxLost && !!this.roads; }
  private configureCar(mode: string = this.mode, picked = false) {
    // (asked before the last answer is dropped: a change that waits leaves the car, its shell and what the pages see of it as they are)
    const was = this.haloShown; haloWorn(false);
    const worn = fitted(this.driving, this.hasCar(this.driving), mode === 'free'), halo = worn === HALO_BODY; haloWorn(was);
    const s = this.settings, c = carById(halo ? HALO.after : this.driving), d = DRIVERS.find((x) => x.id === s.driver) ?? DRIVERS[0];
    const store = equippedPaint(c.id);                          // a paint from the store (src/store), if you put one on
    const desktop = !(typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
    // the chosen character's appearance (cast.ts) on the archetype's pose; no character yet: the archetype's look
    // (a pack character only while the pack is unlocked: castPack.ts; else the look without a character)
    const character = playableCharacter(s)?.id;
    const { look, presentation } = characterLook(d.id, character ?? '', s.presentation, s.skin);
    const high = s.quality === 'high' || s.quality === 'ultra';
    this.jets?.setPerNozzle(high ? 24 : 12);       // the hop's jets: half the sprites on the phone build
    const cfg: CarConfig = {
      car: c.id as CarId, paint: store?.hex ?? founderPaint(c.id, paintForEdition(c, s.paints, this.hypercarEdition), shapeFor(c.id as CarId).paint), finish: store?.finish ?? null, caliper: store?.caliper ?? null, wheel: wheelFor(c, s.wheels), quality: high ? 'high' : 'phone', mirrors: high && desktop ? 'live' : 'env',
      edition: c.founder && this.hypercarEdition === 'standard' ? 'standard' : 'founder', look, presentation, nails: look.nails !== undefined ? look.nails : presentation === 'f' ? 0x7c1426 : null,   // the driver's own polish (drivers.ts lookFor / characterLook)
      wardrobe: BLOCKY_HANDS ? this.wardrobe.read(character) : undefined,
      character: character ?? null,   // (the blocky hands: the character's own sleeves, watch and rings)
      serial: c.founder && this.hypercarEdition === 'founder' ? founderSerial() : null,   // (a number that arrives after the car was built, a sign-in say, builds its plaques and emblem again)
    };
    if (!picked && this.driven && this.car.buildsArms(cfg, worn)) { this.armsDue = true; return; }
    this.armsDue = false; this.shell = c.id; haloWorn(this.haloShown = halo);
    this.style?.unstyle(this.car.root);                         // the car swaps its own materials (paint): on the originals
    this.car.planBodywork(worn);
    this.car.planDoor(halo ? bodyRow(worn)!.door : carDoorKind(c.id,this.hasCar(c.id)));
    const arms = this.car.armMeshes[0];
    this.car.configure(cfg);
    this.style?.restyle(this.car.root);
    if (this.car.armMeshes[0] !== arms) this.armsAhead();
    this.underStale = true;
    this.syncFire();
  }

  // another driver or other sleeves picked in Settings with a drive paused (2026-12-24): their skin's and cloth's programs, lamps lit or
  // not, are asked for there and not by the first frame after Resume. (The menu and a drive's start prepare everything themselves)
  private armsAhead() {
    if (this.attract || this.over || this.ctxLost || !this.roads || this.warming) return;
    this.car.armsReady();
    if (!this.composer && !this.style) return;                   // (another graphics mode on its way: its own warm-up makes them)
    const lit = this.car.beams[0]?.visible ?? false, target = this.composer?.renderTarget1 ?? this.style?.pass.target ?? null;
    try { for (const on of this.env.lampsMayChange(90) ? [!lit, lit] : [lit]) this.withLamps(on, () => this.programs.these(this.car.armMeshes, this.camera, this.scene, target)); } catch (e) { console.warn('arms ahead', e); }
  }

  // the round key: the item in hand; with none, the effect used last while it runs (its ring); else nothing (hidden)
  private abilityKey(): { ability: string; abilityOn: number; abilityHeld: boolean; abilityLeft: number; abilityFlash: number; abilityColor: string } {
    const flash = { abilityFlash: this.abilityFlash, abilityColor: this.tag ? this.tagFlash : this.abilityFlashId ? ABILITIES[this.abilityFlashId].color : '' };
    if (this.held) return { ability: ABILITIES[this.held].name, abilityOn: 0, abilityHeld: true, abilityLeft: 0, ...flash };
    const l = this.fx.last, on = l !== null && (this.fx.on(l) || (l === 'focus' && this.abilityEndHeld));
    return on && l ? { ability: ABILITIES[l].name, abilityOn: Math.max(0.01, this.fx.frac(l)), abilityHeld: false, abilityLeft: this.fx.left[l], ...flash } : { ability: '', abilityOn: 0, abilityHeld: false, abilityLeft: 0, ...flash };
  }
  /** (tests) what the cockpit's arms show now: the look they were built with, the tone set through setTone */
  get driverArms() { return this.car.armsLook; }
  /** (tests) the item in hand (null: none). No driver and no character gives one (2026-12-06) */
  get abilityId() { return this.held; }
  /** (tests and the proof script) put an item in hand, as a pickup driven through would; the game never calls it */
  holdItem(id: AbilityId | null) { this.held = id; }
  // who's driving: their look in the cockpit (the archetype and the character carry no ability)
  private applyDriver() {
    this.configureCar(this.mode, true);
  }
  useAbility() {
    return !this.paused && this.tryAbility();
  }
  // uses the item in hand (the pause is the caller's: a simulation step never runs paused)
  private tryAbility() {
    const id = this.held;
    if (this.attract || this.over || !id || this.loop?.riding) return false;      // (up on the ribbon its clock would stand still: it stays in hand)
    // Focus Time asked for in a hop waits for the touchdown (the arc was planned at the world's pace when it took off)
    if (id === 'focus' && this.phys.airborne) {
      if (!this.focusOnLand) { this.focusOnLand = true; this.ev.toast('Focus Time on landing', 'info'); }
      return false;
    }
    // with no traffic there is nothing to clear: say so and keep the item
    if (id === 'clear' && this.traffic.level.perKmLane === 0 && this.traffic.cars.length === 0) { this.ev.toast('No traffic to clear', 'info'); return false; }
    this.held = null;
    this.fx.start(id);
    const v = this.view();
    const A = ABILITIES[id];
    if (id === 'clear') {
      this.traffic.scale = 1 - A.power;
      const cf = new THREE.Vector3(); this.camera.getWorldDirection(cf);
      this.traffic.thin(A.power, v, cf.x, cf.z);
      if (this.city) this.traffic.makeWay(v); else this.traffic.clearPath(A.duration, REDUCED_MOTION, PUSH_UP);      // (a wave runs out ahead of you and throws them aside: traffic/toss.ts)
      this.car.setPose('push'); this.poseT = PUSH;
    } else if (id === 'focus') {
      this.worldScale = A.power; this.abilityEndHeld = false;
      this.car.setPose('watch'); this.poseT = 0.9;
    } else {
      this.gripBoost = A.power; this.lockWait = PUSH_UP;
      this.car.setPose('push'); this.poseT = PUSH;      // (then both hands on the wheel)
    }
    this.ev.toast(ABILITIES[id].name, 'good');
    this.abilityMoment(id);
    return true;
  }
  // (owner's Sunday list, 2026-12-17: "more amplified so the users can feel the effects of the power up") the moment
  // of use: the HUD's flash in the item's colour (abilityFlash, counted so the HUD plays it once per use), the sting
  // (AudioEngine.abilitySting, synthesized), a short field-of-view kick (FOV_KICK) and a buzz where there is one
  // (platform.haptic). With reduced motion: no flash and no kick; the sting and the buzz stay
  abilityFlash = 0; abilityFlashId: AbilityId | null = null;
  private wideK = 0;                     // 0..1: Heat 6's wide view
  private fovKickT = -1;                 // seconds since the kick started (-1: none)
  private heardThrown = 0; private lockWait = 0;      // (Locked In takes hold with the shove)
  private lastKick = 0;                  // the kick's degrees in the camera's fov last frame (taken off before easing)
  readonly abilityLog: { id: AbilityId; t: number; notes: number[]; haptic: boolean; kick: boolean }[] = [];
  private abilityMoment(id: AbilityId) {
    this.abilityFlash++; this.abilityFlashId = id;
    if (!REDUCED_MOTION) this.fovKickT = 0;
    const notes = this.attract ? [] : this.audio.abilitySting(id);
    const buzz = haptic();
    this.abilityLog.push({ id, t: this.pur.t, notes, haptic: buzz, kick: !REDUCED_MOTION });
    if (this.abilityLog.length > 8) this.abilityLog.shift();
  }
  // the kick's degrees at this moment: up in a tenth of a second, back over half a second
  private get fovKick() {
    const t = this.fovKickT;
    if (t < 0) return 0;
    return FOV_KICK * (t < 0.1 ? t / 0.1 : Math.max(0, 1 - (t - 0.1) / 0.5));
  }
  // the hypercar's systems for this run (latched at its start, like the tune). Public: the suite's abilities group and
  // the proof script call it through window.__game to put the systems on or off without starting a new run
  setHyper(live: boolean) {
    this.hyper.reset(live);
    this.input.thrustLive = live;
    this.fulls = this.hyper.fulls;
    this.phys.ext.fx = 0; this.phys.ext.fz = 0;
    this.hopLog.refusedAt = -1e9;
    this.jets?.clear();
  }
  // Thrust Hop (a tap of THRUST, or J; THRUST is the jump only): plans an arc over the vehicles ahead in your lane and launches it, or says why not.
  // Returns 'ok' or the reason. Refused while it isn't live, in the air, with under 40 % in the tank, under 5 m/s,
  // when no arc clears the vehicle ahead, with no room to land on this road, or under a structure (an overpass, another
  // road's deck, a sign gantry) anywhere over the hop's ground track.
  thrustHop(): string {
    const p = this.phys, h = this.hyper;
    if (!h.live || this.attract || this.over || this.paused) return 'off';
    if (p.airborne) return 'in the air';
    const no = (why: string) => { this.hopLog.refused = why; this.hopLog.refusedN++; this.hopLog.refusedAt = performance.now(); this.ev.toast(why, 'info'); return why; };
    if (h.tank < TANK.hopNeed) return no('Thrust Hop: tank low');
    if (p.vx < HOP.minV) return no('Need more speed');
    // every vehicle on this road, out to the longest hop's landing and its room, in this road's frame: one on another
    // carriageway that shares these lanes at this level (a co-signed stretch, a merge) is projected onto it, so it
    // counts. The level is read against this road's own height where the vehicle is (a grade climbs metres over the
    // distance a hop looks ahead), not against the height under the car
    const cars: HopVehicle[] = [];
    const fx = Math.sin(p.psi), fz = Math.cos(p.psi), reach = p.vx * (HOP.maxT + HOP.landWarn) + 40;
    for (const t of this.traffic.cars) {
      const dx = t.x - p.x, dz = t.z - p.z, along = dx * fx + dz * fz;
      if (along < -40 || along > reach + 20 || Math.abs(dx * fz - dz * fx) > 60) continue;
      let ds = t.s - p.s, dd = t.d - p.d, v = t.v;
      if (t.path === this.path) {
        // one changing lanes counts in the lane it is moving to, when that is nearer the car's
        if (t.t >= 0) { const dTo = this.path.laneCenter(t.to) - p.d; if (Math.abs(dTo) < Math.abs(dd)) dd = dTo; }
      } else {
        const pr = this.path.project(t.x, t.z, p.s + along, this.hopProj), sc = clamp(pr.s, 0, this.path.len);
        if (Math.abs(t.y - this.path.height(sc)) > 2.5) continue;      // a deck above or a road below
        ds = pr.s - p.s; dd = pr.d - p.d;
        v = t.v * Math.cos(t.h - this.path.heading(sc));
      }
      if (ds < -30 || ds > reach) continue;
      const cl = this.traffic.classes[t.cls], ws = this.worldScale;
      // its cruising speed as it drives it now (the weather's pace; none while it stops after a hit),
      // seen at the world's pace like its speed; projected from another road, along this one
      const v0 = (t.stopT > 0 ? 0 : t.v0 * this.traffic.pace * this.traffic.heatPace) * (t.v > 0.1 ? v / t.v : 1);
      cars.push({ ds, v: v * ws, v0: v0 * ws, bold: t.bold, acc: t.acc * ws * ws, dd, len: cl.len, wid: cl.wid, height: cl.height, kind: cl.id, other: t.path !== this.path });
    }
    // (the car's drag slows it in the air, where nothing pushes it: the plan allows for it)
    const airDrag = (0.5 * 1.225 * SPEC.CdA * p.vx * p.vx) / SPEC.mass;
    const plan = planHop(p.vx, SPEC.halfL, SPEC.halfW, cars, airDrag), b = plan.block;
    this.hopLog.block = b ? { kind: b.kind, ds: +b.ds.toFixed(1), dd: +b.dd.toFixed(2), v: +b.v.toFixed(1), other: !!b.other } : null;
    if (plan.refuse) return no(plan.refuse);
    const track = p.vx * plan.T + 20;
    // (to where the road is drawn: a road cut back off another's lanes ends short of its length, Network.trimEnds)
    if (p.s + track > this.path.end - 5 && !this.path.next) return no('No room to land');
    if (p.s + track > this.path.end - 5) return no('Junction ahead: no hop');
    // the gas scales with the arc (hopCostFor): a big arc can ask for more than the tank holds
    const cost = hopCostFor(plan.peak, plan.T);
    if (h.tank < cost) return no('Thrust Hop: tank low');
    const over = this.structureOver(this.path, p.s, p.d, track);
    if (over) return no(over === 'overpass' ? 'No hop: overpass ahead' : over === 'sign gantry' ? 'No hop: sign gantry ahead' : 'No hop: bridge overhead');
    if (!p.hop(plan.peak, plan.T)) return no('No hop');
    h.spendHop(p, cost);                                         // nothing pushes it along: the arc is planned at this speed
    const L = this.hopLog;
    L.n++; L.peak = plan.peak; L.T = plan.T; L.cost = cost; L.over = plan.over; L.short = plan.short ?? null; L.warn = !!plan.warn; L.apex = 0; L.air = 0; L.landV = 0; L.landMph = 0;
    this.jets.puff(0.35);
    if (!this.attract) this.audio.hop();
    const name = (k: string) => (k === 'semi' ? 'big rig' : k === 'truck' ? 'box truck' : k);
    this.ev.toast((plan.over ? `Thrust Hop · over the ${name(plan.over)}` : plan.short ? `Thrust Hop · short of the ${name(plan.short)}` : 'Thrust Hop') + (plan.warn ? ' · traffic on landing' : ''), 'good');
    return 'ok';
  }
  // what stands over a stretch of road (this road from s for len metres at offset d): a sign gantry on it, a street
  // overpass, or another road's deck. The clearance check for the hop; it runs once per request.
  private hopBuf: Hit[] = [];
  private hopProj = { s: 0, d: 0 };
  private hopAt = { x: 0, y: 0, z: 0, h: 0 };
  structureOver(path: Path, s0: number, d: number, len: number): string | null {
    // the guide-sign gantries (where Roads.ts draws them: GANTRY_AHEAD before each exit, moved by Roads.gantrySpot to
    // where there's room, or left out), across the whole carriageway
    for (const g of this.net.signs) {
      if (g.path !== path) continue;
      for (let i = 0; i < GANTRY_AHEAD.length; i++) {
        if (g.s - GANTRY_AHEAD[i] < GANTRY_MIN_S) continue;
        const at = this.roads.gantryAt(g, i);
        if (at && at.s > s0 - 6 && at.s < s0 + len + 6) return 'sign gantry';
      }
    }
    const a0 = path.at(clamp(s0, 0, path.len), d), reach = len + 60;
    const near: Overpass[] = [];
    for (const o of this.net.overpasses) if (Math.abs((o.ax + o.bx) / 2 - a0.x) < reach + 80 && Math.abs((o.az + o.bz) / 2 - a0.z) < reach + 80) near.push(o);
    for (let s = s0; s <= s0 + len + 0.01; s += 4) {
      const a = path.at(clamp(s, 0, path.len), d, this.hopAt);
      for (const o of near) {
        const ex = o.bx - o.ax, ez = o.bz - o.az, L2 = ex * ex + ez * ez || 1;
        const t = clamp(((a.x - o.ax) * ex + (a.z - o.az) * ez) / L2, 0, 1);
        const dist = Math.hypot(a.x - (o.ax + ex * t), a.z - (o.az + ez * t));
        const under = o.y - 1.6 - a.y;
        if (dist < o.w / 2 + 2 && under > 0.5 && under < 30) return 'overpass';
      }
      for (const hit of this.net.near(a.x, a.z, 14, this.hopBuf)) {
        const q = hit.path;
        if (q === path || hit.s < 0 || hit.s > q.len || hit.d < q.paveL - 1.5 || hit.d > q.paveR + 1.5) continue;
        const up = q.height(hit.s) - a.y;
        if (up > 2.5 && up < 30) return 'bridge deck';
      }
    }
    return null;
  }
  private poseT = 0;
  // every effect off (a new run, the menu)
  private endAbility() {
    if (this.traffic) { this.traffic.scale = 1; this.traffic.heatPace = this.traffic.share = 1; }
    this.worldScale = 1; this.gripBoost = 1; if (this.traffic) this.traffic.sweepT = 0;
    this.abilityEndHeld = false; this.focusOnLand = false;
    this.fx.reset();
    this.car.setPose(null); this.poseT = 0;
  }
  // one effect's time is up
  private endEffect(id: AbilityId) {
    this.fx.left[id] = 0;
    if (id === 'clear') { this.traffic.scale = 1; this.traffic.sweepT = 0; }
    else if (id === 'focus') { this.worldScale = 1; this.abilityEndHeld = false; }
    else { this.gripBoost = 1; this.car.setPose(null); this.poseT = 0; }
  }

  private streetRoute?: StreetDirections;

  private followStreet() {
    const nav=this.streetRoute!, s=this.phys.s;
    if ('exits' in nav.target && this.path===nav.legs[nav.legs.length-1].path &&
        s>=nav.legs[nav.legs.length-1].end-8 && this.localVenue()?.venue===nav.target) {
      this.setRoute(null);
      this.ev.toast(nav.label+' · Stop to park','good');
    } else if (!nav.follow(this.path,s)) {
      // Never move the car when the driver misses a turn.
      this.setRoute(null);
      this.ev.toast('No route from this street','info');
    }
  }

  // navigation: head for a freeway or venue (by label), or clear it
  navigateTo(label: string | null) {
    if (!label) { this.setRoute(null); return true; }
    // In the city a request that is refused (no street route) keeps the running activity: plan first, and leave the
    // activity only once the route is set (review 2026-12-16). exitActivity never moves the car, so the plan holds.
    const leave = () => { if (this.outing || this.receipt) this.exitActivity(); };
    if (!this.city || this.venueState || this.streetChase) leave();
    if (this.venueState || this.streetChase) return false;      // parked or on foot: you're there
    if (this.city) {
      const target=venueByName(label) ?? this.net.mains.find(m=>m.label===label);
      if (!target) return false;
      const nav=target===STUDIO ? new StudioDirections(this.city.graph,this.net) :
        new StreetDirections(this.city.graph,this.net,target);
      if (nav.plan(this.path,this.phys.s)) {
        leave();
        this.setRoute(null);
        this.streetRoute=nav;
        return true;
      }
      // StreetDirections already tests every mapped entrance against
      // the target freeway. Keep both the car and any prior route intact.
      this.ev.toast('No street route to '+label,'bad');
      return false;
    }
    // Plan to the last ramp of each mapped exit. In particular the
    // southbound I-5 approach forks onto 573 after leaving on 791.
    const v = venueByName(label);
    if (v) {
      const route=venueRoute(this.net, this.path, this.phys.s, v);
      if (!route) { this.ev.toast(`No way to ${label} from here`, 'bad'); return false; }
      this.route=route.junctions;
      this.routeTarget=route.target;
      this.routeVenue={venue:v,exit:route.exit};
      this.navNow();
      if (!this.route.length) this.ev.toast(`${v.name} · Follow the line into Anaheim`, 'info');
      return true;
    }
    const target = this.net.mains.find((m) => m.label === label);
    if (!target) return false;
    if (target === this.path) { this.setRoute(null); this.ev.toast(`You're on ${label}`, 'info'); return true; }
    const r = this.net.route(this.path, Math.max(0, this.phys.s), target);
    if (!r) { this.ev.toast(`No way to ${label} from here`, 'bad'); return false; }
    this.route = r; this.routeTarget = target; this.routeVenue = null; this.navNow();
    return true;
  }
  private setRoute(target: Path | null) { this.streetRoute=undefined; this.route = []; this.routeTarget = target; if (!target) { this.autoDrive = false; this.routeVenue = null; } this.navNow(); }
  // a route to a venue: the venue and the exit it takes (null for a freeway)
  routeVenue: { venue: Venue; exit: VenueExit } | null = null;
  /** what the route is to: a venue's name or a freeway's label */
  get routeName() { return this.streetRoute?.label ?? this.routeVenue?.venue.name ?? this.routeTarget?.label ?? ''; }
  // a route set or cleared, or Auto-drive switched: the HUD (the guidance, the AUTO tag, the Auto-drive button) and
  // the corner map hear it on the next frame, not up to one 0.1 s tick of each later
  private navNow() { this.hudT = 0; this.mapT = 0; }

  // ----------------------------------------------------------------------------------------- Auto-drive
  // The route, driven for you (owner, 2026-11-01: "make it where you put navigation on the gps to follow it"): the
  // autopilot (the attract drive's driver) follows the route's hand-offs at AUTO_CRUISE. Steering or braking, by keys,
  // touch or a pad, hands the car back at once; gas doesn't: held, it speeds the car up past the cruise while the
  // autopilot keeps steering, and let go, the car eases back down to the cruise (owner, 2026-12-07: "when we press
  // accelerate that it'll apply and still have us auto drive"). A driving aid only: Free Drive with a route, never
  // a scored mode, and Free Drive's numbers count as usual.
  private autoDrive = false;
  private autoCruise = AUTO_CRUISE;
  // the speed the driver's gas has taken Auto-drive to: the cruise while gas is held, easing back down once let go
  private apPush = 0;
  get autoDriving() { return this.autoDrive; }
  get autoDriveOffered() { return !this.city && !this.attract && !this.over && this.mode === 'free' && !!this.routeTarget; }
  setAutoDrive(on: boolean, why = '') {
    if (on && !this.autoDriveOffered) return false;
    if (on === this.autoDrive) return true;
    this.apPush = 0;
    this.navNow();                   // the AUTO tag, data-auto and the button's state change with the toggle
    if (on) {
      // a hand-off already behind the car (or no plan from the last road): plan again from here before driving it.
      // Planned before switching on, so no plan from here says so once ("No way to X from here"), not twice
      if ((!this.route.length || this.missedHandOff()) && !this.replan()) { this.ev.toast(`No way to ${this.routeName} from here`, 'bad'); return false; }
      this.autoDrive = true; this.rewardsDrive.automated();
      // from the lane you're in, so it doesn't swerve to its own
      const p = this.path; this.apLane = p.laneOf(clamp(this.phys.d, p.edgeL, p.edgeR));
      this.autoCruise = Math.min(AUTO_CRUISE, this.carTop() * 0.85);   // the car's tune as it is now (never above its limit)
      this.ev.toast(`Auto-drive to ${this.routeName}. Gas to go faster, steer or brake to take over`, 'info');
    } else { this.autoDrive = false; this.ev.toast(why || 'Auto-drive off. You have control', 'info'); }
    return true;
  }
  // A hand-off passed or missed on the road you're still on (traffic in the way, an exit left too late): the next
  // hand-off is more than 60 m behind the car and the car is not on the road it leads to (clear of that road's lanes by
  // 3 m; OSM ramps leave from inside the carriageway, so the car stays on this road for a while as it takes one, and a
  // ramp can run on past its merge), or 700 m behind whatever. followRoute only replans on a road change, so without
  // this the guidance froze at "0 ft" and Auto-drive drove on up the freeway for good.
  private missedHandOff() {
    const j = this.route[0], p = this.phys, path = this.path;
    if (!this.routeTarget || !j || j.to === path) return false;
    if (!path.out.includes(j)) return true;                                   // not a hand-off from this road at all
    if (j.s >= p.s - 60) return false;
    if (j.s < p.s - 700) return true;
    const q = j.to, pr = q.project(p.x, p.z, clamp(j.toS + (p.s - j.s), 0, q.len), MISS_PR);
    return pr.s >= q.len - 1 || pr.d < q.edgeL - 3 || pr.d > q.edgeR + 3;
  }
  // plan again from where the car is (Rerouting); with no way from here keep the destination, as followRoute does,
  // and hand Auto-drive back
  private replan() {
    if (this.routeVenue && this.path === this.routeTarget) { this.route = []; return true; }   // on the venue's ramp: drive on down it
    const r = this.net.route(this.path, Math.max(0, this.phys.s), this.routeTarget!);
    if (r && r.length) { this.route = r; if (!this.attract) this.ev.toast('Rerouting', 'info'); return true; }
    this.route = [];
    if (this.autoDrive) this.setAutoDrive(false, 'No way from here: Auto-drive off. You have control');
    return false;
  }
  reroutes = 0;                      // replans for a missed hand-off (for tests)
  // the player asked to steer or brake (Input.steerAsked, brakeAsked, or a fastForward's controls): hand back
  private takeOver(steer: boolean, brake: boolean) {
    if (this.autoDrive && (steer || brake)) this.setAutoDrive(false, `${steer ? 'Steering' : 'Braking'}: Auto-drive off. You have control`);
  }
  get mainsLabels() { return this.net.mains.map((m) => m.label); }

  // ----------------------------------------------------------------------------------------- graphics quality
  /** proof hook: move the district's light clock on by `seconds` (the motion strips, with the game paused) */
  private fxClock = 0;
  advanceFx(seconds:number) { this.fxClock += seconds; }
  private applyQuality(rebuild = false) {
    const crossing = this.approach ?? this.departure;
    const reclip = crossing?.visible;
    if (reclip) crossing.unclip(this.renderer);
    const q = this.preset();
    // Neon pass 2: the signs' distance field, at twice the size on the standard looks' High and Ultra, painted a cell
    // at a time in idle slices from here on (so entering Anaheim never pays for it)
    NEON_HD.value = !(retroOn(this.settings) && !this.benchQ) && ((this.benchQ ?? this.settings.quality) === 'ultra' || (this.benchQ ?? this.settings.quality) === 'high') && !this.dev.phone;
    neonWarm(NEON_HD.value);
    leafWarm();                            // (neon pass 4: the shade trees' leaves, the same way)
    // (2026-11-24, the iPhone crash) the old preset's GPU memory goes first, before anything of the new one is made: the
    // composer with every pass's own targets (EffectComposer.dispose frees only its two buffers: the bloom chain and
    // GTAO's three targets were left behind at every switch), and the Retro pass's target when Retro is leaving. Three
    // allocates the new targets and textures at their first use (the warm-up or the first frame), so the two presets'
    // GPU memory is never alive at once (it was: about 616 MB at 393x852 DPR 3, Retro Low's still in place under Ultra's)
    this.disposeComposer();
    if (this.style && !(retroOn(this.settings) && !this.benchQ)) { this.style.detach(); this.style = null; }
    // The return preview owns the only visible freeway tiles while in town.
    // Include their atlas textures in the old preset before removing the tiles.
    const before = rebuild ? this.sceneTextures() : null;
    this.syncLive();
    this.startScale = this.pickStart();
    this.govScale = this.startScale; this.renderScale = q.renderScale * this.govScale;
    this.renderer.shadowMap.enabled = q.shadows > 0;
    // (the max-graphics pass 2: rain's grey deck is the realistic looks'; Retro's banded sky has its own rain, as it was)
    this.env.overcastDeck = retroOn(this.settings) && !this.benchQ ? 0 : 1;
    const far = this.live.drawDistance * 1.15;
    this.camera.far = far; this.camera.updateProjectionMatrix();
    (this.renderer as THREE.WebGLRenderer & { bothWays?: boolean }).bothWays = q.post;      // (renderSecond: the looks with a composer. Before the first thing the new preset draws, the film's hills)
    this.env.setFilm(q.post && !(retroOn(this.settings) && !this.benchQ));   // (the Ultra leap: High's and Ultra's own sky and light)
    this.env.deepNight = q.grade && !(retroOn(this.settings) && !this.benchQ);   // (2026-12-28: Ultra's own night sky, Environment.deepNight)
    this.env.setQuality(q.shadows, far);
    if (this.traffic) { this.traffic.drawReach = far; this.traffic.setHero(q.post && !(retroOn(this.settings) && !this.benchQ)); }
    if (rebuild && this.net) {
      this.configureCar(this.mode, true);  // the car's own quality tier may have changed (under the held still: no frame is driven meanwhile)
      this.buildWorld();
      const p = this.phys;
      if (reclip) this.previewRoads(crossing,Infinity);
      else if (this.departure) this.roads.group.visible=this.terrain.group.visible=false;
      else for (let i = 0; !this.city && i < 200 && this.roads.update(p.x, p.z, Math.sin(p.psi), Math.cos(p.psi), 6) + this.terrain.update(p.x, p.z, 3) > 0; i++) { /* rebuild what's in view */ }
    }
    if (q.post) {
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: THREE.HalfFloatType, samples: q.msaa });
      const c = new EffectComposer(this.renderer, rt);
      // the second buffer only ever takes full-screen passes (the scene is drawn into the first: draw() puts the buffers
      // back in order after each frame), so it needs neither MSAA nor a depth buffer: 8 bytes a pixel, not 56
      c.renderTarget2.dispose();
      c.renderTarget2 = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: THREE.HalfFloatType, depthBuffer: false });
      c.writeBuffer = c.renderTarget2; c.readBuffer = c.renderTarget1;
      c.addPass(new RenderPass(this.scene, this.camera));
      if (q.ao) {
        this.gtao = new GTAOPass(this.scene, this.camera, size.x, size.y); this.gtao.blendIntensity = 0.75;
        configureOcclusion(this.gtao, this.renderer, this.dev.phone);
        // (freeway pass 3) what the AO's normal pass leaves out, besides points and lines: the far range (a ring with no
        // normals, 2 km out: its AO came out near full, and the blend took three quarters of its light, a charcoal
        // range at sunset and a dark slate by day where standard Low's is a mauve or a pale blue), the cloud dome, and
        // added light (lamp glows and pools, traffic lamps, the beams' pool: see-through, writing no depth, not blended
        // as a surface), which drew there as solid sheets with no normals and darkened what lay under them
        const ao = this.gtao, ring = this.env.mountains, dome = this.env.clouds, off: THREE.Object3D[] = [];
        const light = (m: THREE.Material | THREE.Material[]) => !Array.isArray(m) && m.transparent && !m.depthWrite && m.blending !== THREE.NormalBlending;
        // (freeway pass 4) and what is too far off for its AO to show (the occlusion reaches 0.25 m, a pixel or two
        // past aoFar): every mesh whose bounds lie wholly beyond aoFar of the camera (the far road chunks and terrain
        // tiles with their houses and trees), and the traffic past aoTrafficNear of your car (Traffic.aoNear). The
        // normal pass drew the whole scene a second time; the picture draws all of it as before.
        const eye = new THREE.Vector3(), ball = new THREE.Sphere();
        const far = (o: THREE.Object3D) => {
          if (!o.frustumCulled) return false;
          const b = (o as THREE.InstancedMesh).boundingSphere ?? (o as THREE.Mesh).geometry?.boundingSphere;
          if (!b) return false;
          ball.copy(b).applyMatrix4(o.matrixWorld);
          return ball.center.distanceTo(eye) - ball.radius > this.aoFar;
        };
        ao.overrideVisibility = () => {
          eye.setFromMatrixPosition(this.camera.matrixWorld);
          this.scene.traverseVisible((o) => { if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine || o === ring || o === dome || o.userData.noAO || ((o as THREE.Mesh).isMesh && (light((o as THREE.Mesh).material) || far(o)))) off.push(o); });
          for (const o of off) o.visible = false;
          this.traffic?.aoNear(true);
        };
        ao.restoreVisibility = () => { for (const o of off) o.visible = true; off.length = 0; this.traffic?.aoNear(false); };
        c.addPass(this.gtao);
      }
      // Ultra's bloom is set so the hypercar's LEDs bloom at night without the sky blowing out: a lower threshold
      // (0.85) lets the lamps and the cluster through, a touch more strength (0.3); High keeps its lighter bloom
      if (q.bloom) {
        this.bloomBase = q.grade ? 0.3 : 0.22;
        this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), this.bloomBase, 0.45, q.grade ? 0.85 : 0.92);
        guardGlow(this.bloom);
        // (its chain is drawn full-screen: no depth buffers on its eleven targets)
        for (const t of [this.bloom.renderTargetBright, ...this.bloom.renderTargetsHorizontal, ...this.bloom.renderTargetsVertical]) t.depthBuffer = false;
        // (2026-11-23) the threshold reads luminance x the frame's alpha: every material writes alpha 1, so nothing
        // changes, except the OC Hypercar's paint, which writes its bloom share (car-mats paint o.bloom): its sunlit
        // white body bloomed as a halo round the whole car on Ultra by day, its LEDs and every other light still bloom
        const hp = this.bloom.materialHighPassFilter;
        // (2026-12-22) and what goes into the glow is capped, keeping its hue, as at Diamond Boulevard: now and then a sliver of a
        // far tree or sign shades a few pixels thousands of times too bright, and the blur made each a flash across the view
        hp.fragmentShader = hp.fragmentShader.replace('float v = dot( texel.xyz, luma );',
          'texel.rgb = clamp( texel.rgb, 0.0, 64.0 ); texel.rgb *= min( 1.0, 8.0 / max( max( texel.r, texel.g ), max( texel.b, 1.0 ) ) );\n\t\t\tfloat v = dot( texel.xyz, luma ) * texel.a;');
        hp.needsUpdate = true;
        c.addPass(this.bloom);
      }
      // the output pass with a saturation control folded into its shader (no extra pass): the grade under cloud
      const out = new OutputPass(), sat: THREE.IUniform<number> = { value: 1 };
      if (q.grade) this.grade = addUltraGrade(out, size);
      (out.uniforms as Record<string, THREE.IUniform>).saturation = sat;
      Object.assign(out.uniforms, STEP_HOLD.uniforms);
      (out.uniforms as Record<string, THREE.IUniform>).stepK = this.stepLift;   // (the step out of the car, in display colour: CabinStep STEP_LIFT_HD)
      out.material.fragmentShader = out.material.fragmentShader
        .replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse;\n\t\tuniform float saturation;')
        .replace('// tone mapping', 'gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))), gl_FragColor.rgb, saturation);\n\t\t\t// tone mapping')
        .replace('void main() {', STEP_LIFT_HD_GLSL + '\n' + STEP_HOLD_GLSL + '\nuniform vec2 stepK;\nvoid main() {')
        .replace(/\}\s*$/, 'if ( stepK.x + stepK.y > 0.0 ) gl_FragColor.rgb = stepLift( gl_FragColor.rgb, stepK );\n' + stepHoldMix('gl_FragColor.rgb') + '\ngl_FragColor.a = 1.0;\n}');   // (a: a car's paint keeps its share of the glow there; left in, the picture held for the walk came out brighter than it was)
      c.addPass(out); this.outputSat = sat;
      this.composer = c;
    }
    this.applyStyle();
    if (reclip) {
      this.roads.group.position.y=this.terrain.group.position.y=crossing.roadLift;
      crossing.show(this.scene,this.renderer,this.roads.group,this.terrain.group);
    }
    // the textures only the old preset's world, car and look used (Ultra's building atlases and their maps, the car's
    // high tier, the maps Retro's toon materials don't read...) are let go now, with what the last warm-up uploaded:
    // three would keep them on the GPU for the session. One the scene takes again later is simply uploaded again then
    // (each still has its image). Compared against the scene as it will be drawn (after the style is attached).
    if (before) {
      const now = this.sceneTextures();
      for (const t of before) if (!now.has(t)) t.dispose();
      for (const t of this.warmTex) if (!now.has(t) && !before.has(t)) t.dispose();
      this.warmTex.clear(); this.awayTex.clear();
    }
    this.govLadder(false);                 // the preset's ladder, from the top: the effects as the preset has them
    this.resize(true);                     // a new composer (and grade) takes the size even when the canvas kept it
  }
  private warmTex = new Set<THREE.Texture>();   // what the last warm-ups uploaded (a preset switch lets go what is unused)
  // the composer, its buffers and every pass's own targets and materials (after a lost context: dropped, not disposed,
  // since three's dispose would send the old context's handles to the new one)
  private disposeComposer(drop = false) {
    const c = this.composer;
    this.composer = null; this.bloom = null; this.gtao = null; this.outputSat = null; this.grade = null;
    if (drop) return;
    if (!c) return;
    for (const p of c.passes) (p as { dispose?: () => void }).dispose?.();
    c.dispose();
  }
  // every texture the scene's materials hold (not render targets' own): what a preset switch compares, before and after
  // Allocate the sun's single PCF depth target in a separate turn from
  // its first caster draw. This is the same target and filter three r160
  // uses in WebGLShadowMap.render. Three still draws all the depth passes.
  private prepareShadowStorage() {
    const r = this.renderer, sun = this.env.sun, shadow = sun.shadow;
    if (!r.shadowMap.enabled || !sun.castShadow || shadow.map) return false;
    const size = Math.min(shadow.mapSize.x, r.capabilities.maxTextureSize);
    const target = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    // (a phone) its depth buffer only sorts the casters while the map is drawn, 4 mm a step at 16 bits over the sun's
    // 259 m; the depth the shader reads is packed in the colour, in full. 8 MB, not 16, at 2048
    if (this.dev.phone) target.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType);
    target.texture.name = sun.name + '.shadowMap';
    const prev = r.getRenderTarget();
    try {
      r.setRenderTarget(target);
      shadow.map = target;
      shadow.needsUpdate = true;
    } finally { r.setRenderTarget(prev); }
    return true;
  }

  private sceneTextures(visibleOnly = false, root: THREE.Object3D = this.scene): Set<THREE.Texture> {
    const out = new Set<THREE.Texture>(), seen = new Set<THREE.Material>();
    const add = (v: unknown) => { const t = v as (THREE.Texture & { isRenderTargetTexture?: boolean }) | null; if (t && t.isTexture && !t.isRenderTargetTexture) out.add(t); };
    const inspect = (m: THREE.Material) => {
      if (seen.has(m)) return;
      seen.add(m);
      const rec = m as unknown as Record<string, unknown>;
      for (const k in rec) add(rec[k]);
      const u = (m as THREE.ShaderMaterial).uniforms;
      if (u) for (const k in u) add(u[k]?.value);
    };
    const visit = (o: THREE.Object3D) => {
      const m = (o as THREE.Mesh).material;
      if (Array.isArray(m)) { for (const mm of m) inspect(mm); }
      else if (m) inspect(m);
    };
    if (visibleOnly) root.traverseVisible(visit); else root.traverse(visit);
    return out;
  }

  // ----------------------------------------------------------------------------------------- the frame-time governor
  // the preset in force: the graphics check's while it runs, else the player's (Retro on Low its own)
  // (on a phone, High and Ultra with render/budget.ts's caps: pixel ratio, shadow map, texture size)
  private preset(): QualityPreset { return capPreset(this.benchQ ? QUALITY[this.benchQ] : presetFor(this.settings), this.dev); }
  private syncLive() {
    const p = this.preset();
    Object.assign(this.live, p);
    if (p.minPixelRatio === undefined) delete this.live.minPixelRatio;
    // the graphics check measures each preset's effects and resolution, not its world: the player's draw distance and
    // scenery stay (nothing is built or dropped for it)
    if (this.benchQ) { const w = presetFor(this.settings); this.live.drawDistance = w.drawDistance; this.live.props = w.props; }
  }
  // the governor works on the standard looks with Adaptive quality on; Retro keeps its own fixed picture, the check its own
  private govOn() { return this.settings.adaptive && !retroOn(this.settings) && !this.benchQ; }
  // where the preset's resolution starts: the graphics check's round while it runs; else the check's saved start scale
  // for this preset, only while Adaptive quality runs it and only when the check chose the preset (the player's own
  // pick, or Adaptive off, renders the preset at its full resolution)
  private pickStart(): number {
    if (this.benchQ) return this.benchScale;
    const b = this.benchPick;
    return b && !b.skipped && !b.inconclusive && b.quality === this.settings.quality && this.govOn() && !this.settings.qualityChosen ? b.scale : 1;
  }
  // the step-down ladder for the preset in force, costliest and least visible first (governor.ts says why)
  private govRungs(): Rung[] {
    const q = this.preset(), r: Rung[] = [];
    if (!this.govOn()) return r;
    const floor = GOV_FLOOR[this.settings.quality];
    // a phone (2026-12-22): the resolution first and in one step (it frees the most memory and makes the screen's targets
    // again once, not five times), then the costly effects, each giving its memory back (applyGov)
    if (this.dev.phone && this.startScale > floor) r.push({ id: 'scale', text: `Resolution ${Math.round(floor * 100)}%`, up: `Resolution ${Math.round(this.startScale * 100)}%` });
    if (q.post && q.ao) r.push({ id: 'ao', text: 'AO off', up: 'AO on' });
    if (q.shadows >= 1024) r.push({ id: 'shadow', text: `Shadows ${q.shadows / 2}`, up: `Shadows ${q.shadows}` });
    if (q.post && q.msaa > 0) r.push({ id: 'msaa', text: 'MSAA off', up: `MSAA ${q.msaa}x` });
    if (q.post && q.bloom) r.push({ id: 'bloom', text: 'Bloom off', up: 'Bloom on' });
    r.push({ id: 'draw', text: `Draw distance ${distanceUS(q.drawDistance * 0.8)}`, up: `Draw distance ${distanceUS(q.drawDistance)}` });
    r.push({ id: 'props', text: 'Scenery -25%', up: 'Scenery full' });
    // (no traffic step since 2026-12-22: the cars on the road are the drive, not the picture, and only Ultra ever took it)
    if (!this.dev.phone) for (let k = 1, n = Math.round((this.startScale - floor) / 0.05); k <= n; k++) r.push({ id: 'scale', text: `Resolution ${Math.round((this.startScale - 0.05 * k) * 100)}%`, up: `Resolution ${Math.round((this.startScale - 0.05 * (k - 1)) * 100)}%` });
    return r;
  }
  // a new ladder: `keep` holds the steps already taken that the new ladder still has (a run's start keeps them; a new
  // preset starts from the top)
  private govLadder(keep: boolean) {
    const old = this.gov.rungs, oldLevel = this.gov.level, rungs = this.govRungs();
    let level = 0;
    if (keep) while (level < rungs.length && old.slice(0, oldLevel).some((o) => o.text === rungs[level].text)) level++;
    // the check's steady-30 lock, set before the reset so its target applies from the first frame
    const b = this.benchPick;
    this.gov.lock30 = !!b && !b.skipped && !b.inconclusive && b.target === 30;
    this.gov.gentle = this.dev.phone;
    this.gov.reset(rungs, level, keep);
    // (a phone, 2026-12-28) where this look settled on an earlier visit: it held the frame rate there
    const was = this.dev.phone && !keep && this.govOn() ? this.display.settled : undefined;
    if (was && was.ladder === this.ladderName(rungs) && was.level < rungs.length) { this.gov.recall(was.level); level = this.gov.level; }
    this.applyGov(level);
  }
  // a phone's chase view, from behind the car: what its body hides of the cabin is not drawn (PlayerCar.setFromBehind)
  private behind = false;
  private fromBehind(view: string): boolean {
    const plain = this.dev.phone && !this.style && !!this.composer && view === 'chase' && !this.warming && !this.attract && !this.intro && !this.introOutside && !this.photo && !this.crossing?.active && !this.foot && !this.venueState;
    const r = this.car.root.position, c = this.camera.position, fx = Math.sin(this.phys.psi), fz = Math.cos(this.phys.psi), dx = r.x - c.x, dz = r.z - c.z;
    const back = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
    return (this.behind = plain && back > 3.5 && side < back * (this.behind ? 0.54 : 0.48) && c.y - r.y < back * 0.75);      // (half a radian round)
  }
  // Anaheim's wet street and moving signs: on a phone (2026-12-28) they stay until bloom goes, far down the ladder. They cost
  // under 3 % of the frame and are what the district looks like, and its first step (the resolution) took them all away
  private streetShow() { return this.gov.level === 0 || (this.dev.phone && this.live.bloom); }
  private ladderName(rungs: Rung[]) { return this.settings.quality + ': ' + rungs.map((r) => r.text).join(', '); }
  // (a phone) keep the level the drive has held for a while: `settled` in the display's record
  private noteSettled() {
    const g = this.gov, d = this.display, was = d.settled, ladder = this.ladderName(g.rungs);
    if (was?.ladder === ladder ? was.level === g.level : !g.level) return;
    if (g.level) d.settled = { ladder, level: g.level }; else delete d.settled;
    saveDisplay(d);
  }
  // put the effects where `level` steps down the ladder has them (from the preset; idempotent: only what changed moves)
  private applyGov(level: number) {
    const q = this.preset(), rungs = this.gov.rungs, world = this.benchQ ? presetFor(this.settings) : q;
    let ao = q.ao, shadows = q.shadows, msaa = q.msaa, bloom = q.bloom, draw = world.drawDistance, props = world.props, scale = this.startScale;
    for (let i = 0; i < level && i < rungs.length; i++) {
      switch (rungs[i].id) {
        case 'ao': ao = false; break;
        case 'shadow': shadows = q.shadows / 2; break;
        case 'msaa': msaa = 0; break;
        case 'bloom': bloom = false; break;
        case 'draw': draw = world.drawDistance * 0.8; break;
        case 'props': props = world.props * 0.75; break;
        case 'scale': scale = this.dev.phone ? GOV_FLOOR[this.settings.quality] : scale - 0.05; break;
      }
    }
    if (this.gtao) this.gtao.enabled = ao;
    if (this.bloom) this.bloom.enabled = bloom;
    const c = this.composer;
    if (c && c.renderTarget1.samples !== msaa) { c.renderTarget1.samples = msaa; c.renderTarget1.dispose(); }   // (the second buffer has none: applyQuality)
    const L = this.live;
    if (L.shadows !== shadows || L.drawDistance !== draw) {
      L.shadows = shadows; L.drawDistance = draw;
      const far = draw * 1.15;
      this.camera.far = far; this.camera.updateProjectionMatrix();
      this.env.setQuality(shadows, far);
      if (this.traffic) this.traffic.drawReach = far;
    }
    L.ao = ao; L.msaa = msaa; L.bloom = bloom; L.props = props;
    if (this.dev.phone && this.gov.probe) scale = Math.min(scale, 0.5);          // (is it the display or the chip? A second or two at half resolution tells: governor.ts, gentle)
    scale = Math.round(scale * 100) / 100;
    if (scale !== this.govScale) { this.govScale = scale; this.renderScale = q.renderScale * scale; this.resize(); }
    if (this.dev.phone && level > 0 && !this.driveParked && !this.ctxLost) this.releaseDriveTargets(false);   // what is off gives its memory back
  }
  // what this device's display showed before (earlier visits, the graphics check's rounds: any round faster than a
  // cap's interval rules that cap out), into the governor
  private seedDisplay() {
    let min = this.display.minMs;
    for (const r of this.benchPick?.rounds ?? []) if (r.ms > 0 && (!min || r.ms < min)) min = r.ms;
    // (a phone finds a cap out again each visit: Low Power Mode comes and goes, and verdicts kept before 2026-12-28 could be a
    // slow chip's. `gentle` on it asks the steps one by one)
    this.gov.seedDisplay(min, deviceClass().phone ? 0 : this.display.capMs);
    this.display.capMs = this.gov.capOk;                     // (the exact interval: saved rounded)
  }
  // once a frame, from the frame loop: this frame's interval and the last frame's own work (ms). Not while paused,
  // hidden, parked or walking a venue, or during the graphics check
  private settleN = 0;
  private adapt(intervalMs: number) {
    const b = this.bench;
    if (b.on) { b.n++; b.sum += intervalMs; b.work += this.workMs; if (intervalMs > T60 * 1.5) b.slow++; }
    // the overlay's numbers come from every drawn frame, governor on or off (Adaptive off, Retro, the check)
    if (intervalMs > 0) this.gov.record(intervalMs, this.workMs);
    // what the display has shown, kept on this device when the governor learns more (rarely: a faster mean, a cap)
    const d = this.display, g = this.gov;
    if ((g.minMean < 1000 && (!d.minMs || g.minMean < d.minMs - 0.5)) || g.capOk !== d.capMs) { d.minMs = Math.min(d.minMs || 1e9, g.minMean); d.capMs = g.capOk; saveDisplay(d); }
    if (!this.govFeed || !this.govOn() || this.paused || document.hidden || this.foot || this.venueState) { this.gov.restart(0.25); return; }
    this.gov.tick(intervalMs, this.workMs);
    if (this.dev.phone && !g.probe && ++this.settleN >= 600) { this.settleN = 0; if (g.steady > 20) this.noteSettled(); }
  }
  // what the overlay and Settings show: the preset the player chose, "· auto" while the governor runs it
  govLabel(): string {
    const q = presetFor(this.settings);
    return q.label + (this.govOn() ? ' · auto' : '');
  }
  govDetail(): string {
    const g = this.gov;
    if (this.benchQ) return 'graphics check running';
    if (!this.govOn()) return retroOn(this.settings) ? 'Retro keeps its own fixed picture' : 'fixed: Adaptive quality is off';
    const start = this.startScale < 1 ? `starts at ${Math.round(this.startScale * 100)}% resolution (graphics check)` : 'full quality';
    const at = g.level === 0 ? start : `${g.level} of ${g.rungs.length} steps down (${g.rungs[g.level - 1].text})`;
    // a cap only once a probe confirmed it (here or on an earlier visit); while one runs, what the frames do
    const fr = g.probe ? `frames steady at ${Math.round(1000 / g.probe)} fps: checking for a display cap` : g.capMs > g.target ? `display capped at ${g.fps} fps` : `${g.fps} fps target`;
    return `${at} · ${fr}`;
  }
  // the overlay's numbers, all measured here (one object, refilled on each read)
  private perfOut = { fps: 0, low1: 0, frameMs: 0, workMs: 0, calls: 0, tris: 0, label: '', detail: '', last: '', lastAgo: -1, level: 0, levels: 0, target: 60, scale: 1, pixelRatio: 1, injectMs: 0 };
  get perf() {
    const g = this.gov, o = this.perfOut;
    const r1 = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
    o.fps = r1(g.fpsOver(60)); o.low1 = r1(g.low1());
    const last = g.ring[(g.head - 1 + g.ring.length) % g.ring.length];
    o.frameMs = Math.round(last * 10) / 10; o.workMs = Math.round(this.workMs * 10) / 10;
    o.calls = this.perfCalls; o.tris = this.perfTris; o.label = this.govLabel(); o.detail = this.govDetail();
    // the last action only while the governor runs (off, its clock stops and the line would go stale)
    const on = this.govOn();
    o.last = on ? g.last : ''; o.lastAgo = !on || g.lastAt < 0 ? -1 : Math.round(g.clock - g.lastAt);
    o.level = g.level; o.levels = g.rungs.length; o.target = g.fps; o.scale = this.govScale;
    o.pixelRatio = Math.round(this.renderer.getPixelRatio() * 100) / 100; o.injectMs = this.injectMs;
    return o;
  }
  // the effects as they stand now (for tests and the feedback report)
  get govState() {
    const L = this.live;
    return { level: this.gov.level, levels: this.gov.rungs.length, rungs: this.gov.rungs.map((r) => r.text), target: this.gov.fps, last: this.gov.last, actions: this.gov.actions,
      ao: !!this.gtao?.enabled, bloom: !!this.bloom?.enabled, msaa: this.composer?.renderTarget1.samples ?? 0, shadows: L.shadows, drawDistance: L.drawDistance, props: L.props,
      traffic: this.density, scale: this.govScale, floor: GOV_FLOOR[this.settings.quality], startScale: this.startScale, on: this.govOn(), label: this.govLabel() };
  }

  // The first-run graphics check (SMOOTH): about 5 s on the menu, behind its card. It draws the menu's own freeway drive
  // with each preset's effects and resolution in turn, costliest first (Ultra, Ultra at 75 %, High, High at 75 %,
  // Medium, Low), and stops at the first the device holds at 60 (the frames' mean within 10 % of 16.7 ms, at most a
  // tenth of them slow); if none does, the costliest that holds a steady 30. The world itself isn't rebuilt for it (its
  // draw distance and scenery are the menu's). It saves the pick on this device (settings.ts saveBench) and returns it;
  // the caller applies it unless the player chose a preset themselves. null: cancelled, or the tab went to the back.
  benchRunning() { return !!this.benchQ; }
  private benchCancel: { cancelled: boolean } | null = null;
  // end a running check now (the player picked a preset, or a run starts): its rounds stop, the player's preset is in
  // force from the next line on (the caller applies it). True if one was running
  private stopBench() {
    if (!this.benchQ) return false;
    if (this.benchCancel) this.benchCancel.cancelled = true;
    this.bench.on = false; this.benchQ = null; this.benchScale = 1;
    return true;
  }
  async benchmark(onStep?: (i: number, n: number, label: string) => void, cancel?: { cancelled: boolean }): Promise<BenchPick | null> {
    if (this.benchQ || !this.attract || this.ctxLost) return null;
    const rounds: [Quality, number][] = [['ultra', 1], ['ultra', 0.75], ['high', 1], ['high', 0.75], ['medium', 1], ['low', 1]];
    const out: BenchPick['rounds'] = [];
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    let pick: [Quality, number, 60 | 30] | null = null, aborted = false, stopped = false;
    const token = cancel ?? { cancelled: false };
    this.benchCancel = token;
    try {
      for (let i = 0; i < rounds.length; i++) {
        const [q, sc] = rounds[i];
        onStep?.(i, rounds.length, QUALITY[q].label + (sc < 1 ? ` at ${Math.round(sc * 100)}%` : ''));
        this.benchQ = q; this.benchScale = sc; this.applyQuality();
        await this.warmUp(null);                             // its programs and targets ready: the round measures frames, not compiles
        if (this.benchQ !== q) { aborted = stopped = true; break; }   // ended from outside (stopBench): the player's preset is back
        await wait(250);                                     // its buffers settle
        const b = this.bench; b.n = 0; b.sum = 0; b.slow = 0; b.work = 0; b.on = true;
        await wait(650);
        b.on = false;
        if (this.benchQ !== q) { aborted = stopped = true; break; }
        if (token.cancelled || document.hidden || !this.attract || this.ctxLost) { aborted = true; break; }
        const ms = b.n ? b.sum / b.n : 999;
        out.push({ quality: q, scale: sc, ms: Math.round(ms * 10) / 10, work: b.n ? Math.round((b.work / b.n) * 10) / 10 : 0, slow: b.n ? Math.round((b.slow / b.n) * 100) / 100 : 1 });
        if (b.n >= 3 && ms <= T60 * GOV_STEP.over && b.slow / b.n <= 0.1) { pick = [q, sc, 60]; break; }
      }
    } finally {
      this.bench.on = false; this.benchQ = null; this.benchScale = 1;
      if (this.benchCancel === token) this.benchCancel = null;
    }
    if (stopped) return null;                                // whoever stopped it has the player's preset in force
    if (aborted) { this.applyQuality(); if (this.attract) void this.warmUp(null); return null; }
    this.seedDisplay();                                      // a round faster than a cap's interval rules that cap out
    // every round at a display/browser cap (30, 40 or 50 fps) with light work: the cap, not the device, set the
    // frames, so the check can't tell. Inconclusive: the player's preset stays, no start scale, never a 30 lock
    if (!pick && out.length && out.every((r) => (r.work ?? 0) < r.ms * GOV_STEP.capLight && capPeriod(r.ms) > 0)) {
      const res: BenchPick = { v: 1, quality: this.settings.quality, scale: 1, target: 60, inconclusive: true, cap: Math.round(1000 / capPeriod(out[0].ms)), at: new Date().toISOString(), rounds: out };
      saveBench(res); this.benchPick = res;
      this.applyQuality();
      void this.warmUp(null);
      return res;
    }
    if (!pick) {
      const ok = out.find((r) => r.ms <= T30 * GOV_STEP.over);
      pick = ok ? [ok.quality, ok.scale, 30] : ['low', 1, 30];
    }
    const res: BenchPick = { v: 1, quality: pick[0], scale: pick[1], target: pick[2], at: new Date().toISOString(), rounds: out };
    saveBench(res); this.benchPick = res;
    this.applyQuality();                                     // the player's preset back, with the pick's start if it is this one
    void this.warmUp(null);                                  // and ready before a run starts on it
    return res;
  }
  // the player skipped the check: it doesn't ask again on this device (Settings runs it)
  skipBenchmark() {
    const res: BenchPick = { v: 1, quality: this.settings.quality, scale: 1, target: 60, skipped: true, at: new Date().toISOString(), rounds: [] };
    saveBench(res); this.benchPick = res;
  }
  get benchSaved() { return this.benchPick; }
  // RS1: the Retro style (src/game/render/style.ts) on Low while Settings.style says so: attached with the tier, its
  // materials, sky and pass all undone when it goes. The road chunks and terrain tiles are styled as they're built.
  // Low has no composer (post is off), so the frame takes the style's own pass in place of renderer.render (draw), and
  // the sky camera's corner takes its rectangle version (drawSky).
  private style: RetroStyle | null = null;
  // (off while the graphics check runs: its rounds measure the standard presets, and a new player's Retro Low comes back
  // when it ends)
  private applyStyle() {
    const on = retroOn(this.settings) && !this.benchQ, roots = this.roads ? [this.roads.group, this.terrain.group, this.programs.group] : [];
    if (!on && this.style) { this.style.detach(); this.style = null; }
    if (on && !this.style) { this.style = new RetroStyle(this.renderer, GAME_RETRO); this.style.attach(this.scene, roots); }
    this.style?.watch(roots);
  }

  // Fit the drawing buffer to the stage. setPixelRatio and setSize reassign canvas.width and height, which clears the
  // buffer even at the same values, so nothing is touched when the size, the pixel ratio and the canvas already agree:
  // the ResizeObserver runs after the frame's render, and a buffer cleared there was presented as a blank frame (once per
  // turn of an iPhone, every frame of a window or viewer-panel drag). Returns whether it changed (and so cleared) it.
  private applied = { w: 0, h: 0, pr: 0 };
  private resize(force = false): boolean {
    // During the crossing both views keep their current size. Fit the new
    // viewport in the same frame as the first driving draw on return.
    if (!force && this.city && this.footHost) return false;
    const w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight;
    const q = this.preset(), dpr = window.devicePixelRatio || 1;
    // the preset's own pixel ratio on this screen (its floor: 0.5 as always, or the preset's own: Retro the screen's CSS
    // pixels, never more than the device has), then the governor's share of it, never under 0.5
    const lo = q.minPixelRatio !== undefined ? Math.min(q.minPixelRatio, dpr) : 0.5;
    const base = clamp(dpr * q.renderScale, lo, q.maxPixelRatio);
    const pr = this.govScale >= 1 ? base : Math.max(Math.min(lo, base), Math.round(base * this.govScale * 100) / 100);
    const cv = this.renderer.domElement, a = this.applied;
    if (!force && w === a.w && h === a.h && pr === a.pr && cv.width === Math.floor(w * pr) && cv.height === Math.floor(h * pr)) return false;
    a.w = w; a.h = h; a.pr = pr;
    if (this.renderer.getPixelRatio() !== pr) this.renderer.setPixelRatio(pr);   // it calls setSize too: one reallocation, not two
    this.renderer.setSize(w, h, false);
    // (setPixelRatio would size every pass once at the old size first; set with the size, each target is made once)
    if (this.composer) { (this.composer as unknown as { _pixelRatio: number })._pixelRatio = pr; this.composer.setSize(w, h); }
    if (this.grade) this.grade.resolution.value.set(w * pr, h * pr);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    return true;
  }
  private onResize = () => { this.resize(); };
  // the stage's ResizeObserver: its callbacks run after the frame's render and before the paint, so a buffer it resized
  // (and cleared) is drawn again at once, from the state the frame left, or that empty buffer is what the screen shows
  private onStageResize = () => {
    if (this.resize() && this.raf && !this.ctxLost) this.draw(performance.now(), 0);
  };
  private onVisibility = () => { if (document.hidden) { this.drops.settle(); this.loop.save(); this.holdScores(); if (this.foot && !this.testRide) this.progress.save(); } if (document.hidden && !this.attract && !this.foot) this.setPaused(true); };

  // ----------------------------------------------------------------------------------------- a lost WebGL context
  // iOS drops a page's WebGL context when the app goes to the background or memory runs short, and the browser hands
  // back a new, empty one later; the loss can come again. three re-creates its own state on the restore (programs,
  // buffers, and textures with a source to upload again), but whatever was only ever drawn on the GPU is gone: the
  // environment map (PMREM) that lights and reflects every lit material, so the cabin drew pure black and stayed so.
  // This is the one restore path: everything the game draws into a GPU-only target is rebuilt here, in order, and other
  // parts register their own rebuilds with onContextRestored (they run last, after the scene's own).
  private restorers = new Set<(n: number) => void>();
  /** how many times the context has been restored this session (for tests) */
  contextRestores = 0;
  /**
   * Run `fn` each time a lost WebGL context comes back, after the game has rebuilt its own GPU resources (the
   * environment map, the composer and its targets, the shadow maps; scene.environment is already the new map). For a
   * part that draws its own textures or targets on the GPU (a procedural texture rendered by a shader, a reflection
   * probe): rebuild them in `fn`. Textures with a CPU source (canvas, ImageData, data arrays) come back by themselves.
   * `fn` gets the restore's number (1 for the first). Returns a function that unregisters it; call that on dispose.
   */
  onContextRestored(fn: (n: number) => void): () => void {
    this.restorers.add(fn);
    return () => { this.restorers.delete(fn); };
  }
  // A loss is never answered with a reload (the page keeps its state: the drive waits, paused, under "Graphics reset")
  // unless the context is not back after GFX_WAIT_MS: then the card's one button reloads the page.
  // On a phone on High or Ultra, or anywhere in the middle of a warm-up (a preset switch), a loss is most likely the
  // memory running out, so the game comes back on Retro Low (graphicsPatch('retro'), set as Settings does, so it is
  // saved and the next boot starts there too) and says so; the player can pick Ultra again, and gets its lighter
  // version on this phone from then on (render/budget.ts leanUltra). Elsewhere (the app went to the background, a
  // desktop driver reset) it comes back as it was.
  // The menu stays the menu and an end card stays an end card: only a drive is paused, and only a drive is resumed.
  lossNote = '';
  /** how many times the context has been lost this session */
  losses = 0;
  private gfx: Graphics3D = 'ok';
  get context3D(): Graphics3D { return this.gfx; }
  private gfxTimer = 0;
  private gfxWaits: (() => void)[] = [];
  private tellGraphics(g: Graphics3D) { this.gfx = g; this.publish(); this.ev.graphics(g, this.lossNote); }
  // (or gone with its event still on the way: a frame drawn then would only throw inside three)
  private gpuGone() { return this.ctxLost || this.renderer.getContext().isContextLost(); }
  private graphicsBack(): Promise<void> { return this.ctxLost ? new Promise((res) => this.gfxWaits.push(res)) : Promise.resolve(); }
  private watchGraphics() {
    clearTimeout(this.gfxTimer);
    this.gfxTimer = window.setTimeout(() => {
      if (!this.ctxLost) return;
      if (document.hidden) this.watchGraphics(); else this.tellGraphics('stuck');   // (a hidden page gets it back when it shows)
    }, GFX_WAIT_MS);
  }
  /** the card's button: the player has read it. A drive goes on; the menu, an end card and a walk stay as they are.
   *  False while the context is still lost (nothing could be drawn). */
  resumeGraphics(): boolean {
    if (this.ctxLost) return false;
    this.lossNote = '';
    this.tellGraphics('ok');
    if (!this.attract && !this.starting) this.setPaused(false);
    this.publish();
    return true;
  }
  private onContextLost = (e: Event) => {
    e.preventDefault();                                         // or the browser never offers it back
    if (this.ctxLost) return;
    this.deviceRun?.stop('Graphics context lost');
    this.ctxLost = true; this.losses++;
    fullModelLost(this.dev); this.programs.release(true);
    const answered = this.gfx === 'ok';                         // (lost again before the last one was read: its note stays)
    this.gfx = 'lost';
    this.dropStill();
    if (!this.over && !this.onFoot) this.setPaused(true);       // (nothing moves while it is lost, so the rest need no pause)
    const q = this.preset();
    if (answered) this.lossNote = '';
    if (q.post && !this.benchQ && !this.retroDown && !document.hidden && (this.dev.phone || this.warming > 0)) {   // (hidden: the app went to the background, not memory)
      const trying = tryRunning(), again = !trying && ultraAllowed();
      if (this.dev.phone) markLean();
      this.lossNote = `${q.label} needed more graphics memory than this ${this.dev.phone ? 'phone' : 'device'} gave it, so ${trying ? 'your free Ultra try ends here and ' : ''}the game comes back on Retro Low.${again ? ` You can pick Ultra again in Settings${this.dev.phone ? '; it will run a lighter version' : ''}.` : ' Nothing was charged.'}`;
      this.riskArmed = false; this.riskAt = 0; clearGpuRisk();
      this.retroDown = true;
      if (this.dev.phone || trying) noteCrash();                  // (remembered: this device isn't offered the add-on)
      // (the world is rebuilt for Retro Low now, while nothing can be drawn; the restore then makes Retro's targets only)
      try { if (this.ev.settings) this.ev.settings(graphicsPatch('retro')); else this.updateSettings({ ...this.settings, ...graphicsPatch('retro') }); } catch (err) { console.warn('step down', err); }
      this.retroDown = false;
    }
    this.tellGraphics('lost');
    this.watchGraphics();
  };
  private retroDown = false;
  private onContextRestore = () => {
    if (!this.ctxLost) return;                                  // one restore per loss
    this.ctxLost = false; clearTimeout(this.gfxTimer); wiped.n++;
    const n = ++this.contextRestores;
    let ok = true;
    try { this.restoreGpu(); } catch (e) { ok = false; console.warn('context restore', e); }
    // (lost again while it was being rebuilt: that loss's own event follows)
    if (!ok && !this.renderer.getContext().isContextLost()) {
      // once more from a clean slate; a second failure leaves nothing to draw with: the card offers the reload
      try { this.restoreGpu(); ok = true; } catch (e) { console.warn('context restore, again', e); }
      if (!ok) { this.ctxLost = true; this.tellGraphics('stuck'); return; }
    }
    for (const fn of [...this.restorers]) { try { fn(n); } catch (e) { console.warn('context restore hook', e); } }
    void this.skyBack();
    this.tellGraphics(this.lossNote ? 'back' : 'ok');
    for (const res of this.gfxWaits.splice(0)) res();
  };
  // (the Ultra leap) the film sky's clouds went with the context. They are made again a few slices at a time before the
  // first frame shows, as behind the loading screen: at one slice a drawn frame the sky came back bare and filled in.
  private async skyBack() {
    if (!this.attract) this.car.armsReady();
    if (this.attract) this.underStale = true;                              // (what the menu makes ahead went too)
    else if (!this.driveParked && this.roads) try { this.near(); this.wholeScene(); this.ahead(); } catch (e) { console.warn('context restore, the programs', e); }
    if (!this.preset().post || this.style || this.driveParked) return;     // (parked for a walk: the way back does it)
    const seen = this.losses, stop = () => this.losses !== seen || this.gpuGone();
    this.warming++;
    try {
      await this.env.warmSky(() => new Promise<void>((res) => setTimeout(res, 0)), stop);
      if (!stop()) this.env.flushEnv(true);
    } catch (e) { console.warn('context restore, the sky', e); }
    finally { this.warming--; this.lastDrawn = 0; this.last = performance.now(); }
  }
  private restoreGpu() {
    // A frame drawn between the loss and its event throws inside three and leaves the renderer aimed at a target of the
    // old context (seen: the shadow map). Retro's pass puts back the target it found and drew there: a black screen.
    this.renderer.setRenderTarget(null);
    (this.gtao as unknown as { restoreVisibility?(): void } | null)?.restoreVisibility?.();   // (likewise what a cut-short ambient occlusion pass had hidden)
    // the environment map, drawn again now; any material holding the old map as its own envMap takes the new one
    const { from, to } = this.env.restore();
    // every texture with a CPU source (canvas, ImageData, data) uploaded again: three would on first use anyway, as its
    // record of them went with the old context; marking them keeps that true even for one three still thinks is current
    const seen = new Set<THREE.Texture>();
    this.scene.traverse((o) => {
      const mats = (o as THREE.Mesh).material;
      if (!mats) return;
      for (const m of Array.isArray(mats) ? mats : [mats]) {
        const mm = m as THREE.Material & { envMap?: THREE.Texture | null };
        if (from && mm.envMap === from) { mm.envMap = to; mm.needsUpdate = true; }
        for (const v of Object.values(m)) {
          if (!(v instanceof THREE.Texture) || seen.has(v)) continue;
          seen.add(v);
          const t = v as THREE.Texture & { isRenderTargetTexture?: boolean; isDepthTexture?: boolean; isFramebufferTexture?: boolean };
          if (t.isRenderTargetTexture || t.isDepthTexture || t.isFramebufferTexture || t === to) continue;
          const img = t.image as { width?: number; data?: unknown } | null;
          if (img && (img.data || (img.width ?? 0) > 0)) t.needsUpdate = true;
        }
        if ((m as THREE.ShaderMaterial).uniforms) {
          for (const u of Object.values((m as THREE.ShaderMaterial).uniforms)) if (from && u && u.value === from) u.value = to;
        }
      }
    });
    // the sun's shadow map, made and drawn again on the next frame
    this.env.restoreShadows();
    this.renderer.shadowMap.needsUpdate = true;
    // the composer and its targets made again at the current size, the Retro pass kept. What went with the old context
    // is dropped, not disposed, here and below: three's dispose would send its stale handles to the new context
    this.disposeComposer(true);
    this.probe.dispose(true);              // the probe's targets went with the context too: made and drawn again by its next steps
    this.applyQuality();
    // the garage's reveal stage, if one is open: its own environment map was GPU-only too
    const r = this.rv;
    if (r?.stage) { r.stage = null; r.compiled = false; r.fade = 0; this.buildRevealStage(); r.dirty = true; }
    // (its canvas keeps the picture it had until the rebuilt stage draws a real frame: renderReveal; the stills are 2D
    // canvases and survive, and a still being built goes back to the head of the queue, built again)
    if (this.stillJob) { this.stillQueue.unshift(this.stillJob.show); this.stillJob = null; }
    this.stillRetryAt = 0;
    // the sky camera's corner: copied again on the next frame
    this.skyAt = -1e9;
  }

  // ----------------------------------------------------------------------------------------- input actions
  private actions() {
    if (!this.phys.auto && !this.attract && !this.paused && this.time >= this.manualUntil) this.phys.auto = true;   // the hold ran out
    for (const a of this.input.takeActions()) {
      if (a === 'pause') { if (!this.attract && !this.over) this.setPaused(!this.paused); continue; }
      if (this.paused || this.attract) continue;
      if (a === 'camera') this.setCam(CAMS[(CAMS.indexOf(this.cam) + 1) % CAMS.length]);
      if (a === 'reset') this.resetCar();
      if (a === 'hud') { this.hudOn = !this.hudOn; this.ev.hudToggle(this.hudOn); }
      if (a === 'corner') this.cycleCorner();
      if (a === 'ability') this.useAbility();
      if (a === 'splash') this.splashTap();
      if (a === 'hop') this.thrustHop();
      if (a === 'radio') this.cycleRadio();
      if (a === 'shiftUp' || a === 'shiftDown') {
        // the gearbox is automatic (owner, 2026-11-22); a shift is a manual hold of MANUAL_HOLD_S, which every further shift
        // renews, and then automatic takes back over
        this.holdManual();
        const dir = a === 'shiftUp' ? 1 : -1;
        if (this.phys.shift(dir)) { this.car.flickPaddle(dir); this.audio.shift(); }
      }
    }
  }
  /** the N key: map, sky camera, off (a tap on the window never turns it off: App.tsx) */
  cycleCorner() {
    const order: Settings['corner'][] = ['map', 'sky', 'off'];
    this.setCorner(order[(order.indexOf(this.settings.corner) + 1) % order.length]);
  }
  setCorner(corner: Settings['corner']) {
    this.settings = { ...this.settings, corner };
    this.ev.corner(corner);
  }
  setCam(c: CamMode, quiet = false) {
    if (c === this.cam || (this.tag && !quiet)) return;   // (a round is first person throughout: Cops & Robbers)
    const out = (m: CamMode) => m === 'chase' || m === 'cinematic', was = this.cam;
    this.camFrom.p.copy(this.camera.position); this.camFrom.q.copy(this.camera.quaternion);
    this.camBlend = 0; this.cam = c;
    this.input.freeLook = c === 'free';
    if (c === 'chase') this.chasePos.copy(this.camera.position);
    // (2026-12-27) between the seat, the hood and the views from outside it is a clean cut: a straight way there went in through
    // the car's back, with its outside already taken away for the seat and the Founder's flames drawn for eyes that were not there yet
    if (!quiet && !this.photo && !(out(was) && out(c))) {
      const r = this.car.root.position, h = this.phys.psi;
      this.camBlend = 1; this.camCut = true; this.glideFrom = null; this.chaseHome = null;
      if (out(c)) { this.chaseFwd.set(Math.sin(h), 0, Math.cos(h)); this.chasePos.set(r.x, r.y + 2.7, r.z); }      // (behind the car as it goes now: neither was kept up from the seat)
    } else
    // (on the ribbon the car leaves a fixed point behind at 400 mph and turns over: the change is a glide kept with the car. With reduced motion the view stays where it is)
    if (this.loop.riding) { if (REDUCED_MOTION) this.camBlend = 1; else this.glide(); }
    if (!quiet) this.ev.toast(CAM_LABEL[c], 'info');
  }
  cycleCam() { this.setCam(CAMS[(CAMS.indexOf(this.cam) + 1) % CAMS.length]); }
  // a manual hold: automatic steps aside for MANUAL_HOLD_S (every shift renews it), then takes back over (actions())
  holdManual() {
    if (this.attract || this.paused) return;
    if (this.phys.auto) { this.phys.auto = false; this.ev.toast('Manual for a moment · automatic takes over', 'info'); }
    this.manualUntil = this.time + MANUAL_HOLD_S;
  }
  pushAction(a: Parameters<Input['push']>[0]) { this.input.push(a); }
  setMapCanvas(c: HTMLCanvasElement | null) { this.mapCanvas = c; }

  private resetCar() {
    this.exitActivity();
    const p = this.path, s = clamp(this.phys.s + 5, 2, p.len - 2), lane = p.laneOf(clamp(this.phys.d, p.edgeL, p.edgeR));
    const at = p.at(s, p.laneCenter(lane));
    this.traffic.clearAround(at.x, at.z);
    this.placeCar(p, s, lane, 0);
    this.ev.toast('Back on the road', 'info');
  }

  private view(): PlayerView {
    const p = this.phys, path = this.path, h = path.heading(clamp(p.s, 0, path.len));
    let rel = p.psi - h; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const sf = Math.sin(p.psi), cf = Math.cos(p.psi);
    return {
      path, s: p.s, d: p.d, v: p.vx * Math.cos(rel) - p.vy * Math.sin(rel), vd: -p.vx * Math.sin(rel) - p.vy * Math.cos(rel), rel,
      len: SPEC.halfL * 2, wid: SPEC.halfW * 2, x: p.x, z: p.z, y: p.y, psi: p.psi, wx: sf * p.vx + cf * p.vy, wz: cf * p.vx - sf * p.vy,
      px: p.px, pz: p.pz, ppsi: p.ppsi, altitude: p.altitude,
    };
  }

  // ----------------------------------------------------------------------------------------- which road you're on
  private trackPath() {
    const p = this.phys, cur = this.path;
    const onCur = p.s >= -0.5 && p.s <= cur.len + 0.5 && p.d >= cur.paveL - 0.8 && p.d <= cur.paveR + 0.8;
    const inLanes = onCur && p.d >= cur.edgeL - 0.3 && p.d <= cur.edgeR + 0.3;
    if (inLanes && (this.steps & 3) !== 0) return;
    const hits = this.net.surfaces(p.x, p.z, p.y, 0.8, this.cands);
    const score = (h: Hit) => {
      const path = h.path;
      let rel = p.psi - path.heading(clamp(h.s, 0, path.len)); rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const lanes = h.d >= path.edgeL - 0.3 && h.d <= path.edgeR + 0.3 ? 2 : 0;
      return lanes + Math.cos(rel) * 2 + (path === cur ? 1.2 : 0) + (this.route[0]?.to === path ? 0.8 : 0);
    };
    let best: Hit | null = null, bestScore = -1e9;
    for (const h of hits) { const sc = score(h); if (sc > bestScore) { best = h; bestScore = sc; } }
    if (!best || best.path === cur) return;
    this.enterPath(best.path, best.s, best.d);
  }
  private enterPath(path: Path, s: number, d: number) {
    this.path = path; this.phys.s = s; this.phys.d = d;
    this.switches++;
    this.followRoute(path, s);
    if (path.main) {
      this.visited.add(path.label);
      if (path !== this.lastMain && !this.attract) {
        this.ev.toast(path.label + (path.name ? ' · ' + path.name : ''), 'info');
        const crossed = this.lastMain && this.lastMain.route !== path.route ? 1 : 0;
        if (!this.deviceRun && !this.unpaid) this.earned(this.profile.add({ freeway: path.label, interchange: crossed }));
      }
      this.lastMain = path;
    }
  }
  // keep the navigator on track on the road you're now on: tick off the hand-off you just made, plan again if you've
  // left the route (if there's no way from this road, a ramp you've spun onto backwards say, keep the destination and
  // try again at the next road), or arrive
  private followRoute(path: Path, s: number) {
    if (this.route.length && this.route[0].to === path) this.route.shift();
    else if (this.routeTarget && path !== this.routeTarget && !this.route.some((j) => j.to === path)) {
      const r = this.net.route(path, Math.max(0, s), this.routeTarget);
      this.route = r ?? [];
      if (r && !this.attract) this.ev.toast('Rerouting', 'info');
    }
    if (this.routeTarget === path && this.routeVenue) this.route = [];   // a venue's ramp: on down it to the street
    else if (this.routeTarget === path) {
      this.route = []; this.routeTarget = null;
      // Auto-drive hands back on arrival, in the same toast
      if (!this.attract) this.ev.toast(`You made it: ${path.label}` + (this.autoDrive ? '. Auto-drive off: you have control' : ''), 'good');
      // its pedal lifts as it hands back (the driver's own input sets it from the next frame; a fast-forward with no
      // input of its own would otherwise hold the autopilot's last throttle)
      if (this.autoDrive) this.input.c.throttle = 0;
      this.autoDrive = false; this.navNow();                                 // the button and the AUTO tag go at once
    }
  }

  // the end of the road: turn around (a freeway that just stops) or rejoin from the street (an off-ramp)
  private rejoin() {
    const p = this.phys, cur = this.path;
    // (Pursuit) no floor while getting back up to speed (FLOOR_ROAD_END_S)
    if (this.pur.on) { this.pur.free = Math.max(this.pur.free, FLOOR_ROAD_END_S); this.pur.under = 0; }
    if (cur.main) {
      const other = this.net.mains.find((m) => m.route === cur.route && m !== cur)!;
      const pr = other.project(p.x, p.z, other.len - p.s);
      const s = clamp(pr.s + 25, 5, other.len - 5);
      this.placeCar(other, s, 1, Math.min(Math.abs(p.vx), 25));
      this.ev.toast(`End of the freeway. Turned around: ${other.label}`, 'info');
      return;
    }
    // an on-ramp starting near here (from the same street), preferably back the way you were going
    let best: Path | null = null, bestScore = 1e9;
    for (const q of this.net.paths) {
      if (q.main || q.prev || q.inc.length) continue;
      const dist = Math.hypot(q.xs[0] - p.x, q.zs[0] - p.z);
      if (dist > 700) continue;
      const lead = this.net.leadsTo(q);
      if (!lead) continue;
      const sc = dist + (this.lastMain && lead === this.lastMain.label ? 0 : 400);
      if (sc < bestScore) { bestScore = sc; best = q; }
    }
    if (best) {
      this.placeCar(best, 4, 0, 12);
      this.ev.toast(`Back on: ${this.net.leadsTo(best)}`, 'info');
      return;
    }
    const m = this.lastMain ?? this.net.mains[0], pr = m.project(p.x, p.z, p.s);
    this.placeCar(m, clamp(pr.s, 5, m.len - 5), 1, 15);
    this.ev.toast(`Back on ${m.label}`, 'info');
  }

  // ----------------------------------------------------------------------------------------- autopilot
  // the menu's demo driver and the test driver: picks the clearest lane, checks the mirror, brakes by closing speed,
  // slows for curves, and follows the route through interchanges (pure pursuit on whichever road it's taking)
  private apLane = 1;
  private autopilot(c: Controls, cruise = 31, gas = 0) {
    c.noLine = true;                                              // its own steering: no line assist on top (Physics LINE)
    const p = this.phys, path = this.path, v = Math.max(3, p.vx);
    const lanes = path.lanes;
    // a car counts as in lane l when it is there, or is signalling and moving into it (t.to while its change runs)
    const inLane = (t: TrafficCar, l: number, tol: number) => Math.abs(t.d - path.laneCenter(l)) <= tol || (t.t >= 0 && t.to === l);
    const ahead = (l: number) => {
      let g = 1e9, sp = 0;
      for (const t of this.traffic.cars) {
        if (t.path !== path || !inLane(t, l, 2.3) || t.s < p.s - 2) continue;
        const d = t.s - p.s - this.traffic.classes[t.cls].len / 2 - SPEC.halfL; if (d < g) { g = d; sp = t.v; }
      }
      if (l === 0) for (const w of this.chase.wall.list) if (w.live && w.path === path && w.s + CHASE.swat.long > p.s - 5) { const d = Math.max(0, w.s - p.s - SPEC.halfL); if (d < g) { g = d; sp = -1; } }
      return { g, v: sp };
    };
    const clear = (l: number) => this.traffic.cars.every((t) => t.path !== path || !inLane(t, l, 2.6) || t.s < p.s - 25 || t.s > p.s + 30);
    // where the route wants you
    const next = this.route[0];
    let want = -1;
    const side = next ? this.sideOf(path, next) : 'R';
    if (next && next.kind === 'diverge' && next.s - p.s < 1600) want = side === 'R' ? lanes - 1 : 0;
    if (want === 0 && ahead(0).v < 0) want = 1;                   // (round a SWAT wall first)
    this.apLane = clamp(this.apLane, 0, lanes - 1);
    const cur = this.apLane, here = ahead(cur);
    const settled = Math.abs(p.d - path.laneCenter(cur)) < 0.6;
    if (want >= 0 && settled && want !== cur) { const step = cur + Math.sign(want - cur); if (clear(step)) this.apLane = step; }
    else if (settled && want < 0 && here.g < Math.max(90, p.vx * 3)) {
      let best = cur, bestG = here.g + 40;
      for (const l of [cur - 1, cur + 1]) { if (l < 0 || l >= lanes) continue; const a2 = ahead(l); if (a2.g > bestG && clear(l)) { best = l; bestG = a2.g; } }
      this.apLane = best;
    }
    // pure pursuit: a point `look` metres ahead on the road we mean to be on (carrying on into the route's next road)
    const look = clamp(6 + v * 0.75, 9, 70);
    const aim = (q: Path, s: number, off: number) => {
      let ts = s + look, tq = q;
      if (ts > tq.len) {
        const on = this.route.find((j) => j.to !== tq && j.s >= tq.len - 1 && tq.out.includes(j)) ?? null;
        const nq = on ? on.to : tq.next;
        if (nq) { ts = (on ? on.toS : 0) + (ts - tq.len); tq = nq; off = tq.main ? off : 0; }
      }
      return tq.at(clamp(ts, 0, tq.len), tq === q ? off : (tq.main ? tq.laneCenter(Math.min(1, tq.lanes - 1)) : 0));
    };
    let tgt = aim(path, p.s, path.laneCenter(this.apLane));
    let follow = path, fs = p.s;
    if (next) {
      const dist = next.s - p.s, q = next.to;
      const qs = q.project(p.x, p.z, Math.max(0, next.toS + (p.s - next.s))).s;
      if (next.kind === 'diverge' && dist < 160 && dist > -700) {
        // OSM ramps leave from the middle of the carriageway: only steer for the ramp once it's further out than our lane
        const r = aim(q, qs, 0), pr = path.project(r.x, r.z, p.s + look);
        const lane = path.laneCenter(side === 'R' ? lanes - 1 : 0);
        if (side === 'R' ? pr.d > lane - 0.3 : pr.d < lane + 0.3) { tgt = r; follow = q; fs = qs; }
      } else if (next.kind === 'merge' && dist < 120 + v * 2) {
        // joining a freeway: line up with its outside lane on the side we're coming in from
        const into = this.sideOfMerge(path, next);
        tgt = aim(q, qs, q.laneCenter(into === 'R' ? q.lanes - 1 : 0)); follow = q; fs = qs;
      } else if (next.kind === 'continue' && dist < look) { follow = q; fs = qs; tgt = aim(q, qs, q.main ? q.laneCenter(Math.min(1, q.lanes - 1)) : 0); }
    }
    const dx = tgt.x - p.x, dz = tgt.z - p.z;
    const fwd = dx * Math.sin(p.psi) + dz * Math.cos(p.psi), left = dx * Math.cos(p.psi) - dz * Math.sin(p.psi);
    const alpha = Math.atan2(left, Math.max(0.1, fwd)), Ld = Math.hypot(dx, dz);
    // pure pursuit's arc, plus yaw-rate damping so lane changes at speed don't wag
    const kappa = (2 * Math.sin(alpha)) / Math.max(1, Ld), Lw = SPEC.a + SPEC.b;
    const deltaLeft = Math.atan(Lw * kappa) + 0.55 * (kappa * v - p.r) * (Lw / v);
    c.steer = clamp(-deltaLeft / this.phys.maxDelta(), -1, 1);
    // speed: traffic ahead, and the sharpest curve in the next stretch
    let kmax = 0;
    for (let s2 = 0; s2 < 40 + v * 3; s2 += 6) {
      let q = follow, ss = fs + s2;
      if (ss > q.len && q.next) { ss -= q.len; q = q.next; }
      kmax = Math.max(kmax, Math.abs(q.sample(clamp(ss, 0, q.len)).k));
    }
    // The return lane is already guiding this turn. Keep traffic braking
    // but avoid fighting the guide or braking twice for its first corner.
    if(path instanceof FreewayReturn) c.steer=0;
    const curve = path instanceof FreewayReturn ? (path.source.main?22:15) : Math.sqrt(7.5 / Math.max(kmax, 1e-5));
    // the driver's gas under Auto-drive (one step a call, DT): held, the cruise follows the car up as it speeds; let go,
    // it comes back down at 1.2 m/s² (about a coast at freeway speed, so no stab of brake). Traffic and curves still rule
    const push = this.autoDrive && !this.attract;
    if (push) this.apPush = gas > 0.05 ? Math.max(this.apPush, p.vx, cruise) : Math.max(cruise, this.apPush - 1.2 * DT);
    // Ease down before handing the wheel back. A sharp turn can follow
    // the seam by only 30 m, so a freeway cruise here would overshoot it.
    const exit=push && this.routeVenue && path===this.routeTarget && ANAHEIM_EXITS[path.id];
    const approach=exit ? Math.sqrt(49+5*Math.max(0,Math.min(path.end,exit[2])-30-p.s)) : Infinity;
    const target = Math.min(push ? Math.max(cruise, this.apPush) : cruise, curve, approach);
    const lead = ahead(this.apLane), closing = Math.max(0, p.vx - lead.v);
    const safe = 10 + p.vx * 0.5 + (closing * closing) / 14;
    const tooFast = p.vx > target + 1.5;
    c.throttle = p.vx < target && lead.g > safe ? 0.85 : 0.04;
    if (push && gas > 0.05 && lead.g > safe && p.vx < curve && p.vx < approach) c.throttle = Math.max(c.throttle, gas);
    // in a slide, lift as a driver does: from 1.4° of body slip, down to 5 % by 3.4°. In Simulation the traction control
    // only catches a spin, so 0.85 throttle out of a slow-down could step a torquey car's tail out and walk it across a
    // lane (the OC Hypercar's race tune into a box truck, hypercar M4); the arcade profiles rarely pass 1°
    c.throttle *= 1 - 0.95 * smoothstep(0.025, 0.06, Math.abs(Math.atan2(p.vy, Math.max(1, p.vx))));
    c.brake = lead.g < safe * 0.75 ? clamp((safe * 0.75 - lead.g) / 15 + 0.2, 0.2, 1) : tooFast ? clamp((p.vx - target) / 12, 0.1, 0.7) : 0;
    c.handbrake = false;
  }
  // which side of the freeway a ramp comes in on (seen from the freeway)
  private sideOfMerge(ramp: Path, j: Junction): 'L' | 'R' {
    const m = j.to, b = ramp.at(Math.max(0, ramp.len - 120), 0);
    return m.project(b.x, b.z, Math.max(0, j.toS - 120)).d >= 0 ? 'R' : 'L';
  }
  // which side a ramp leaves on, judged against the curving road (not the tangent at the split)
  private sideOf(path: Path, j: Junction): 'L' | 'R' {
    const b = j.to.at(Math.min(j.to.len, j.toS + 150), 0);
    return path.project(b.x, b.z, j.s + 150).d >= 0 ? 'R' : 'L';
  }


  // ----------------------------------------------------------------------------------------- the loop
  // Only a single player camera uses these city traffic instances. Pursuit
  // has a separate rear view, and Ultra uses the cars for reflection detail.
  private get trafficCamera() {
    return (this.city || this.traffic.rampView) && this.mode==='free' && this.settings.quality==='high' && !this.benchQ && !this.photo
      ? this.camera : undefined;
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    if (this.bar) { this.lastDrawn = 0; return; }                  // (Run the bar covers the menu)
    this.publish();
    if (this.warming > 0 || this.swaps > 0) return;                // the warm-up draws its own hidden frames behind the loading screen, or under a held still
    // a steady 30 where the governor aims at it: every other display frame at 60 Hz (rendering only ever on rAF)
    if (!this.crossing && this.gov.target === T30 && this.govOn() && now - this.lastDrawn < T30 - 4) return;
    const t0 = performance.now();
    const interval = this.lastDrawn > 0 ? now - this.lastDrawn : 0; this.lastDrawn = now;
    this.frames++;
    if (this.gpuGone()) {
      // (nothing can be drawn, but a step out of or into the car goes on, or the player is left between the two with no button)
      if (this.crossing?.active) { this.crossing.drive(this.camera, interval / 1000); this.crossing.drove(now); }   // (drove: the walk waits for the drive's last frame)
      return;
    }
    if (this.crossing?.stands(now)) return;
    this.riskTick();
    this.tryTick(interval);
    if (this.swaps > 0) return;                                    // (the try ended on this frame: Retro Low is on its way)
    this.reloadAway();
    let dt = (now - this.last) / 1000; this.last = now;
    if (!(dt > 0)) dt = 1 / 60;
    dt = Math.min(dt, 0.1);
    this.fpsN++; this.fpsT += dt;
    if (this.fpsT >= 0.5) { this.fps = Math.round(this.fpsN / this.fpsT); this.fpsN = 0; this.fpsT = 0; }
    if (this.measuring && this.deviceRun) {
      this.deviceRun.frame(interval, this.perfCalls, this.traffic.cars.length, this.renderer.getPixelRatio(), this.distance);
      if (this.deviceRun.done) { this.hold(true); this.audio.suspend(); return; }
    }
    this.adapt(interval);
    if (this.deviceRun) {
      this.input.takeActions();
      this.input.clear();
    } else this.actions();
    if (VV_SHUT) alwaysNight(!!this.city && !this.attract && Math.hypot(this.phys.x + 6621, this.phys.z + 9343) < 420);
    if (!this.paused && !this.attract) runGameClock(now);          // (the one clock: gameClock.ts; on foot the walk's own frames run it)
    if (!this.paused && this.intro) { this.introStep(dt); this.time += dt; }
    else if (!this.paused && this.comicT > 0) { if ((this.comicT -= dt) <= 0) { this.endComic(); this.audio.chaseSound('flyover'); } this.input.update(dt, Math.abs(this.phys.vx)); }      // (Heat 6 begins: the drive stands still behind the comic page)
    else if (!this.paused && !(IOS_APP ? adHooks.run.hold : false)) {
      this.input.town = !!this.city;                               // (the pedal's slower travel on Anaheim's streets: input.ts)
      this.input.update(dt, Math.abs(this.phys.vx));
      if (this.attract) this.autopilot(this.input.c);
      else { this.takeOver(this.input.steerAsked, this.input.brakeAsked); this.drops.ask(this.input.steerWant, this.input.brakeAsked); }
      this.acc += dt;
      let steps = 0;
      // Auto-drive steers every step, as fastForward's autopilot does, so a slow frame doesn't leave it unsteered
      // (the app build: the step that put the continue card up is the last one)
      while (this.acc >= DT && steps < 12 && !(IOS_APP && adHooks.run.hold)) {
        if (this.deviceRun) this.autopilot(this.input.c, this.deviceRun.cruise);
        else if (this.autoDrive) this.autopilot(this.input.c, this.autoCruise, this.input.gasAsked);
        else this.drops.wheel(DT, this.input.c, this.phys, this.path, this.traffic, this.worldScale);
        this.simulate(DT); this.acc -= DT; steps++;
      }
      if (steps === 12) this.acc = 0;
      this.time += dt;
    }
    const alpha = this.paused ? 1 : this.acc / DT;
    this.stream(1);
    if (this.city && this.walkCode.size < 2 && !this.venueState && (this.venueAllowed || this.tagCanPark)) this.preloadWalk();
    this.walkAhead();
    this.car.rest(!!this.venueState, this.roadWet(), REDUCED_MOTION);
    this.car.update(this.paused ? 0 : dt, alpha, this.phys, this.input.c.brake > 0.05 && this.phys.gear > 0, this.time, this.loop.riding ? undefined : this.path);
    if (this.loop.pose(alpha, this.car.root)) { this.car.root.updateMatrixWorld(true); this.car.pool.scale.setScalar(1e-6); }      // (on the ribbon: whichever way up it is, and no headlight pool in the air past its edge)
    else if (this.car.pool.scale.x < 1) this.car.pool.scale.setScalar(1);
    this.car.updateCockpit(dt, {
      delta: this.phys.delta, rpm: this.phys.rpm, gear: this.phys.gear, auto: this.phys.auto, limiter: this.phys.limiter,
      speed: Math.abs(this.phys.vx), throttle: this.input.c.throttle, brake: this.input.c.brake, paused: this.paused,
      handling: this.phys.handling, tank: this.hyper.tank, tcs: this.phys.tc, abs: this.phys.abs, ax: this.phys.ax, ay: this.phys.ay,
    });
    {
      const h = this.hyper, p = this.phys;
      this.car.setThrustGauge(h.live, h.tank, h.fan > 0.3, p.airborne, this.cam === 'cockpit' || this.cam === 'free', dt, h.charging);
      const fx = Math.sin(p.psi), fz = Math.cos(p.psi);
      this.jets.update(this.paused ? 0 : dt, h.live ? this.car.nozzleWorld() : null, fx, fz, fx * p.vx + fz * p.vy, fz * p.vx - fx * p.vy, this.env.daylight);
      if (this.fire) {
        if (this.fire.lightings !== this.fireLit && this.fire.burning) this.fire.reduced = reducedMotion();   // (the system's setting, read as it lights)
        this.fire.update(this.paused ? 0 : dt, alpha, p, this.car, this.env.daylight, !!this.style);
      }
      this.car.setFounderFire(this.fire, reducedMotion());
    }
    if (!this.paused) this.soundtrack.update(dt);
    if (this.traffic.thrown !== this.heardThrown) { this.heardThrown = this.traffic.thrown; const c = this.traffic.threw; if (c && !this.attract) this.audio.spinOut(Math.hypot(c.x - this.phys.x, c.z - this.phys.z)); }
    const eye = this.trafficCamera;
    if (eye) this.updateCamera(dt);
    this.traffic.render(alpha, this.intro ? this.intro.t + INTRO.LEAD : this.time, this.car.root.position, this.aoTrafficNear, eye);
    if (!eye) this.updateCamera(dt);
    this.speedFeel(dt);
    this.ghostRun?.frame(this.phys.s, this.phys.d);
    this.chatFrame?.(dt);              // proximity chat (test): the other players' cars and tags, with this frame's camera
    if (IOS_APP) adHooks.frame?.(dt);  // the app build's billboards and their impression count (src/ads/billboards.ts)
    this.chevrons.update(this.path, this.phys.s, this.phys.d, this.route, !this.attract);
    this.pickups.frame(this.camera, 1 - this.env.daylight, this.held !== null, !this.attract && this.mode === 'survival', this.seatView);
    const cones = this.chaseMarks.ground.swat.kicked;
    this.chaseMarks.frame(this.chase, this.view(), this.pur.on && !this.attract, this.showCtx(dt));
    if (this.chaseMarks.ground.swat.kicked > cones) this.audio.thump(2.5);      // (a cone before the SWAT wall: a soft knock, one a frame at most)
    if (this.tag) {
      const t = this.tag, u = t.bot.unit, live = !t.result, bag = t.paint.bag, d = bag.on ? null : t.rules.drop, night = 1 - this.env.daylight, step = this.paused ? 0 : dt;
      if (live && !t.visit && step > 0) this.tagBeat.tick(this.audio, u ? Math.hypot(u.x - this.phys.x, u.z - this.phys.z) : Infinity, this.settings.pursuitMusic);
      this.car.splasher.frame(step, this.car.guarding, t.rules.holder === 0, t.paint.tank[0], night, REDUCED_MOTION);
      const at = this.tagAt;
      this.tagMarks.frame(this.camera, step, u ? at(0, u.x, u.y, u.z) : null,
        live && bag.on ? bag : live && d && t.rules.holder === 0 ? at(1, d.x, this.tagDropY, d.z) : null, night,
        live && t.rules.canStash(0) ? at(2, t.rules.stash!.x, t.stashY, t.rules.stash!.z) : null, bag.on);
      if (!t.visit) {
        const worn = this.car.guarding > 0.02;
        this.splashView.frame(this.camera, step, t.paint, this.tagBodies(), worn ? this.car.splasher.nest : null, night);
        if (worn) { this.car.splasher.nest.getWorldPosition(this.tagNest); this.tagNest.x += ORIGIN.x; this.tagNest.z += ORIGIN.z; }
      }
    } else if (this.car.guarding > 0) this.car.splasher.frame(this.paused ? 0 : dt, this.car.guarding, false, 4, 1 - this.env.daylight, REDUCED_MOTION);
    if (this.parkedAt && !--this.parkedAt) this.programs.park(false);      // (back from a walk, everything drawn again)
    this.dropsFrame(); this.loopFrame(dt);
    this.weatherTick(dt);
    this.airFrame(dt);
    this.realism(dt);
    SEA_TIME.value = this.time % 1000;     // (every wave repeats in it)
    this.env.follow(this.car.root.position, this.camera, this.time, this.paused ? 0 : dt, this.carVel.set(Math.sin(this.phys.psi) * this.phys.vx, 0, Math.cos(this.phys.psi) * this.phys.vx));
    this.car.updateSunShade(this.env.sunDir, dt, false, this.renderer.shadowMap.enabled ? this.net : undefined);     // the sun on the driver's arms through the cabin's glass and under bridges' decks where the world casts shadows (hands-sun.ts)
    this.roads.lampsFollow();
    this.probeTick(dt);                // the reflection probe's step for this frame (a face or the filter), before the frame's own views
    this.draw(now, dt);
    if (this.comicWant) this.comicShot();
    if (this.still) this.dropStill();                              // the new preset's first real frame is down
    if (!this.photo) this.renderCorner(dt);
    if (!this.attract) {
      this.audio.update(dt, { rpm: this.phys.rpm, throttle: this.phys.throttleOut, speed: Math.abs(this.phys.vx), slip: Math.max(this.phys.slipR, this.phys.slipF) + (this.input.c.handbrake ? 0.2 : 0), limiter: this.phys.limiter, scrape: this.scrape, cockpit: this.cam === 'cockpit' || this.cam === 'free', reverse: this.phys.gear < 0 || this.phys.vx < -0.3 });
      this.audio.hearPursuit(dt, this.pur.on && !this.over && !this.paused && !this.loop.hush ? this.listen() : null);
      const h = this.hyper;
      this.audio.setThrust(h.fan, h.live && h.charging);
      if (h.fulls !== this.fulls) { this.fulls = h.fulls; if (h.live) this.audio.tankFull(); }
      this.audio.setFire(this.fire?.level ?? 0, this.fire?.grow ?? 0, this.phys.throttleOut);
      if (this.fire && this.fire.lightings !== this.fireLit) { this.fireLit = this.fire.lightings; this.audio.fireWhoosh(); }
      this.scrape = Math.max(0, this.scrape - dt * 3);
    }
    this.hudT -= dt;
    if (this.hudT <= 0) { this.hudT = 0.1; this.sendHud(); }
    if (this.injectMs > 0) while (performance.now() - t0 < this.injectMs) { /* the test hook's artificial frame cost */ }
    this.crossing?.drove(now);
    this.workMs = performance.now() - t0;
  };

  // the frame's pictures, from the state the frame has set up: the loop's, and once more at once after the stage's
  // ResizeObserver resized (and so cleared) the drawing buffer (onStageResize)
  // (owner, 2026-12-02: "when clicking the arrow fast between cars ... it tends to stutter / lag") a screen that covers the
  // whole menu (the garage and Bests on a phone, App) hides the scene behind it, so the scene isn't drawn: only the
  // garage stage's pictures are, each into a corner of the buffer and copied out, and the buffer is then cleared to the
  // panel's night (nothing but night under the translucent top bar). The frame's own work (the scene, its passes, the
  // mirrors, the sky) was most of each frame the carousel's scroll and taps waited on.
  private covered = false;
  private coverClean = false;
  private stageDrew = false;
  setCovered(on: boolean) { if (on !== this.covered) { this.covered = on; this.coverClean = false; this.underStale = true; } }
  // (2026-12-22) A scene never drawn has its buffers, textures and programs to hand over on its first frame, and that was
  // the drive's first one: Start got slower when the menu began to cover the freeway. So one frame of it is drawn under
  // the cover once the menu has settled, and again after the car or the preset changed; the cover's own clear follows.
  // (High and Ultra have a warm-up of their own, warmUp, which draws it: nothing more is drawn for them here)
  private underStale = true;
  private underDue = 0;
  private underLinked = false;
  private hourMade = false;
  private hourDue = 0;
  private finger = false; private fingerAt = -1e9;
  private onFinger = (e: Event) => { this.finger = e.type === 'pointerdown'; this.fingerAt = performance.now(); };
  private townDue = 0;               // Anaheim's programs, under the cover too, while Free Drive is the one picked
  // what that frame put on a phone's GPU: it goes again before the showroom builds a full model (the menu's peak), and the
  // frame is drawn again once the showroom has closed
  private underTex = new Set<THREE.Texture>();
  private releaseUnderCover() {
    if (!this.underTex.size) return;
    for (const t of this.underTex) t.dispose();
    this.underTex.clear(); this.underStale = true;
  }
  private drawUnderCover(now: number, dt: number) {
    if (this.underStale) { this.underStale = false; this.underDue = now + UNDER_COVER_MS; this.underLinked = false; this.hourDue = this.townDue = now + 2 * UNDER_COVER_MS; this.hourMade = false; }
    if (this.finger) this.fingerAt = now;                                  // (a finger on the glass: nothing of this now, nor for a moment after)
    const quiet = now - this.fingerAt > 300 && now >= this.stillHold && !this.underDue && !this.warming && !this.stillJob && !this.rv?.stage && this.attract && !this.benchQ && !this.ctxLost;
    if (this.townDue && this.settings.tile !== 'free') this.townDue = Math.max(this.townDue, now + UNDER_COVER_MS);
    if (quiet && !this.hourMade && now >= this.hourDue) {
      // the drive's own light set first, where the menu's hour has the other (a night menu, a drive by day)
      this.hourMade = true;
      const on = this.env.lampsOnAt(this.settings.time, this.settings.weather);
      if (on !== (this.car.beams[0]?.visible ?? false) && !this.programs.busy) { this.townLit = on; this.programs.whole({ camera: this.camera, scene: this.scene, target: this.composer?.renderTarget1 ?? this.style?.pass.target ?? null }); return; }
    }
    if (quiet && this.programs.busy) { this.townStep(4, true); return; }
    if (quiet && this.townDue && now >= this.townDue && neonPainted()) {
      const T = this.settings, lit = this.env.lampsOnAt(T.time, T.weather), other = !this.programs.knows(String(!lit)) && this.env.lampsMayChange(90, T.time, T.weather);
      const next = this.programs.knows(String(lit)) && other ? !lit : lit;
      this.townDue = next === lit && other ? now + 1 : 0;      // (a live clock near dusk: the other light set's after it)
      if (!this.city) this.programs.see([this.roads.group, this.terrain.group]);
      this.townAhead(next);
      return;
    }
    if (!this.underDue || now < this.underDue || this.stillJob || this.rv?.stage || !this.attract || this.benchQ) return;
    if (this.warmNeeded()) { this.underDue = 0; return; }
    // its programs first, linked on the browser's own time, then the frame that uses them
    if (!this.underLinked) {
      this.underLinked = true; this.underDue = now + UNDER_COVER_MS / 2;
      if (this.style) this.style.precompile(this.scene, this.camera); else this.renderer.compile(this.scene, this.camera);
      return;
    }
    this.underDue = 0;
    const onGpu = (t: THREE.Texture) => !!(this.renderer.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture;
    const fresh = this.dev.phone ? [...this.sceneTextures()].filter((t) => !onGpu(t)) : [];
    this.covered = false;
    try { this.draw(now, dt); } finally { this.covered = true; this.coverClean = false; }
    for (const t of fresh) if (onGpu(t)) this.underTex.add(t);
  }
  get isCovered() { return this.covered; }
  private draw(now: number, dt: number) {
    const streets = this.city ?? this.departure?.city ?? (this.approach?.visible ? this.approach.city : null);
    this.roads.lampsFollow();
    if (streets) {
      streets.night.value = 1 - this.env.daylight;
      streets.high = (this.benchQ ?? this.settings.quality)==='high';
      streets.detail.value = (this.benchQ ?? this.settings.quality)==='ultra';
      // Futuristic Anaheim (owner, 2026-12-16; owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md). The streets look
      // freshly wet from dusk (looks only: grip changes only in the simulated rain), and the rain makes them wet by
      // day too: the larger of the two, never the sum, so a rainy night is no wetter than a dry one. The extras
      // (crowns, beacons, streaks, flicker) are the first thing dropped once the frame governor steps down, and
      // reduced motion (the OS setting) stops the flicker, the blink and the scroll.
      // The neon's own dusk: off while the sun is well up, about 60 % at sunset (5.5 degrees), whole by twilight.
      // (repair, 2026-12-21: on a little earlier, about 70 % at sunset: the dusk frames read grey)
      const look = streets.look, dusk = 1 - smoothstep(0.87, 1, this.env.daylight), extras = this.streetShow();
      look.dusk.value = dusk;
      look.wet.value = Math.max(0.85 * dusk, this.env.wet);
      look.clock.value = (now / 1000 + this.fxClock) % 3600;
      LOT_NEON.clock.value = look.clock.value; LOT_NEON.level.value = lotLevel(this.env.daylight); LOT_NEON.still.value = look.motion.value > 0.5 ? 0 : 1;
      look.motion.value = REDUCED_MOTION || !extras ? 0 : 1;
      look.extras.value = extras;
      look.retro.value = this.style ? 1 : 0;
      look.rain.value = smoothstep(0.5, 1, this.env.wet);
      // The glass and the wet ground reflect the sky's horizon colour; after dark, the city's own glow (a deep
      // blue-violet), so the wet streets still shine at a grazing angle under a black sky.
      if (this.scene.fog) look.sky.value.copy(this.scene.fog.color).lerp(CITY_GLOW, 0.75 * dusk);
      if (streets.neon) {
        // (with the planar mirror on, the streaks are only the long smear under it)
        // (repair: 0.4 to 0.55. The mirror holds the signs, the towers and the sky's light; the street's own lamps,
        // tubes and shop bands are not in it, so their streaks carry them on the road)
        streets.neon.streak.value = dusk * look.wet.value * (streets.mirror?.on.value ? 0.22 : 1);
        streets.neon.flat.value = look.retro.value;
        streets.neon.allowStreaks = extras;
      }
    }
    // Close the distant haze before the preview arrives. Reopen the
    // freeway view only as the normal stream repopulates the horizon.
    if (this.scene.fog instanceof THREE.Fog) {
      const fog=this.scene.fog, a=this.revealFrom;
      let local=streets ? 1 : 0;
      if(this.approach && !this.approach.visible)
        local=1-smoothstep(100,160,this.approach.station-this.phys.s);
      else if(a && !streets) {
        local=1-smoothstep(0,105,Math.hypot(this.phys.x-a.x,this.phys.z-a.z));
        if(local===0) this.revealFrom=undefined;
      }
      // Neon pass 2: the district's own night (haze colour and sky glow, a little more bloom, the grade), by how far in
      // the car is times the dusk: all zero on the freeways, so nothing changes there.
      this.env.town = local;
      const city = local * (1 - smoothstep(0.87, 1, this.env.daylight)) * (streets ? 1 : 0);
      this.env.cityGlow(CITY_HAZE, 0.9 * city);
      // (after those two: either may set the sky's light again, and with it the fog's own distances)
      // (from the weather's own distances, not last frame's: those are only set again when the sky is, so the haze crept
      // in frame by frame and sprang back at each sky change)
      fog.near=lerp(this.env.openNear,Math.min(this.env.openNear,115),local);
      fog.far=lerp(this.env.openFar,Math.min(this.env.openFar,320),local);
      // (neon pass 4) after dark the wet air closes in sooner: the far blocks go blue and the signs stand out of it
      fog.near=lerp(fog.near,Math.min(fog.near,38),city*smoothstep(0.3,0.8,1-this.env.daylight));
      // (repair: + 0.12 was barely visible; the signs and tubes take a real halo in the district's wet air)
      if (this.bloom) { this.bloom.strength = this.bloomBase + 0.17 * city; this.bloom.threshold = lerp(this.preset().grade ? 0.85 : 0.92, 1.35, this.env.film?.k ?? 0); this.bloom.radius = 0.45 + 0.20 * city; }
      if (this.grade) this.grade.cityGrade.value = city;
      // (2026-12-22: the grey fan ahead of the car was most of what made the streets read pale beside the owner's reference)
      this.car.poolShare = 1 - 0.7 * city; this.cityNight = city;
      if (this.style) this.style.pass.mat.uniforms.uCity.value = city;
      const sk = streets?.skyline;
      if (sk) {
        const S = sk.look, L = streets.look;
        S.dusk.value = L.dusk.value; S.night.value = streets.night.value; S.clock.value = L.clock.value; S.motion.value = L.motion.value;
        S.retro.value = L.retro.value; S.fade.value = local;
        S.haze.value.copy(fog.color); S.fog.value.set(fog.near, fog.far);
        L.haze.value.copy(fog.color);
        S.sun.value.copy(this.env.sunDir); S.sunColor.value.copy(this.env.sun.color).multiplyScalar(Math.min(1.4, this.env.sun.intensity / 3.1) * this.env.daylight);
        S.zenith.value.copy(SKY_NIGHT).lerp(SKY_DAY, this.env.daylight);
        this.camera.updateMatrixWorld();
        sk.update(this.camera, streets.group.matrix);
        L.cam.value.copy(S.cam.value);
        // (repair) the car in the district's frame, for its tail lamps' pool on the wet road
        CAR_M.copy(streets.group.matrix).invert(); CAR_P.copy(this.car.root.position).applyMatrix4(CAR_M);
        CAR_D.set(0, 0, -1).transformDirection(this.car.root.matrixWorld).transformDirection(CAR_M);
        L.car.value.set(CAR_P.x, CAR_P.z, CAR_D.x, CAR_D.z);
      }
    }
    if (this.covered) this.drawUnderCover(now, dt); else if (!this.attract) this.townStep(2);
    if (this.covered) {
      this.stageDrew = false;
      this.probe.apply(false);
      this.stageFrame(dt);
      if (this.stageDrew || !this.coverClean) {
        const r = this.renderer, c = r.getClearColor(this.tmpColor).getHex(), a = r.getClearAlpha();
        r.setClearColor(0x070d18, 1); r.clear(true, true, false); r.setClearColor(c, a);
        this.coverClean = true;
      }
      this.perfCalls = 0; this.perfTris = 0;
      return;
    }
    if (VehicleShadows.enabled(this.live, !!this.style)) {
      if (!this.shadows) { this.shadows = new VehicleShadows(); this.scene.add(this.shadows.mesh); }
      this.shadows.update(this.env, this.roads, this.traffic, this.car.root, 2 * SPEC.halfW, 2 * SPEC.halfL, this.phys.airborne, this.path, this.phys.s, this.phys.d);
    } else if (this.shadows) this.shadows.mesh.visible = false;
    if (!this.photo) this.renderSky(now);                                // into the corner's own canvas, before the main view (see renderSky)
    const view = this.view3(), seat = (view === 'cockpit' || view === 'free') && !this.introOutside && this.inCabin();   // (the intro's shots are from outside the car)
    // (2026-12-21) stepping out: the cockpit stays drawn while the eye is inside the car (its door card now swings open
    // with the leaf, so the opening is seen from the seat), and gives way to the outside stand-ins (the cabin shape, the
    // seat silhouettes) only once the eye is outside the skin, looking out and down, the cabin behind it (repair round:
    // it was switched off in one frame as the eye passed the card, while it filled the screen)
    const step = this.crossing?.active ? this.stepSide() : 0;
    this.car.setOutsideView(!seat || step === 2);
    // (from the chase view nobody is drawn getting out: no arms left at the wheel. A driver you can see through a clear canopy goes
    // over most of a second as the door opens, and comes back the same way: they used to be gone from one frame to the next)
    this.car.setCabinHidden(step === 2, !!this.crossing?.active && this.crossing.outside, seat || !this.crossing?.active ? undefined : 1 - smoothstep(0.08, 0.4, this.crossing.progress));
    this.car.setFromBehind(this.fromBehind(view));
    if (seat) this.car.setCabinLight(this.env.daylight, this.cabinSun(), !!this.style);
    this.midMirrorSeen = seat && step !== 2 && this.car.midMirror;
    if (this.midMirrorSeen) this.car.cabinMirror.update(this.rearLight());
    // (from the seat the fire keeps clear of the middle of the view while the driver looks ahead; a look to the side,
    // back or from outside sees all of it)
    const lk = this.input.c, inside = seat && !lk.lookBack && !this.crossing?.active, ahead = inside ? 1 - smoothstep(0.12, 0.45, Math.max(Math.abs(lk.lookYaw), Math.abs(lk.lookPitch) * 2)) : 0;
    this.fire?.aim(this.camera.position, ahead, this.car.liveDoorMirror, inside);
    if (this.outputSat) this.outputSat.value = this.env.saturation;
    if (this.grade) { const g = this.grade, v = this.view3(), inside = v === 'cockpit' || v === 'free' || v === 'hood'; g.sharp.value = this.govScale < 0.95 ? 1.25 : 0.8; g.lift.value = 1 - this.env.daylight;
      g.rush.value = REDUCED_MOTION || this.paused || this.attract || this.intro || this.photo || this.venueState || this.city ? 0 : clamp((this.phys.vx - 38) / 45, 0, 1); g.rushFrom.value = inside ? 0.6 : 0.3; }
    if (this.grade) this.grade.time.value = (now / 1000) % 1000;   // the grain moves every frame, paused or not
    this.probe.apply(false);                            // (the car's materials are the stage's too: the sky's map for its pictures)
    this.stageFrame(dt);                                // the garage's reveal stage and the showroom's stills, under this frame's own render
    this.probe.apply(this.probeEvery() > 0);            // the place's map on the car for the game's own views
    const crossing=this.trafficCamera && (this.approach ?? this.departure);
    crossing?.trimView(this.camera,this.roads,this.terrain.group);
    // the frame's draw calls and triangles for the overlay: every pass of the main view counted together
    const info = this.renderer.info, auto = info.autoReset;
    info.reset(); info.autoReset = false;
    // Restrict only the main High view. Mirrors, the sky inset, photo mode
    // and reflections use their own cameras. Never share a visibility mask.
    const clipped = streets && (this.benchQ ?? this.settings.quality)==='high' && !this.photo ? streets : null;
    const {sky,stars,mountains}=this.env, hills=this.env.hills?.mesh, filmOrder=hills?.renderOrder ?? 0;
    const skyOrder=sky.renderOrder, starOrder=stars.renderOrder, hillOrder=mountains.renderOrder;
    this.traffic.frontOnly(this.camera);                // (the main view and its passes: not the cars far behind the eye)
    // Neon pass 3: the street kit's families hold the tiles in this view (District.kitView: only when that set changes)
    streets?.kitView(this.camera, this.traffic.cars);
    if (clipped) {
      clipped.clipTiles(this.camera);
      // Fill depth with the road and architecture before the full-screen
      // atmospheric shader. Keep the sky, stars and ridge in their original
      // order relative to one another, ahead of transparent cloud sprites.
      sky.renderOrder=100; stars.renderOrder=101; mountains.renderOrder=102; if (hills) hills.renderOrder=103;
    }
    // the paint's near-eye terms (car-mats.ts EYE: the Vela E's sky in its clear coat, the free cars' night lift) for this
    // render only, and only from the seat or the hood camera: not the intro's outside shots, the look back, a venue's
    // crossing or Photo Mode (whose view is the chase's); off again below, before the Pursuit rear view
    EYE.value = (view === 'hood' || view === 'cockpit' || view === 'free') && !this.introOutside && !(this.input.c.lookBack && !this.tag) && !this.crossing?.active ? 1 : 0;
    if (EYE.value && this.env.daylight < 0.3 && this.shell !== 'vela-e') EYE.value += 3 * this.airShow.onCar;   // (Air One's searchlight on the hood in front of you; the Vela E's paint reads this by day and in its bloom too)
    NEON.value = this.cityNight; GOLD.value = this.loop.gleam; LIQUID.value = 1 - this.env.daylight;
    if (this.car.coach) liquidDay(this.env);
    // (neon pass 5) and the signs' light in the cabin, from the seat, for this render only
const dark = this.cityNight * (1 - smoothstep(0.1, 0.45, this.env.daylight));   // (as the cabin's own light: after dusk, not at sunset)
    if (seat && step !== 2 && dark > 0.01 && streets && this.car.cabin) this.cabinNeon.update(streets.tiles, streets.group, this.car.cabin, dark, dt);
    // Neon pass 2: the wet street's mirror (the lights turned over about the ground), on the composer presets while
    // the governor has taken nothing off, in the district proper (not the approach preview's far view)
    const mirror = streets?.mirror;
    if (mirror) {
      if (this.composer && this.city === streets && this.streetShow() && (streets.look.wet.value > 0.05 || !mirror.target)) mirror.render(this.renderer, this.scene, this.camera, streets.group.matrix, this.dev.phone);
      // (drawn once on the first frame in the district, dry or not: its target and Shine's buffers are taken there, not at
      // the first dusk while driving)
      else if (!this.composer && mirror.target) mirror.dispose();   // Retro: no target is kept for a mirror it never draws
      else mirror.off();
    }
    // the step out of the car: the darks' lift, the glare and the ground's plain tone, on every preset that has a last pass
    const step2 = this.crossing?.active ? this.crossing : null, adapt = step2 ? step2.adapt : 0, glare = step2 ? step2.glare : 0;
    STEP_U.bare.value = step2 ? step2.bare : 0; this.car.dimStrips(STEP_U.bare.value);   // (the light strips go out as you leave: parked, they are off)
    // (getting in, the drive's first picture is already one step on from the walk's last, which the held one is: measured from
    // there it lay that step beside everything, the ground too, and the door and the sill were seen twice)
    if (step2?.returning && STEP_HOLD.starts('drive')) { const c0 = this.camera.clone(false); step2.atSwap(c0); STEP_HOLD.taken(c0); }
    if (this.composer) {
      const c = this.composer;
      const eased = stepShare(this.env.daylight, this.env.sunHeight);
      this.stepLift.value.set(STEP_LIFT_HD * adapt * eased, STEP_GLARE_HD * glare * eased);
      STEP_HOLD.aim('drive', this.camera);
      if (step2) { const n = 1 - this.env.daylight; lightCar(this.car.root, 'drive', carLightAt(step2.progress, n, step2.door), n, { low: lowSun(this.env.sunHeight, n) }); }   // (StepLight.ts)
      c.render(dt);
      unlightCar();
      if (step2 && !step2.returning && step2.progress === THRESHOLD) STEP_HOLD.take(this.renderer.domElement, 'walk'); else STEP_HOLD.shown('drive', dt);
      // the buffers back in order (an odd number of swapping passes leaves them crossed): the scene is always drawn into
      // the first, the multisampled one with a depth buffer, so the second needs neither (applyQuality)
      if (c.readBuffer !== c.renderTarget1) c.swapBuffers();
    } else if (this.style) { this.style.lift.set(STEP_LIFT * adapt, STEP_GLARE * glare); this.style.bare = STEP_U.bare.value; STEP_HOLD.aim('drive', this.camera); this.style.render(this.scene, this.camera, this.env); if (step2 && !step2.returning && step2.progress === THRESHOLD) STEP_HOLD.take(this.renderer.domElement, 'walk'); else STEP_HOLD.shown('drive', dt); } else this.renderer.render(this.scene, this.camera);
    this.traffic.frontOnly(null);
    EYE.value = 0; NEON.value = 0; GOLD.value = 0; LIQUID.value = 0; LIQUID_DAY.k.value = 0; this.cabinNeon.off();
    if(clipped) {
      clipped.clipTiles(null);
      sky.renderOrder=skyOrder; stars.renderOrder=starOrder; mountains.renderOrder=hillOrder; if (hills) hills.renderOrder=filmOrder;
    }
    // (with the probe's step this frame: its face or its filter is this frame's work too)
    this.perfCalls = info.render.calls + this.probe.frameCalls; this.perfTris = info.render.triangles + this.probe.frameTris;
    info.autoReset = auto;
    crossing?.restoreView();
    this.env.renderFlare();
    if (this.photo) return;
    this.renderRearView();
    this.renderSkyDirect();                             // the sky camera's fallback, over the finished frame
  }

  // Pursuit's rear view (the owner, 2026-12-01: "I want the cop cars to be displayed chasing me"): while a patrol car is on
  // your tail, a strip under the top bar shows the road behind you, the units and their light bars in it. Drawn straight
  // over the finished frame like the sky camera (a scissored render; no extra render target), only then, so it costs
  // nothing the rest of the time. In CSS pixels from the buffer's bottom left (three's setScissor scales by the pixel ratio).
  /** (tests) where the rear view was last drawn, CSS pixels from the top left */
  rearRect = { x: 0, top: 0, w: 0, h: 0 };
  private skyR = 0;                                    // a phone on its side: the left edge of what stands at the right of the sky (the heat box), px; 0 not measured
  private rearAt = -1e9; private rearKey = '';
  private rearPlace(sx: number, sy: number, portrait: boolean) {
    const now = performance.now(), key = sx + 'x' + sy;
    if (now - this.rearAt < 500 && key === this.rearKey && this.rearRect.w > 0) return this.rearRect;
    this.rearAt = now; this.rearKey = key;
    // On desktop the heat meter has a 262 px
    // column. Leave it clear even on the frame before the HUD fades in.
    // Fit the mirror to the right of it, clear of the 156 px button rail.
    const desk = !portrait && sx >= 960 && !!document.querySelector('.app[data-hud="desk"]');
    // (owner, 2026-12-28, at the wheel on a phone: "don't make the cam as long ... It just can block the field of view when traffic is
    // closer": upright it is a third narrower and shorter now, 132 px at most, was 200)
    let w = Math.round(portrait ? Math.min(132, sx * 0.34) : desk ? Math.min(230, sx / 2 - 320) : Math.min(230, sx * 0.28));
    let h = Math.round(w * 0.42), x = portrait ? 14 : desk ? Math.round(sx / 2) + 140 : Math.round((sx - w) / 2) - 30;
    const cv = this.renderer.domElement.getBoundingClientRect(), G = 8;
    const boxes: { l: number; r: number; t: number; b: number }[] = [];
    try {
      for (const el of Array.from(document.querySelectorAll('.hud-plate, .tbtn, .hud-card, .hud-compass, .hud-heat, .hud-chips'))) {
        const e = el as HTMLElement; if (e.hidden || e.closest('[hidden]')) continue;
        const q = e.getBoundingClientRect(); if (q.width < 2 || q.height < 2) continue;
        const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.opacity === '0') continue;   // (laid out but not shown: the map and the road sign in Pursuit)
        boxes.push({ l: q.left - cv.left, r: q.right - cv.left, t: q.top - cv.top, b: q.bottom - cv.top });
      }
    } catch { /* no page (a test without one): the corner */ }
    this.skyR = Math.min(sx, ...boxes.filter((q) => q.l > sx * 0.5 && q.t < sy * 0.4 && q.b > 60).map((q) => q.l));
    // Do not cache a measurement made while changing screens.
    if (!boxes.length) this.rearAt = -1e9;
    // a phone on its side with a notch: the speed box sits further in and pushed the view down over the road. It takes the
    // gap between that box and what is on the right instead, a little smaller if it must
    if (!portrait && !desk) {
      const near = boxes.filter((q) => q.t < 10 + h + G), l = Math.max(0, ...near.filter((q) => q.r < sx * 0.5).map((q) => q.r)) + G, r = Math.min(sx, ...near.filter((q) => q.l > sx * 0.5).map((q) => q.l)) - G;
      if (l > x && r - l >= 150) { w = Math.round(Math.min(w, r - l)); h = Math.round(w * 0.42); x = Math.ceil(l); }
    }
    let top = 10;
    for (let k = 0; k < 8; k++) {
      const hit = boxes.filter((q) => q.l < x + w + G && q.r > x - G && q.t < top + h + G && q.b > top - G);
      if (!hit.length) break;
      top = Math.round(Math.max(...hit.map((q) => q.b)) + G);
    }
    top = Math.min(top, Math.round(sy * 0.3));                      // (never down into the road: a crowded HUD overlaps it instead)
    return (this.rearRect = { x, top, w, h });
  }
  // A second view of the scene (the rear view, the sky camera) into the viewport and scissor set on the screen. Three keys a
  // program on where it draws, and the main view's goes into the composer's target: drawn plainly, every material a second
  // view showed was compiled again, on the driven frame that first showed it (31 to 36 programs in the first frame of the
  // rear view), and changed program twice a frame from then on. So on the looks with post the programs know both ways
  // (vite.config.ts, oneKey) and this draw asks for the screen's; the picture is the plain draw's. Retro has a pass of its own
  private renderSecond(cam: THREE.PerspectiveCamera) {
    if (this.style) { this.style.renderRect(this.scene, cam); return; }
    const r = this.renderer as THREE.WebGLRenderer & { second?: boolean };
    r.second = !!this.composer;
    try { r.render(this.scene, cam); } finally { r.second = false; }
  }
  // (a phone on its side has it in the middle of the sky, right where the Golden Ribbon stands: it gives way for those few seconds)
  private rearShown() { return this.pur.on && !this.attract && !this.over && this.pur.tail >= 0 && !(this.loop?.live && this.rearRect.x < this.host.clientWidth / 2 && this.rearRect.x + this.rearRect.w > this.host.clientWidth / 2); }
  // the middle mirror of a cockpit with no live one (CabinMirror.ts): on the screen this frame, and the hour's colours for it
  private midMirrorSeen = false;
  private readonly rearHue = { haze: new THREE.Color(), sky: new THREE.Color(), day: 1, wet: 0 };
  private rearLight() {
    const l = this.rearHue, e = this.env, fog = this.scene.fog as THREE.Fog | null;
    l.day = e.daylight; l.wet = e.wet;
    if (fog) l.haze.copy(fog.color);
    l.sky.copy(SKY_NIGHT).lerp(SKY_DAY, l.day).lerp(l.haze, 0.8 * e.cloudDark);
    return l;
  }
  private renderRearView() {
    if (!this.rearShown()) return;
    const r = this.renderer, size = r.getSize(this.tmpSize), portrait = size.y > size.x;
    // (owner, 2026-12-07, with a screenshot of it across the middle of the road: "It shouldn't block the driver when it
    // shows the police": a small mirror up in the sky's band now. Upright: at the left under the speed box, beside the
    // heat box. Sideways: top centre, between the speed box and the pause and map cluster.)
    // (the same evening, on Retro Low, whose taller speed box and buttons the first place sat under: "Fix th dashboard
    // number still") its place is found from the HUD as drawn: it starts in its corner and steps down past any box
    // it would touch (the speed box, the buttons, the map, the road sign, the heat box). Measured twice a second.
    const { x, top, w, h } = this.rearPlace(size.x, size.y, portrait);
    const y = Math.round(size.y - top - h);
    this.rearRect = { x, top, w, h };
    const p = this.car.root.position, fx = Math.sin(this.phys.psi), fz = Math.cos(this.phys.psi);
    const cam = this.rearCam;
    cam.position.set(p.x - fx * 2.7, p.y + 1.25, p.z - fz * 2.7);
    cam.up.set(0, 1, 0);
    cam.lookAt(p.x - fx * 40, p.y + 0.2, p.z - fz * 40);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    const shadows = r.shadowMap.autoUpdate, chev = this.chevrons.mesh.visible;
    r.shadowMap.autoUpdate = false; this.chevrons.mesh.visible = false;
    const drops = this.drops.group.visible, loop = this.loop.group.visible; this.drops.group.visible = this.loop.group.visible = false;      // (a gem driven past: no draw call for it back there; nor for the ribbon, which stands ahead)
    r.setRenderTarget(null);
    r.setScissorTest(true);
    // a dark frame, then the view inside it
    r.setScissor(x - 1, y - 1, w + 2, h + 2); r.setViewport(x - 1, y - 1, w + 2, h + 2);   // (the HUD's rounded frame lies over its edge)
    const cc = r.getClearColor(this.tmpColor), ca = r.getClearAlpha();
    r.setClearColor(0x0b0e14, 1); r.clear(true, true, false); r.setClearColor(cc, ca);
    r.setScissor(x, y, w, h); r.setViewport(x, y, w, h);
    this.renderSecond(cam);
    r.setScissorTest(false);
    if (this.midMirrorSeen) { const k = r.getPixelRatio(); this.car.cabinMirror.copy(r, Math.floor(x * k), Math.floor(y * k), Math.floor(w * k), Math.floor(h * k)); }
    r.setViewport(0, 0, size.x, size.y);
    r.shadowMap.autoUpdate = shadows; this.chevrons.mesh.visible = chev; this.drops.group.visible = drops; this.loop.group.visible = loop;
    this.rearDraws++;
  }

  // Ultra Realism: the edges close in and the world goes quiet as the speed builds, and the car buzzes at speed
  private realism(dt: number) {
    // (from 250 mph, all of it together; the tunnel vision alone began at 150 until 2026-12-29, the rest sooner still)
    const on = this.ultraOn(), k = on ? smoothstep(TUNNEL_FROM, REAL_FULL, Math.abs(this.phys.vx)) : 0;
    this.tunnel = damp(this.tunnel, this.settings.ultraTunnel ? k * 0.9 : 0, 3, dt);
    this.audio.setMuffle(this.settings.ultraMuffle ? 20000 * Math.pow(1900 / 20000, k) : 20000);
    this.audio.heart(this.settings.ultraMuffle ? k : 0);
  }

  // the weather reaches everything: grip, traffic pace, the road's sheen, headlights, lamps, the sound of rain
  private carVel = new THREE.Vector3();
  private weatherTick(dt: number) {
    const e = this.env;
    e.update(dt);
    this.traffic.pace = 1 - 0.14 * e.wet - 0.1 * (1 - Math.min(1, e.visibility * 3));
    // (freeway pass 5: the road's share of the environment map's lamp glints by how near a lamp is, Roads.lampLight)
    this.roads.lampLight(this.phys.x, this.phys.z, 1 - e.daylight);
    this.roads.setWet(e.wet);
    const dark = 1 - e.daylight, gloom = Math.max(dark, e.visibility < 0.3 ? 0.6 : 0, e.wet > 0.5 ? 0.5 : 0);
    // a ramp, not a switch: the beams stay off through sunset, come up faintly through dusk and reach full at night
    this.car.setHeadlights(smoothstep(0.35, 0.8, gloom), dark);
    // (freeway pass 1: the light standards' pools on the road and the traffic's lamp glow come up with the dark)
    this.roads.setNight(dark); this.traffic.setNight(dark, !!this.style);
    // (the max-graphics pass 2: the nearest standards as real lights where the probe runs, High and Ultra: four on
    // Ultra in full, two below it and on a phone; in the scene with the car's beams)
    this.roads.realLamps(this.lampLightCount(), this.car.beams[0]?.visible ?? false, dark, this.phys.x, this.phys.y, this.phys.z);
    // (freeway pass 3: the houses and offices take less of the environment map after dark, props.setBuildingNight)
    P.setBuildingNight(smoothstep(0.35, 0.8, dark));
    const lamp = P.mats.lampHead() as THREE.MeshStandardMaterial;
    // (freeway pass 2: the heads' lens as warm as their glow, Roads.setNight)
    lamp.emissive.setRGB(1, 0.8, 0.52); lamp.emissiveIntensity = dark > 0.4 ? 3.2 * dark : 0.05;
    if (!this.attract) this.audio.setRain(e.wet > 0.5 && e.visibility > 0.3 ? e.wet : 0);
  }

  // One build a frame between the two: a road chunk (2-28 ms of the CPU here, a sign gantry's lettering the dearest)
  // and a terrain tile (2-10 ms) used to land on the same frame, and at 200 mph and more, where a chunk or a tile is
  // wanted every few tenths of a second, those stacked frames were the hitches (the owner's iPhone, 2026-11-24: "a
  // little laggy maybe around 200mph"). The roads go first; a tile wanted on a frame a chunk was built goes on the next
  // frame, ahead of the roads, so neither starves the other. (Distances, levels and the budget itself are unchanged.)
  private tileOwed = false;
  private stream(budget: number) {
    const ultra=(this.benchQ ?? this.settings.quality)==='ultra';
    const p = this.phys, h = p.psi, sx = Math.sin(h), cz = Math.cos(h);
    if (this.city) {
      if (Math.abs(p.x - ORIGIN.x) > 1500 || Math.abs(p.z - ORIGIN.z) > 1500) this.recentre();
      // Keep the window fixed across the cut, including the chase camera.
      const centre=this.departure?.anchor ?? this.approach?.anchor ?? p;
      streamDistrict(this.city,centre.x,centre.z,budget);
      if (this.approach) {
        // A new entrance takes the preview slot, even during a look back.
        const next=this.city.graph.links[(-this.path.id-1)>>1]?.departure;
        if (next || !this.approach.inView(p.x,p.z,this.camera,ultra)) this.clearApproach();
        else this.approach.rebase();
      }
      syncCourt(this.city, ultra || (this.settings.quality === 'low' && this.settings.style === 'retro'));
      syncLotNeon(this.city, p.x, p.z, !!this.style);
      if (this.city.graph.ramps.length) this.streamDeparture(budget);
      return;
    }
    if (this.departure) {
      const v=this.departure;
      if (!cityExit(this.path.id,p.s) && v.inView(p.x,p.z,this.camera,ultra)) { v.rebase(); return; }
      this.revealFrom={x:p.x,z:p.z};
      this.clearDeparture();
    }
    const ramp = this.path;
    const exit = !ramp.main && this.venueAllowed && cityExit(ramp.id,p.s);
    const station = exit ? Math.min(ramp.end,exit[2])-30 : Infinity;
    const canPreview = exit && station-p.s <= 240;
    if (this.approach && (!canPreview || this.approach.ramp !== ramp)) this.clearApproach();
    if (this.approach?.visible) {
      const v = this.approach;
      streamDistrict(v.city,v.anchor.x,v.anchor.z,budget);
      v.rebase();
      return;
    }
    if (this.tileOwed) {
      const t = this.terrain.update(p.x, p.z, budget);
      this.roads.update(p.x, p.z, sx, cz, t > 0 ? 0 : budget);
      this.tileOwed = false;
    } else {
      const r = this.roads.update(p.x, p.z, sx, cz, budget);
      this.terrain.update(p.x, p.z, r > 0 ? 0 : budget);
      this.tileOwed = r > 0 && this.terrain.left > 0;
    }
    if (Math.abs(p.x - ORIGIN.x) > 1500 || Math.abs(p.z - ORIGIN.z) > 1500) this.recentre();
    if (canPreview) {
      const v = this.approach ??= new RampView(ramp,station,this.net), q = this.benchQ ?? this.settings.quality;
      v.city.high = q === 'high'; v.city.detail.value = q === 'ultra';      // (before anything draws it: the reflection's turn can come before the frame's)
      // the lots' neon rides in with the preview: its one program is linked well before the first frame that draws it
      syncLotNeon(v.city, p.x, p.z, !!this.style);
      const left = station-p.s;
      streamDistrict(v.city,v.anchor.x,v.anchor.z,left < 20 ? 25 : budget*(left<70 ? 4 : 2));
      const linked = v.city.ready && this.rampReady(v,left,50);
      if (v.city.ready && left<=100 && this.previewRoads(v,left<20 ? Infinity : budget*2) && linked) {
        this.style?.restyle(v.city.group);
        v.show(this.scene,this.renderer,this.roads.group,this.terrain.group);
        v.step(0,this.traffic.level.perKmLane);
        this.traffic.rampView = v;
      }
    }
  }


  private stepStreets(dt:number) {
    const p=this.phys;
    if (this.departure?.visible) this.departure.step(dt*this.worldScale,this.traffic.level.perKmLane);
    if (this.approach?.visible) this.approach.step(dt*this.worldScale,this.traffic.level.perKmLane);
    if (this.city) {
      // Include the tick on which trackPath handed off the approach.
      this.city.time += dt*this.worldScale;
      this.city.traffic.step(dt*this.worldScale,this.city.time,this.traffic.cars,p.x,p.z,this.traffic.level.perKmLane,
        true,this.departure ? p : undefined,this.outing?.route,p);
    }
  }

  private simulate(dt: number) {
    const p = this.phys;
    this.steps++;
    if (this.venueState) {
      // Park fixes only our car. Signals, cars and adjoining streets keep their own clock.
      this.stepStreets(dt);
      this.car.snapshot(p);
      return;
    }
    if (this.loop?.riding) { this.loopStep(dt); return; }          // (tests/max-heat-sim.mjs makes a Game without its fields)
    const c = this.input.c;
    // (Heat 6: the brakes are gone and the pedal is on the floor, until the run ends, the road does or the Autopilot drives)
    if (this.noBrakes) { c.brake = 0; c.handbrake = false; c.throttle = 1; }
    p.bend = 0;                                                    // (Pursuit on the freeway sets it: Chase.drive)
    // Locked In (the wheel's side of it is in Physics, `lock`): the rain takes nothing off the tyres meanwhile
    const locked = this.gripBoost > 1; if (this.lockWait > 0) this.lockWait -= dt; p.lock = locked ? this.lockWait > 0 ? p.lock : Math.min(1, p.lock + dt * 8) : Math.max(0, p.lock - dt * 3);
    p.grip = (locked ? Math.max(1, this.env.grip) : this.env.grip) * Math.max(this.gripBoost, this.pilot.on ? DROPS.autopilot.grip : 1) * this.carGrip;
    // the run is over (or, in the app build, its crash at the SWAT wall plays before the continue card): nobody drives, nothing counts
    const done = this.over || (IOS_APP && this.crashT > 0);
    this.hyper.step(dt, p, c, !this.attract && !done);            // writes p.ext (thrust, fan suction); zero for every other car
    if (this.pur.on && !this.attract && !done) this.chase.drive(dt, p, c.brake);   // the nitro's push, the lost tyres (src/game/pursuit/drive.ts)
    // Finer pedal travel around town. Full gas still reaches the car's own tune.
    let controls = this.city && c.throttle > 0 && c.throttle < 1 ? { ...c, throttle:c.throttle**1.45 } : c;
    const tag = this.tag;
    if (tag && !tag.result && !this.venueState && !this.autoDrive) {
      const link = this.city?.graph.links[(-this.path.id - 1) >> 1];
      controls = tag.drive.step(dt, controls, p, this.path, !!link?.twoWay, this.traffic.cars, tag.bot.unit, tag.paint, tag.rules.holder === 1);
    }
    const stopAssist = this.streetChase?.brake(this.path, p.s, p.vx, dt) ?? 0;
    // A short ramp at high speed may reach the seam before the next
    // streaming tick. Ease the pedals only while its preview is pending.
    const pending = this.approach ?? this.departure;
    let assist = stopAssist;
    if (pending && !pending.visible && p.vx>18) {
      const cut=this.city?.graph.links[(-this.path.id-1)>>1]?.departure?.station ?? pending.station;
      const safe = Math.sqrt(18*18 + 6*Math.max(0,cut-p.s));
      assist = Math.max(assist,clamp((p.vx-safe)/15,0,.6));
    }
    if (assist) p.hold = true; // assisted braking must never engage reverse
    p.step(dt, done ? { ...c, throttle: 0, brake: 0.3 } : assist ? { ...controls, throttle: 0, brake: Math.max(c.brake, assist) } : controls, this.path, this.city?.graph ?? this.net);
    const W = done && this.walled ? this.wreck : undefined; if (W?.on) this.wreckStep(W, dt);      // (stopped by the SWAT wall: pursuit/wreck.ts)
    if (assist) {
      p.hold = false;
      if (stopAssist && !done && !p.airborne) p.vx = Math.min(p.vx, this.streetChase!.stopSpeed);
    }
    if (p.airborne) { this.hopLog.apex = Math.max(this.hopLog.apex, p.altitude); this.hopLog.air += dt; }
    if (this.city) {
      if (!p.airborne) {
        const q = this.city.graph.guideReturn(p,this.path,dt) ?? this.city.graph.locate(p.x,p.z,p.psi,this.path);
        // Last guard for a late amber when even full braking would cross the line.
        const stop = this.streetChase?.stopAt ?? -1;
        if (stop >= 0 && q.path === this.path && q.s > stop) p.placeAt(q.path, stop, q.d, 0);
        else { this.path = q.path; p.s = q.s; p.d = q.d; }
        if (this.streetRoute && this.steps%15===0) this.followStreet();
        if (this.city.graph.ramps.length) this.updateDeparture();
      }
    } else {
      if (!p.airborne) {
        const join=followReturn(this.net,p,this.path,dt);
        if (!join) this.trackPath();
        else if (join.path instanceof FreewayReturn) {
          this.path=join.path; p.s=join.s; p.d=join.d;
        } else {
          this.route=[];
          this.enterPath(join.path,join.s,join.d);
        }
      }
      // A road that starts from nothing drawn (a venue's on-ramp after Drive on, a freeway's first metre) ends behind
      // you in a barrier: reversing stops there instead of rolling off the map (owner bug report, 2026-12-15)
      const back = this.path;
      if (!p.airborne && p.s < 1.5 && p.vx < 0 && !(back instanceof FreewayReturn) && !back.prev && !back.inc.some((j) => j.s < 6)) {
        if (p.vx < -6) this.audio.thump(-p.vx);
        p.placeAt(back, 1.5, clamp(p.d, back.paveL + 1, back.paveR - 1), 0);
      }
      if (this.ghostRun && !this.ghostRun.step(this.path, p.s, p.d, this.autoDrive, this.ev.toast)) this.stopMile();
      // A routed visit follows the same continuous approach as Free Drive.
      const district = this.venueAllowed && cityExit(this.path.id,p.s);
      // Also service a short spur entered between two rendered frames.
      if (district && !p.airborne && p.vx>0.5 && !this.approach?.visible &&
          Math.min(district[2],this.path.end)-30-p.s<12) this.stream(1);
      if (!p.airborne && p.s > (district ? Math.min(district[2], this.path.end) : this.path.end) - 30 && p.vx > 0.5) {
        if (district) this.enterCity({ x:p.x,z:p.z,h:p.psi },this.path.id);
        else if (!this.path.next && !freewayReturn(this.net,this.path)) { this.rejoin(); this.route = []; this.followRoute(this.path, this.phys.s); }
      }
    }
    // a missed hand-off on this road: plan again from here (four times a second)
    if (!this.attract && !done && this.steps % 30 === 0 && this.missedHandOff()) { this.reroutes++; this.replan(); }
    this.car.snapshot(p, dt, this.path);                          // (the road: the turn signals look for the lane line ahead)
    this.fire?.step(p, dt);                                       // (it reads the car, never writes: the drive is the same with it or without)
    const playing = !this.deviceRun && !this.attract && !done;
    // walls
    for (const im of p.impacts) {
      if (im.kind === 'land') {
        // the landing: the springs compress, the camera dips, a thump and a chirp from the tyres; never a crash
        this.car.land(im.speed);
        this.dip.a = Math.min(0.12, 0.016 * im.speed); this.dip.t = 0;
        // (the shake's impulse capped at the old 1.5 m hop's: the bigger hop lands at up to 8 m/s down, and its
        // settle is the dip and the springs, not more jitter)
        this.shake = Math.max(this.shake, Math.min(0.4, im.speed / 14));
        if (!this.attract) this.audio.land(im.speed, Math.abs(p.vx));
        this.hopLog.landV = im.speed; this.hopLog.landMph = Math.abs(p.vx) * MPH;
        continue;
      }
      if (im.speed > 1.2) { this.scrape = Math.min(1, this.scrape + im.speed * 0.08); this.shake = Math.max(this.shake, Math.min(1, im.speed / 14) * (1 - 0.7 * p.lock)); }
      if (im.speed > 3) this.streak = 0;
      if (im.speed > 6) { this.audio.thump(im.speed); this.combo = 1; if (playing) { this.collisions++; this.crashed(); } }
      if (this.mode === 'survival' && playing && im.speed > 17) this.crashEnd('Hit the wall');
    }
    p.impacts.length = 0;
    // traffic
    const view = this.view();
    // each effect ends on its own clock; Focus Time's end in the air holds until touchdown, and one asked for in the air starts there
    for (const id of this.fx.update(dt, this.fxEnded)) { if (id === 'focus' && p.airborne) this.abilityEndHeld = true; else this.endEffect(id); }
    if (!p.airborne && this.abilityEndHeld) this.endEffect('focus');
    if (!p.airborne && this.focusOnLand) { this.focusOnLand = false; this.tryAbility(); }
    if (this.poseT > 0) { this.poseT -= dt; if (this.poseT <= 0) this.car.setPose(null); }
    this.ghostOutStep(dt);
    this.stepStreets(dt);
    const passes = this.passEvents;
    if (this.city) passes.length = 0;
    else this.traffic.step(dt * this.worldScale, view, this.time, passes);
    const nContacts = this.traffic.collide(view, dt, dt * this.worldScale);
    for (let ci = 0; ci < nContacts; ci++) {
      const contact = this.traffic.contacts[ci];
      p.x += contact.nx * contact.depth; p.z += contact.nz * contact.depth;
      if (p.airborne) {
        // in a hop the car is bound to its road (the air step rebuilds x and z from s and d), so the shove out of the
        // other vehicle moves it back along and across the road instead
        const rh = this.path.heading(clamp(p.s, 0, this.path.len)), sinH = Math.sin(rh), cosH = Math.cos(rh);
        p.s = clamp(p.s + (contact.nx * sinH + contact.nz * cosH) * contact.depth, 0, this.path.len);
        p.d += (-contact.nx * cosH + contact.nz * sinH) * contact.depth;
      }
      // (stopped against a car with the pedal held toward it: it gives way, and you go no faster than it does)
      const gives = p.airborne ? 0 : this.traffic.shove(contact, view, p.gear < 0 ? -c.brake : c.throttle, c.steer, dt, this.city?.traffic.passer ?? this.city?.traffic.chaser);
      if (gives) { const over = contact.speed - gives; if (over > 0) p.push(contact.nx * over, contact.nz * over, 0); continue; }
      if (contact.speed <= 0) continue;
      const cl = this.traffic.classes[contact.car.cls];
      const J = (1.2 * contact.speed) / (1 / SPEC.mass + 1 / cl.mass);
      const dvp = J / SPEC.mass, dvc = J / cl.mass;
      const ch = contact.car.h, along = -(contact.nx * Math.sin(ch) + contact.nz * Math.cos(ch));
      const lever = clamp((contact.car.x - p.x) * Math.sin(p.psi) + (contact.car.z - p.z) * Math.cos(p.psi), -2.2, 2.2);
      const side = contact.nx * -Math.cos(p.psi) + contact.nz * Math.sin(p.psi);
      // (crazier Pursuit, 2026-12-21: the twist stops adding up. A rub lasts many steps and each one kicked again, so a
      // light touch with a car that kept pressing spun yours at 10 rad/s, 60 mph backwards; now contact twists the car to
      // TWIST at most)
      const kick = clamp(-lever * side * dvp * 0.22, -TWIST, TWIST);
      // (Locked In: a brush is a brush. It costs you a little speed and no more: the car is not turned and hardly pushed aside)
      const fast = Math.sin(p.psi), ahead = Math.cos(p.psi), firm = contact.speed <= 7 ? p.lock : 0, n0 = contact.nx * fast + contact.nz * ahead;
      if (firm) { const a = n0 * dvp * (1 - 0.5 * firm), b = (-contact.nx * ahead + contact.nz * fast) * dvp * (1 - 0.8 * firm); p.push(a * fast - b * ahead, a * ahead + b * fast, firm >= 1 ? 0 : kick * (1 - firm)); }
      else p.push(contact.nx * dvp, contact.nz * dvp, p.r * kick > 0 ? Math.sign(kick) * Math.max(0, Math.min(Math.abs(kick), TWIST - Math.abs(p.r))) : kick);
      this.traffic.bump(contact.car, dvc * along, this.time);       // pushed along -n: that much faster (or slower) along its lane
      this.shake = Math.max(this.shake, Math.min(1, contact.speed / 12) * (1 - 0.7 * firm));
      this.combo = 1; this.comboT = 0; this.streak = 0;
      // (a patrol car's bumper tap is the chase, not your crash: only a real hit, over 7 m/s, counts against you)
      if (contact.speed > 2 && playing && (!contact.car.cop || contact.speed > 7)) { this.collisions++; this.crashed(); if (!this.testRide) this.profile.add({ collision: 1 }); }
      if (contact.speed > 3) this.audio.crash(contact.speed); else this.audio.thump(contact.speed * 3);
      // (crazier, 2026-12-21: a unit that runs into the back of you as you brake shoves you; it is never your crash)
      const shoved = this.pur.on && !!contact.car.cop && (contact.car.x - p.x) * Math.sin(p.psi) + (contact.car.z - p.z) * Math.cos(p.psi) < -2;
      if (this.mode === 'survival' && playing && contact.speed > 7 && !shoved) this.crashEnd(`Crashed into ${contact.car.cop ? cl.id === 'suv' ? 'a patrol SUV' : cl.id === 'truck' ? 'an armored truck' : 'a patrol car' : cl.id === 'suv' ? 'an SUV' : cl.id === 'semi' ? 'a big rig' : 'a ' + (cl.id === 'truck' ? 'box truck' : cl.id === 'sports' ? 'sports car' : cl.id)}`);
    }
    if (W?.on && nContacts) { for (let i = 0; i < nContacts; i++) this.traffic.back(this.traffic.contacts[i]); W.step(0, p); }      // (standing in the wall: whoever runs into it is stopped behind it, it stays where it is)
    // the SWAT wall (src/game/pursuit/Wall.ts): touch it and the run is over
    if (this.pur.on && !this.attract && !W?.on) { const wall = this.chase.wall.hit(view, dt); if (wall) this.intoWall(wall, playing && !this.over, dt); }     // (a crash earlier in this very step has ended the run already)
    if (IOS_APP && this.crashT > 0 && !this.over && !this.attract) this.crashCard(dt);
    // wrong way?
    let rel = p.psi - this.path.heading(clamp(p.s, 0, this.path.len)); rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    this.wrongWay = Math.abs(rel) > 1.75 && Math.abs(p.vx) > 4;
    // passes: whooshes, and points for clean passes and near misses (once per car, only past moving cars)
    for (const ps of passes) {
      if (!this.attract) this.audio.passBy(ps.rel, Math.max(0.5, ps.gap), this.traffic.classes[ps.car.cls].len > 7);
      // Traffic reports passes before the collision phase. A bump in
      // that same tick cancels the pass, including its profile reward.
      // (one that Clear Path threw aside counts as it did when it changed lanes for you)
      if (this.mode !== 'survival' || !playing || this.over || this.walled || !ps.clean || ps.rel < 3 || (ps.car.v < 10 && !ps.car.toss?.pass) ||
          this.wrongWay || this.chase.idle || ps.car.touched === -1 || this.time - ps.car.touched <= 4) continue;
      ps.car.touched = -1;                         // counted: a car only scores once
      this.overtakes++;
      this.cleared(ps.close);
      if (this.pur.on) this.chase.passed(ps, view);
    }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 1; }
    if (playing && this.pur.on && !this.over && !(IOS_APP && (adHooks.run.hold || this.crashT > 0))) this.pursuitTick(dt, view);
    // distance, the streak and the clocks
    const fwd = Math.max(0, view.v) * dt;
    if (!this.attract && !this.wrongWay && !this.walled) this.distance += fwd;
    if (!this.attract) this.pace = damp(this.pace, Math.max(0, view.v), 1 / 12, dt);
    // (the Golden Ribbon sets you down faster than you came: until you are back at that speed the rest is not yours)
    const own = this.loop ? this.loop.own(Math.abs(p.vx)) : Math.abs(p.vx);
    if (playing) {
      // (the distance that pays is capped at the race tune's pace while the hypercar runs Unleashed)
      this.prof.t += dt; if (!this.wrongWay) { this.prof.dist += fwd; this.prof.paid += this.earnCap > 0 ? Math.min(fwd, this.earnCap * dt) : fwd; }
      this.prof.flush -= dt;
      if (this.unpaid) { this.prof.t = 0; this.prof.dist = 0; this.prof.paid = 0; }   // (a continued run earns nothing)
      if (this.prof.flush <= 0 && !this.testRide) {
        this.prof.flush = 0.5;
        this.earned(this.profile.add({ time: this.prof.t, distance: this.prof.dist, paid: this.prof.paid, speed: own, streak: this.bestStreak, runNearMisses: this.nearMisses, cashMult: this.cashMult }));
        this.prof.t = 0; this.prof.dist = 0; this.prof.paid = 0;
        this.earnedCars();
      }
    }
    this.top = Math.max(this.top, own);
    // the miles, Road Points, the speed bonus and the goals (progress.ts): active driving only
    if (!this.attract && !this.deviceRun) {
      const v = Math.min(own, Math.max(0, view.v));
      const pin = this.pin;                                       // one object reused every step: nothing allocated on the drive path
      pin.mps = v; pin.paid = this.earnCap > 0 ? Math.min(v, this.earnCap) : undefined; pin.driving = playing; pin.auto = this.autoDrive || this.pilot.on; pin.wrongWay = this.wrongWay; pin.controls = c; pin.tier = this.trafficTier;
      if (!this.unpaid) {
        const s = this.progress.s, before = s.miles;
        this.progress.tick(dt, pin);
        if (playing) this.rewardsDrive.drive(s, before, this.wrongWay);
      }
    }
    if (playing && this.streetChase) {
      if (!this.over && this.distance >= this.streetChase.route.metres) {
        if (this.manualPlay) played('escape');
        this.endRun('Escaped in Anaheim');
      }
      return;
    }
    if (playing && this.tag) this.tagStep(dt);
    if (playing && this.outing) {
      const run=this.outing;
      if (!this.city || this.autoDrive) this.exitActivity();
      else {
        const red=run.route.kind==='sprint' && !p.airborne && p.speed<.1 && this.city.sprintRed(this.path,p,this.traffic.cars);
        run.step(dt,p,c.throttle,this.earnCap,this.unpaid,red);
        if (run.finished) this.settleActivity(run);
      }
    }
    if (playing && !this.loop?.borrowed) this.scoreStep(dt);
    if (playing) {
      if (this.mode === 'survival') {
        const vx = Math.min(p.vx, own);
        if (vx > FAST && !this.wrongWay) { this.streak += dt; this.bestStreak = Math.max(this.bestStreak, this.streak); }
        else this.streak = 0;
        const goal = this.highlights.chase(this.overtakes, this.streak, this.combo);
        if (goal && !this.over) this.ev.toast(goal, 'good');
        const band = vx > FAST ? 1 + (vx - FAST) / 22 : 0.2;
        if (!this.chase.idle) this.score += fwd * 0.1 * band * (1 + Math.min(this.streak, 60) / 30);
      }
      if (this.mode === 'free') {
        const hadErrand = !!this.errand;
        this.errandTick(dt);
        const clean = this.highlights.cruise(fwd, this.collisions, this.wrongWay);
        if (clean && !hadErrand) this.ev.toast(clean === 1 ? 'One clean mile' : `${clean} clean miles`, 'good');
      }
    }
  }

  // what a clean pass pays, or a near miss (a car's, the SWAT wall's)
  private cleared(close: boolean) {
    this.comboT = 4;
    if (close) this.nearMisses++;
    if (!this.unpaid) this.earned(this.profile.add(close ? { nearMiss: 1, runNearMisses: this.nearMisses, cashMult: this.cashMult } : { cleanPass: 1, cashMult: this.cashMult }));
    const pts = Math.round((close ? 250 : 100) * this.combo);
    this.score += pts;
    this.ev.toast(close ? `Near miss +${pts}` : `Clean pass +${pts}`, 'good');
    this.combo = Math.min(8, this.combo + (close ? 1 : 0.5));
  }

  // The SWAT wall does not give: the car stands within half a second, whatever it hit it at, and the run is over (on Easy too: this is
  // no crash that is forgiven). One end for both, a bust's way: the app's continue puts you back past it
  private walled = false; private wallFree = 0;      // (wallFree: the run's time until which it ends nothing, after a continue)
  private wreck?: WallWreck;                         // how the car comes to its stand there, and what flies (pursuit/wreck.ts)
  private crashT = 0;                                // (the app build) s of the crash still to be seen before the continue card
  private unwreck() { this.walled = false; this.crashT = 0; this.wreck?.stop(); }
  private intoWall(w: Wall, playing: boolean, dt: number) {
    const p = this.phys, k = this.chase.wall.touch, v = Math.abs(p.vx), q = this.view();
    p.x += k.nx * k.depth; p.z += k.nz * k.depth;
    if (k.speed > 0) p.push(k.nx * k.speed, k.nz * k.speed, 0);
    if (!playing || this.time < this.wallFree) return;
    this.chase.burn.out(); this.walled = true; w.hit = true; this.combo = 1; this.comboT = 0; this.collisions++; this.crashed(); if (!this.testRide) this.profile.add({ collision: 1 });
    const W = this.wreck ??= new WallWreck(); W.begin(w, p, this.path, q.rel, q.wx * Math.sin(q.psi - q.rel) + q.wz * Math.cos(q.psi - q.rel), q.vd, dt, q.len, q.wid); if (this.chaseMarks) this.chaseMarks.ground.swat.wreck = W;
    // (driven into its front the car is never drawn inside it: it is at the wall from this very step)
    W.step(0, p); if (!W.side) this.car.teleport(p);
    if (!REDUCED_MOTION) this.car.nod((W.side ? 0.5 : 1.7 * W.hard) * W.nose);      // (nose down, or the tail where that hits; the springs bring it back)
    if (!REDUCED_MOTION) this.shake = 1;
    this.audio.crash(25); this.audio.thump(12); this.scrape = 1;
    if (IOS_APP) {
      const sn = adHooks.run.snap, S = CHASE.swat;
      sn.path = this.path; sn.s = w.s + S.long + S.past; sn.d = this.path.laneCenter(2); sn.v = v; sn.ok = true;
      if (!adHooks.run.offered && adHooks.bust) { this.crashT = WRECK.card; return; }      // (the crash first, then the card)
    }
    this.endRun(WALLED);
  }
  // a step of it: the car on its way to a stand, the scrape along the barriers, the tail coming down
  private wreckStep(W: WallWreck, dt: number) {
    const t = W.t; W.step(dt, this.phys); this.phys.impacts.length = 0;
    if (W.side && W.v > 4) this.scrape = 1;
    if (t < 0.2 && W.t >= 0.2) this.audio.thump(W.side ? 5 : 8);
  }
  // (the app build) the crash has been seen: the game holds for the continue card, or, where no ad is ready, the run ends as it does on the web
  private crashCard(dt: number) {
    if (IOS_APP && (this.crashT -= dt) <= 0) {
      this.crashT = 0;
      if (adHooks.bust?.(WALLED)) { this.drops.settle(); adHooks.run.offered = adHooks.run.hold = true; this.audio.suspend(); }
      else this.endRun(WALLED, WRECK.rest * 1000);
    }
  }
  // the continue's lane at `s`, at `v` m/s: the one asked for where nobody is near in it, else the one with the most room in time; where
  // every lane is taken those on the spot are gone (nobody sees it: the ad has just closed)
  private landing(path: Path, s: number, want: number, v: number) {
    // (never into the far left lane with a SWAT wall in the next 12 s of driving, at this heat's pace at least)
    if (want === 0 && path.lanes > 1 && this.chase.wall.list.some((w) => w.live && w.path === path && w.s + CHASE.swat.long > s && w.s - s < 12 * Math.max(v, FLOOR_MPH[this.pur.heat] / MPH))) want = 1;
    const T = this.traffic, at = path.at(s, path.laneCenter(want)); let lane = want, most = -1;
    for (let k = 0; k < path.lanes; k++) {
      const i = (want + k) % path.lanes; let room = 9; if (i === 0 && k) continue;      // (the far left is the walls' lane)
      for (const c of T.cars) {
        if (c.path !== path || Math.abs(c.d - path.laneCenter(i)) > 2.4 && !(c.t >= 0 && c.to === i)) continue;
        const ds = c.s - s, dv = (v - c.v) * Math.sign(ds), gap = Math.abs(ds) - 4 - T.classes[c.cls].len / 2;
        room = Math.min(room, gap < 4 ? 0 : dv > 0.5 ? gap / dv : 9);
      }
      if (!k && room > 4) return want;
      if (room > most) { most = room; lane = i; }
    }
    if (most < 1.5) T.clearAround(at.x, at.z, 60);
    return lane;
  }

  // Pursuit's clock: the heat, the patrol cars it sends, the Busted rule and the points for staying ahead
  private copTune() {
    const h = this.pur.heat;
    // (`top` is 1.22 times what it was until 2026-12-21, as the cars' own: 62 + 8 a heat, 158 to 228 mph, now 192 to 278)
    // (`close` is 10 + 3 a heat as it was, but 17 at Heat 3, not 19: with the units' harder pull of 2026-12-21 a Heat 3 run
    // of the bench's bot lasted 299 s against 431 s before; at 17 it lasts 379 s, at 15 611 s)
    this.traffic.cop = { close: h === 3 ? 17 : 10 + 3 * h, top: 76 + 9.7 * h, ramEvery: Math.max(4, 14 - 2 * h), ease: this.pilot.on ? DROPS.autopilot.ease : 0 };
  }
  private get manualPlay() {
    return !this.deviceRun && !this.attract && !this.paused && !this.autoDrive && !this.pilot.on && !this.wrongWay &&
      !this.unpaid && this.progress.recentDriverInput;
  }
  // the speed shown to hold: the heat's floor on the freeway (over it, neither rule fills the meter); the street chase's own pace
  private get pursuitPace() { return this.streetChase ? 4 + this.pur.heat : this.floorMph; }
  /** the minimum speed now, mph: the heat's own, or Heat 6's (CHASE.six) */
  private get floorMph() { return this.chase.six ? CHASE.six.mph : FLOOR_MPH[this.pur.heat]; }
  // the floor's state for the HUD: the floor (mph, 0: none here), whether it is off for now, and the grace left while under it
  get floorState() {
    const P = this.pur;
    if (!P.on || this.streetChase || this.attract) return { floor: 0, off: false, under: false, grace: -1 };
    const off = this.floorOff, under = !off && this.chase.burn.left <= 0 && Math.abs(this.phys.vx) < this.floorMph / MPH;
    return { floor: this.floorMph, off, under, grace: under && P.under > 0 ? Math.max(0, this.graceNow - P.under) : -1 };
  }
  private get graceNow() { return this.chase.six ? CHASE.six.grace : this.floorGrace[this.pur.heat]; }
  // (tests) false: no minimum speed, for the suite's checks of other things that drive a Pursuit slowly with the patrol off
  floorRule = true;
  // (tests) Heat 5's traffic speed: HEAT5_TRAFFIC; tests/max-heat.mjs --pace5= measures other values with it
  heat5Traffic = HEAT5_TRAFFIC;
  // (tests) Heat 4's traffic speed: HEAT4_TRAFFIC; tests/max-heat.mjs --pace4=
  heat4Traffic = HEAT4_TRAFFIC;
  // (tests) the grace per heat: FLOOR_GRACE_S; tests/max-heat.mjs --grace5= measures another Heat 5 grace with it
  floorGrace = FLOOR_GRACE_S.slice();
  private hudChase() {
    const X = this.chase, b = X.bar, l = X.radio.line, p = this.phys, w = X.wall.next(this.view());
    return { six: X.six, bar: b.frac, held: b.held, worth: this.streetChase ? 0 : X.worth, idle: X.idle, losing: b.losing, radio: l ? `${l.from}: ${l.text}` : '', said: written(X.radio.id), haz: X.hazard(this.view(), this.traffic), wall: w?.called ? Math.max(0, w.s - p.s - SPEC.halfL) / Math.max(8, p.vx) : -1, flat: X.tyres.flat, nitro: X.burn.left, link: X.burn.link, lit: X.light.state === 'locked', jets: X.jets.called ? Math.max(0, X.jets.in(X.t)) : -1 };
  }
  private hudFloor() { const f = this.floorState; return { floor: f.floor, floorOff: f.off, floorUnder: f.under, floorGrace: f.grace }; }
  // near a road's end, on a return loop or off the freeway (FLOOR_END_M): the game slows the car there, so no floor
  private get floorRoadEnd() {
    const path = this.path;
    return path instanceof FreewayReturn || !path.main || (!path.next && path.end - this.phys.s < FLOOR_END_M);
  }
  private get floorOff() {
    const P = this.pur;
    return !this.floorRule || P.t < (IOS_APP ? Math.max(FLOOR_START_S, adHooks.run.graceUntil) : FLOOR_START_S) || P.free > 0 || this.fx.on() || this.pilot.on;
  }
  private pursuitTick(dt: number, view: PlayerView) {
    const P = this.pur, p = this.phys, street = this.streetChase, X = this.chase;
    P.t += dt;
    // the heat (src/game/pursuit/): its bar fills with time, faster for driving like you mean it; the police, the spikes, the
    // nitro and what is overhead go with it. (A check that sets the heat moves the bar; one that holds the patrol off,
    // spawnT far out, holds all of it off.)
    P.spawnT -= dt;
    const held = P.spawnT > 20;
    if (P.heat !== X.heat) X.setHeat(P.heat);
    X.pilot = this.pilot.on; X.squad.fair = X.pilot ? this.pilot.fair : null;
    // (on Anaheim's streets the same ladder, scaled: a unit joins only out of the player's sight, never in a camera that looks back)
    const unseen = !this.input.c.lookBack && this.cam !== 'free' && this.cam !== 'cinematic' && this.camBlend >= 1;
    X.clear = !!this.loop?.seeking; X.bare = !!this.loop?.bare(P.heat, X.bar.held); X.wall.slow = this.fps > 0 && this.fps < CHASE.swat.fps;
    const went = street ? X.tickStreet(dt, view, this.traffic, this.net, this.pickups, street, unseen && P.spawnT <= 0, held)
      : X.tick(dt, view, this.traffic, this.net, this.pickups, this.floorMph / MPH, held, this.floorRoadEnd || !!this.loop?.live);
    // Founders' Road's chase (progress.ts): your own driving only, never Auto-drive or a run an ad continued. The heat it
    // reached counts, not the one it cooled to since
    // (nor the Autopilot's seconds: they are taken off the clock)
    if (!this.autoDrive && !this.pilot.on && !this.attract && !this.unpaid) this.progress.chase(P.t - this.drops.driven, X.bar.peak);
    if (went) {
      if (went > 0 && this.manualPlay && view.v > 0) played('heat');
      P.heat = X.heat; P.under = 0; this.copTune();
      if (went > 0) { P.free = Math.max(P.free, FLOOR_HEAT_UP_S); this.audio.thump(4); }
    }
    const cops = this.traffic.cops;
    P.block = 0;
    for (const c of cops) if (c.blockFor && c.path === view.path && c.s > view.s) {
      P.block = c.s - view.s; P.lane = c.lane + 1;
    }
    // (a unit on your road and level: one on the other carriageway or a deck above or below is not on you)
    let near = 1e9;
    for (const c of cops) if (c.path === view.path && Math.abs(c.y - (view.y - view.altitude)) < 3) near = Math.min(near, Math.hypot(c.x - p.x, c.z - p.z));
    P.near = near < 1e8 ? near : -1;
    if (this.highlights.evade(dt, P.near, !this.wrongWay && view.v > 10)) {
      // A short breather before reinforcements. Existing units still drive normally. (Not for a new heat's own unit: it is
      // on the road within CHASE.bar.arrive s whatever happens; at the speeds of 2026-12-25 the two met in 1 run of 100)
      if (!X.squad.fresh) X.squad.spawnT = Math.max(X.squad.spawnT, 4); X.streets.spawnT = Math.max(X.streets.spawnT, 4);
      if (this.manualPlay) played('escape');
      this.ev.toast('Lost the tail', 'good');
    }
    // the nearest unit on your tail (behind you on your road, within 150 m): it opens the rear view (renderRearView)
    let tail = 1e9;
    for (const c of cops) if (c.path === view.path && c.s < view.s && Math.abs(c.y - (view.y - view.altitude)) < 3) tail = Math.min(tail, view.s - c.s);
    P.tail = tail <= 150 ? tail : -1;
    // the pace: under it with a unit on you, the Busted meter fills (from just under the pace in BUST_S, at a standstill
    // in half that); over it, or clear of the unit, it drains
    // (with the floor, 2026-12-20: the unit's pace is never over the floor, so over the floor shown, nothing fills it)
    // (crazier, 2026-12-21: the heat climbs every ten seconds now; for the free seconds after it rises the unit's pace is still the last heat's)
    const ph = P.heat > 1 && !X.bar.cooled && X.bar.since < FLOOR_HEAT_UP_S ? P.heat - 1 : P.heat;
    const pace = (street ? this.pursuitPace : Math.min(PACE_MPH[ph], FLOOR_MPH[ph])) / MPH, v = Math.abs(p.vx);
    const burning = X.burn.left > 0;                             // (nobody is too slow while the nitro burns)
    const copSlow = !burning && !this.drops.spared && !street?.waiting && near < (street ? 16 : CHASE.bustM[P.heat]) && v < pace && P.t > (IOS_APP ? Math.max(BUST_GRACE, adHooks.run.graceUntil) : BUST_GRACE);
    // the floor (FLOOR_MPH): time under it counts while it applies; past the heat's grace, the meter fills
    P.free = Math.max(0, P.free - dt);
    // Heat 5's traffic (HEAT5_TRAFFIC), and Heat 4's (HEAT4_TRAFFIC): faster, easing in over the bar's last stretch before
    // the heat (CHASE.paceIn), so the road is already moving when the new floor comes
    this.traffic.heatPace = street ? 1 : X.pace(this.heat4Traffic, this.heat5Traffic); this.traffic.share = street ? 1 : X.thin;
    // a road's end (FLOOR_END_M): free while there and FLOOR_ROAD_END_S after
    if (!street && this.floorRoadEnd) P.free = Math.max(P.free, FLOOR_ROAD_END_S);
    const floor = street ? 0 : this.floorMph / MPH, off = this.floorOff, under = floor > 0 && v < floor && !off && !burning;
    P.under = under ? P.under + dt : off || !floor ? 0 : Math.max(0, P.under - FLOOR_UNDER_DECAY * dt);
    const floorSlow = under && P.under > this.graceNow;
    const slow = copSlow || floorSlow;
    // (the app build: where the car last was clear of the meter, for a continue after a bust)
    if (IOS_APP && P.bust <= 0 && !slow && P.under <= 0 && this.path === view.path) { const sn = adHooks.run.snap; sn.path = this.path; sn.s = p.s; sn.d = p.d; sn.v = p.vx; sn.ok = true; }
    P.warnT -= dt;
    if (slow) {
      P.cause = copSlow && floorSlow ? 'both' : copSlow ? 'unit' : 'floor';
      if (P.bust <= 0 && P.warnT <= 0) { P.warnT = 12; this.ev.toast(`Hold ${this.pursuitPace}+ mph · Too slow${copSlow ? ': a unit is on you' : ''}`, 'bad'); }
      const ref = floorSlow ? floor : pace, rate = (1 + Math.max(0, ref - v) / ref) * (street ? 1 : CHASE.bust[P.heat]);
      P.bust += dt * rate;
      P.left = Math.max(0, (BUST_S - P.bust) / rate);    // time to a bust if you hold this speed
    } else if (X.tyres.flat > 0 && !this.drops.spared && near < X.onYou(CHASE.bustM[P.heat]) && !street?.waiting) {   // (never while a red light holds you)
      // on the rims with a unit on you: the meter creeps up, never past its share (spikes alone never end a run)
      P.left = 0; P.cause = 'unit'; P.bust = X.meter(dt, P.bust, near, BUST_S, X.onYou(CHASE.bustM[P.heat]));
    } else {
      P.left = 0;
      P.bust = Math.max(0, P.bust - dt * 1.5);
    }
    if (P.bust >= BUST_S) {
      P.bust = BUST_S;
      // the app build: the opt-in continue card, once per run (src/ads/AdLayer.tsx); the game holds until it is answered
      if (IOS_APP && !adHooks.run.offered && adHooks.bust?.()) { this.drops.settle(); adHooks.run.offered = true; adHooks.run.hold = true; this.audio.suspend(); return; }
      this.endRun('Busted'); return;
    }
    // the music: the second track while a unit is within 60 m or the meter is up; back to the first once clear of 110 m
    this.scoreHot = P.bust > 0 || (this.scoreHot ? near < 110 : near < 60);
    this.soundtrack.setIntensity(this.scoreHot ? 1 : 0);
    // Heat 5's own song (owner, 2026-12-29): it hits when the shout and the driver's line are over, and loops for as long as Heat 5 lasts
    this.heat5For = P.heat >= 5 ? this.heat5For + dt : 0;
    if (P.heat >= 4) this.soundtrack.prepareHot();
    if (X.bar.held > 25) { this.soundtrack.prepareHot(1); this.audio.prepareSix(); }
    const shout = (this.audio.pursuit?.shouting ?? 0) > 0.05, hold = shout && this.soundtrack.hot;
    // (Heat 6's comes in when its voice is done; Heat 5's stays on under that voice, low, so the chase's two are not decoded for three seconds)
    this.soundtrack.setHot(this.heat5For > 0.4 && (!shout || hold), X.six && !hold ? 1 : 0);
    if (hold !== this.hotLow) { this.hotLow = hold; this.soundtrack.duck(hold ? 0.4 : 1); }
    if (street) return;
    this.score += dt * X.rate;                                   // (8 a second for each heat; at Heat 5 worth more while a unit is close behind)
    // the pickups on the road ahead (pickups.ts): one driven through goes in hand, unless one is held already
    const took = this.pickups.tick(dt, view, this.traffic, this.net, this.held !== null);
    if (took) { this.held = took; this.audio.pickup(); if (!this.ev.power?.(took)) this.ev.toast(`${ABILITIES[took].name}: tap the round key or F to use it`, 'good'); }
    this.drops.quiet = !!this.loop?.calm;
    this.drops.tick(dt, p, view, this.traffic, this.net, this.pickups, P.heat);
    if (this.loop?.tick(dt, view, this.loopWorld())) this.loop.take(p, this.loopWorld());
  }

  // ------------------------------------------------------------------------------------------ the two finds (pursuit/Drops.ts)
  /** (tests) the Autopilot takes the wheel here and now, without its ring */
  pilotTake() { this.drops.take(this.traffic); }
  // what the finds just did: its sound, and what the car is while the Autopilot drives it
  private dropEvent(e: DropEvent, n: number) {
    if (e === 'take') {
      this.phys.handling = DROPS.autopilot.handling;
      if (!REDUCED_MOTION) this.fovKickT = 0;
      this.audio.autopilot(true); this.chase.radio.say('pilot', this.chase.t); this.ev.power?.('pilot');
    } else if (e === 'gem' || e === 'silver') { this.audio.gem(n, e === 'gem'); return; }
    else if (e === 'hand') { this.audio.autopilot(false); return; }
    else if (e) {
      this.phys.handling = this.settings.handling;
      if (this.pur.on) { this.pur.free = Math.max(this.pur.free, DROPS.autopilot.free); this.pur.under = 0; }
      if (e === 'brake' || e === 'steer') this.audio.autopilot(false);
    }
    this.copTune();
  }
  /** seen from the driver's seat (what comes up to the windscreen shrinks before it) */
  private get seatView() { return (this.cam === 'cockpit' || this.cam === 'free') && !this.photo; }
  private dropsFrame() {
    const seat = this.seatView;
    this.drops.frame(this.camera, 1 - this.env.daylight, !this.attract && this.mode === 'survival' && !this.city, REDUCED_MOTION, this.phys.s, seat ? this.car.steeringWheel : null, seat);
  }

  // ------------------------------------------------------------------------------------------ the Golden Ribbon (pursuit/loop/)
  private loopAt: LoopWorld | null = null;
  private loopWorld() {
    const o = this.loopAt ??= { net: this.net, T: this.traffic, X: this.chase, busy: false, top: 0, open: (path, s, d, len) => !this.structureOver(path, s, d, len) };
    o.net = this.net; o.T = this.traffic; o.busy = this.pilot.on || this.autoDrive || this.drops.ring.live || this.phys.airborne; o.top = this.chase.top;
    return o;
  }
  // its music, made (as its picture) behind the loading screen of a run that may meet it
  private loopHear() { const S = this.loopSound ??= new LoopSound(); S.setVolume(this.settings.pursuitMusic); S.make(this.audio.context, this.audio.scoreBus); }
  /** (tests) the ribbon ahead of you, here and now; false where the road has no room for it */
  loopNow(ahead = 480, more = 0) {
    const L = this.loop, p = this.path, lane = Math.floor((p.lanes - 1) / 2);
    L.ready(REDUCED_MOTION, L.look ? undefined : () => new LoopLook(L.laid!.n)); this.loopHear();
    if (this.phys.s + ahead + L.laid!.shape.long + more + 700 > p.end) return false;
    L.chosen = true; L.put(p, this.phys.s + ahead, lane, more, ahead);
    return true;
  }
  // (view(), for the traffic below, in the same object every step)
  private loopEye: PlayerView | null = null;
  private loopView() {
    const p = this.phys, o = this.loopEye ??= this.view(), rel = p.psi - this.path.heading(clamp(p.s, 0, this.path.len)), r = Math.atan2(Math.sin(rel), Math.cos(rel)), sf = Math.sin(p.psi), cf = Math.cos(p.psi);
    o.path = this.path; o.s = p.s; o.d = p.d; o.v = p.vx * Math.cos(r); o.vd = -p.vx * Math.sin(r); o.rel = r; o.len = SPEC.halfL * 2; o.wid = SPEC.halfW * 2; o.x = p.x; o.y = p.y; o.z = p.z; o.psi = p.psi;
    o.wx = sf * p.vx; o.wz = cf * p.vx; o.px = p.px; o.pz = p.pz; o.ppsi = p.ppsi; o.altitude = p.altitude;
    return o;
  }
  // up there: the ribbon carries the car, the traffic drives on below, the chase's clock waits
  private loopStep(dt: number) {
    const p = this.phys, X = this.chase, P = this.pur;
    // (the run ended up here: everything stands still behind the card, and the engine falls to its idle)
    if (this.loop.halted) { p.vx *= Math.exp(-dt * 3); p.rpm += (SPEC.idle - p.rpm) * (1 - Math.exp(-dt * 3)); this.car.snapshot(p, dt, this.path); return; }
    this.loop.step(dt, this.input.c.steer, p, this.loopWorld());
    this.car.snapshot(p, dt, this.path);
    this.passEvents.length = 0;
    this.traffic.step(dt * this.worldScale, this.loopView(), this.time, this.passEvents);
    X.radio.tick(dt); this.wrongWay = false; P.near = P.tail = -1; P.bust = P.under = P.block = 0;
    const U = this.traffic.cops; for (let i = 0; i < U.length; i++) if (!U[i].order) this.loop.stay(U[i], 0, 0);
  }
  private loopEvent(e: LoopEvent, n: number) {
    const P = this.pur, X = this.chase, S = this.loopSound;
    if (e === 'gem' || e === 'silver') { this.audio.gem(n, e === 'gem'); return; }
    if (e === 'come') { S?.play(); this.soundtrack.duck(0); }
    else if (e === 'take') {
      this.drops.off(); this.pilot.coast = -1; X.burn.left = 0; X.tyres.reset(); this.endAbility();
      if (REDUCED_MOTION && this.cam !== 'chase') { this.glide(); this.chaseFwd.set(Math.sin(this.phys.psi), 0, Math.cos(this.phys.psi)); this.chasePos.copy(this.camera.position); }
      this.combo = 1; this.comboT = 0; S?.lift(); this.ev.power?.('loop'); if (!REDUCED_MOTION) this.fovKickT = 0;
    } else if (e === 'pad') S?.push();
    else if (e === 'fly') S?.fly(LOOP.ride.slow);
    else if (e === 'land') {
      // back in it: Heat 5 as it was, everybody hunting again
      P.free = Math.max(P.free, LOOP.after.free); P.under = P.bust = 0; X.bar.lost = 0; X.squad.off(this.traffic); X.squad.spawnT = LOOP.after.units;
      for (const c of this.traffic.cops) { c.order = null; }
      this.car.land(3); this.dip.a = 0.05; this.dip.t = 0; this.audio.land(4, this.phys.vx); this.audio.thump(5);
      X.radio.say('down', X.t);
      if (REDUCED_MOTION && this.cam !== 'chase') this.glide();
    }
    if (e === 'still') { S?.stop(1.5); return; }
    if (e === 'off') this.glideFrom = null;
    if (e === 'land' || e === 'miss' || e === 'off') { S?.stop(e === 'off' ? 0.3 : 1.6); this.soundtrack.duck(1); }
    if (e === 'miss' && this.testRide) this.loopHear();             // (a test ride's comes again)
  }
  private loopFrame(dt: number) {
    const L = this.loop;
    if (!L.mode) return;
    L.frame(this.paused ? 0 : dt, this.camera.far, Math.max(1 - this.env.daylight, L.violet), !!this.style, REDUCED_MOTION, !this.attract && this.mode === 'survival' && !this.city);
    if (!this.paused) this.loopSound?.update();
  }

  // Heat 6 (CHASE.six): the comic page stops the drive for `comicT` s, over the frame it stopped on
  comicT = 0; private comicWant = false;
  private get noBrakes() { const X = this.chase; return X.six && this.pur.on && !this.over && !this.attract && !X.ends && !this.pilot.on && !this.streetChase; }
  private endComic() { this.comicWant = false; if (this.comicT !== 0) { this.comicT = 0; this.ev?.comic?.(null, 0); } }
  private comicShot() {
    this.comicWant = false;
    const el = this.renderer.domElement, k = Math.min(1, 640 / Math.max(el.width, el.height)), c = document.createElement('canvas');
    c.width = Math.round(el.width * k); c.height = Math.round(el.height * k);
    const g = c.getContext('2d'); if (!g) return;                          // (no memory for a picture: the drive just goes on)
    g.drawImage(el, 0, 0, c.width, c.height); this.comicT = CHASE.six.comic; this.ev.comic?.(c, CHASE.six.comic);
  }
  // what the chase just did (src/game/pursuit/Chase.ts): its noise, its shake, and what it costs you
  private chaseEvent(e: ChaseEvent, info: string) {
    const P = this.pur, p = this.phys;
    if (e === 'hit') {
      P.free = this.chase.caught ? CHASE.spikes.againFree : Math.max(P.free, CHASE.spikes.free); P.under = 0;
      this.combo = 1; this.comboT = 0; this.streak = 0;
      if (!REDUCED_MOTION) this.shake = Math.max(this.shake, 0.6);
      this.audio.thump(12); this.audio.chaseSound('burst'); this.scrape = 1;
    } else if (e === 'nitro' || e === 'chain') {
      if (!REDUCED_MOTION) this.fovKickT = 0;
      this.audio.pickup(); this.audio.chaseSound('fire', this.chase.burn.link); this.ev.power?.('nitro');
    } else if (e === 'gold') this.audio.pickup();
    else if (e === 'six') {
      P.free = Math.max(P.free, CHASE.six.free); P.under = P.bust = 0;
      this.comicWant = !!this.ev?.comic; if (!REDUCED_MOTION) this.fovKickT = 0;
      this.audio.chaseSound('six'); if (!this.comicWant) this.audio.chaseSound('flyover');
    }
    else if (e === 'boom') {
      this.audio.chaseSound('boom');
      if (!REDUCED_MOTION) this.shake = Math.max(this.shake, CHASE.jets.shake);
      p.r += (this.chase.jets.passes % 2 ? 1 : -1) * CHASE.jets.kick;
      this.audio.thump(16);
    }
    else if (e === 'past') {
      // the SWAT wall goes by: its gust, and a near miss of it is one
      const gap = +info, near = gap < CHASE.swat.shave;
      this.audio.passBy(p.vx, Math.max(0.5, gap), true);
      if (near && !this.wrongWay && !this.chase.idle) { if (!REDUCED_MOTION) this.shake = Math.max(this.shake, 0.35); this.audio.thump(4); this.cleared(true); }
    }
  }

  // the phone's "Set it up" on an errand: the next Free Drive on its freeway carries it
  setErrand(job: ErrandJob | null) { this.pendingErrand = job; }
  // at a Free Drive's start: the errand's sign is the first ahead on this carriageway whose text names its exit
  private startErrand(m: Path, s0: number) {
    const j = this.pendingErrand; this.pendingErrand = null; this.errand = null;
    if (!j || j.road !== m.label) return;
    const want = j.exit.toLowerCase();
    const sign = this.net.signs.filter((g) => g.path === m && g.s > s0 + 200 && g.text.join(' / ').toLowerCase().includes(want)).sort((a, b) => a.s - b.s)[0];
    if (!sign) { this.ev.toast(`No ${j.exit} exit ahead on ${m.label}`, 'bad'); return; }
    this.errand = { job: j, sign, t: j.seconds };
    this.ev.toast(`Errand: ${j.what}. Take the ${j.exit} exit · ${fmtClock(j.seconds)}`, 'info');
  }
  private errandTick(dt: number) {
    const e = this.errand;
    if (!e || this.attract || this.over || this.mode !== 'free') return;
    e.t -= dt;
    if (e.t <= 0) {
      this.errand = null;
      this.ev.toast('Too late. The errand is off. Keep driving, or try it again from the phone.', 'bad');
    } else if (this.path === e.sign.ramp) {
      this.errand = null;
      if (this.unpaid) return;
      const msg=settleErrand(this.profile.p,this.profile.level,e.job.key);
      if (!msg) return;
      const level=this.profile.reward(msg.xp ?? 0,msg.credits ?? 0);
      const who=characterById(msg.from)?.name ?? msg.from;
      this.ev.toast(`Delivered for ${who} · +${(msg.credits ?? 0).toLocaleString()} cash · ${fmtClock(e.t)} to spare`, 'good');
      if (level) this.ev.toast(`Level ${level}`, 'good');
    }
  }

  // story jobs (the phone's Messages): what this run met is paid now, and the results screen lists it
  private settleJobs(r: RunFacts): Result['jobs'] {
    if (this.attract) return undefined;
    const paid = settle(this.profile.p, this.profile.level, r);
    if (!paid.length) return undefined;
    let lvl: number | null = null;
    for (const m of paid) { lvl = this.profile.reward(m.xp ?? 0, m.credits ?? 0) ?? lvl; this.ev.toast(`${characterById(m.from)?.name ?? 'Job'}: job done · +${(m.credits ?? 0).toLocaleString()} cash`, 'good'); }
    this.profile.save();
    if (lvl) this.ev.toast(`Level ${lvl}`, 'good');
    return paid.map((m) => ({ from: characterById(m.from)?.name ?? m.from, job: m.job ? jobText(m.job) : '', credits: m.credits ?? 0 }));
  }

  // level-ups and achievements, as they happen
  private earned(e: Earned) {
    if (this.attract) return;
    if (e.levelUp) this.ev.toast(`Level ${e.levelUp}`, 'good');
    for (const a of e.unlocked) this.ev.toast(`Achievement: ${a}`, 'good');
  }

  private get runRoad() { return this.city ? this.path.label : this.lastMain?.label ?? ''; }

  private endRun(reason: string, wait = 1200) {      // (wait: ms to the results card)
    if (this.over) return;                             // (two patrol cars, or a car and a wall, touched in one step: the run ends once)
    this.stopMile();
    this.drops.off(); this.loop.halt(); this.loopSound?.free(); this.drops.settle();     // (up on the ribbon the run ends there, the picture still)
    this.over = true; this.endCard = false; this.autoDrive = false; this.chase.burn.out();
    this.soundtrack.stop(1.5);
    const test = TEST_RIDE && this.testRide;
    if (!test) this.profile.endRun();
    const score = Math.round(this.score);
    // the app build: a run continued with an ad goes on no board and counts for no best (CLAUDE.md "Ads")
    const cont = IOS_APP ? adHooks.run.continued : false;
    const streetGoal = this.streetChase?.route.metres;
    const unranked = cont || test || !!streetGoal;
    const best = this.bestScore(), newBest = !unranked && score > best;
    if (newBest) saveBest(this.mode, score);
    const run = this.runFacts(score, Date.now());
    const board = unranked ? { mode: this.mode, runs: savedBoard(this.mode), rank: 0 } : recordRun(run, this.bests.held?.when);
    const bests: RunBests = unranked ? { kind: this.bests.diff ? 'minute' : 'drift', diff: this.bests.diff, board: this.bests.board, value: 0, counted: false, why: TEST_RIDE && test ? 'Loop ride: nothing is saved' : streetGoal ? 'Unranked Anaheim challenge' : 'Continued with an ad, so this run is not on the leaderboard and counts for no best.', placed: null } : this.finishScores();
    if (unranked) this.bests.banked = true;
    const jobs = unranked ? undefined : this.settleJobs({ mode: this.mode, score, distance: this.distance, top: this.top, road: run.road });
    this.errand = null;
    if (!test) this.progress.save();
    const pd = this.progress.runDelta(), fnd = this.progress.founders();
    if (!cont && !this.deviceRun && !this.attract && this.mode === 'free') this.rewardsDrive.finish(pd.miles, this.collisions);
    const hi = this.highlights;
    const highlights = this.pur.on
      ? { pursuit: { heat: this.pur.heat, time: this.pur.t, goals: hi.goals, combo: hi.combo, evaded: hi.evaded, goal: hi.next() } }
      : { bestClean: hi.bestClean };
    // Freeze this run before the result animation. A restart or a return
    // to the menu during the delay must not open an old card in a new run.
    const id = this.starts;
    const result: Result = {
      mode: this.mode, score, distance: this.distance, overtakes: this.overtakes, top: this.top,
      reason, road: run.road, best: test ? best : Math.max(best, score), newBest, time: this.time,
      nearMisses: this.nearMisses, bestStreak: this.bestStreak, collisions: this.collisions,
      board, jobs, bests, streetGoal,
      progress: { miles: pd.miles, points: pd.points, cash: pd.cash, founders: HYPERCAR_MYSTERY || (this.hypercarFrom && !fnd.earned) ? '' : fnd.text, badges: this.progress.badges() },
      ...highlights, ...(cont ? { adContinued: true } : {}), ...(test ? { testRide: true } : {}), ...this.runCar(),
    };
    setTimeout(() => {
      if (this.starts !== id || !this.over || this.attract) return;
      // (what the wallet took of the run's gems is known by now)
      const f = this.drops.finds.run; if (f.gems || f.cash) result.found = { ...f };
      this.ev.over(result);
      this.endCard = true; this.publish();
      if (IOS_APP) adHooks.results?.({ mode: this.mode, deviceRun: !!this.deviceRun, rewarded: adHooks.run.continued || adHooks.run.watched });
    }, wait);
  }

  private runFacts(score: number, when: number): Run {
    const run: Run = { mode: this.mode, model: this.driving, wrap: ultraSlot('paint'), score, distance: Math.round(this.distance), top: Math.round(this.top * MPH), streak: Math.round(this.bestStreak * 10) / 10, nearMisses: this.nearMisses, overtakes: this.overtakes, collisions: this.collisions, when, road: this.runRoad };
    const rc = this.runCar(); if (rc.tune) { run.tune = rc.tune; run.car = carById(rc.car).name; }   // a two-tune car's runs carry their tune and its name (the board marks Unleashed)
    return run;
  }

  // ------------------------------------------------------------------------------------------ the run's scores (bests.ts)
  // the board a run counts on: the OC Hypercar's Unleashed tune (Free Drive) has its own; every other run, the hypercar's
  // race tune included, is on the open board
  private boardNow(): Board { return hasRaceTune(this.driving) && this.mode === 'free' ? 'unleashed' : 'open'; }
  // test hooks (the suite checks the scoring rules, the traffic rule and the settings migration on synthetic runs)
  get api() { return { MinuteMeter, DriftTracker, recordBest, recordDrift, bestsFor, bestOf, driftBest, driftBests, migrateBests, shareLine, loadSettings, DIFFICULTY, FREE_DRIVE_ONLINE, trafficFor, FOV_DEFAULT, scarlattaRimDepth, migrateSound, SOUND_DEFAULTS, MUSIC_BUS, FLOOR_MPH, FLOOR_GRACE_S, FLOOR_START_S, FLOOR_CRASH_S, FLOOR_HEAT_UP_S, HEAT5_TRAFFIC, PACE_MPH, CHASE, HEAT4_TRAFFIC, FLOOR_END_M, FLOOR_ROAD_END_S, FLOOR_UNDER_DECAY }; }
  // a Free Drive run's drift and a difficulty's Fastest Minute start from nothing
  private beginScores() {
    const b = this.bests;
    b.minute.reset(); b.drift.reset();
    b.diff = this.runDiff; b.board = this.boardNow(); b.stored = b.diff ? bestOf(b.board, b.diff) : driftBest(b.board);
    b.toasted = false; b.eased = false; b.crashes = 0; b.forgiven = 0; b.forgiveUntil = 0; b.banked = false; b.held = null;
  }
  private crashed() { this.bests.minute.broken(); this.bests.drift.crash(); this.bests.crashes++; if (this.pur.on) { this.pur.free = Math.max(this.pur.free, FLOOR_CRASH_S); this.pur.under = 0; } }
  // A real crash in a timed run ends it (Speed Survival's rule), except on Easy, which forgives the first DIFFICULTY.easy.forgive
  // of them: the run goes on (the crash still broke the 60 s stretch, crashed()). One collision is one crash: contact held over
  // a few frames, or a second hit within a second and a half, is not counted again.
  private crashEnd(reason: string) {
    const b = this.bests, allowed = this.runDiff ? DIFFICULTY[this.runDiff].forgive : 0;
    if (this.over || this.time < b.forgiveUntil) return;
    if (b.forgiven < allowed) {
      b.forgiven++; b.forgiveUntil = this.time + 1.5;
      this.ev.toast(`Crash forgiven · ${allowed - b.forgiven} left on Easy`, 'info');
      return;
    }
    this.endRun(reason);
  }
  private scoreStep(dt: number) {
    const b = this.bests, p = this.phys;
    let live = 0;
    if (!b.diff) {          // Free Drive: the drift readout and Best drift
      b.drift.step(dt, (Math.atan2(Math.abs(p.vy), Math.max(1, p.vx)) * 180) / Math.PI, Math.max(0, p.vx) * MPH);
      live = b.drift.live;
    } else { b.minute.push(dt, Math.max(0, p.vx) * MPH); live = b.minute.best; }
    // a toast the first time the run beats this device's best on its board (the card has the rest)
    if (!b.toasted && !b.eased && live > 0 && live > b.stored) {
      b.toasted = true;
      this.ev.toast(b.diff ? `New Fastest Minute ${round1(live).toFixed(1)} mph` : `New Best drift ${Math.round(live).toLocaleString('en-US')}`, 'good');
    }
  }
  // A run's score is kept when the drive ends, and also when it is left without ending (Restart, Main menu): Free Drive's
  // Best drift (a chain still running is banked first) and a timed run's Fastest Minute (the best full 60 s so far), unless
  // Adaptive quality eased the traffic, the same rule the end card applies. A run that ended already banked itself (finishScores).
  private bankRun() {
    const b = this.bests;
    if (!this.counts) return;
    b.banked = true;
    if (!b.diff) b.drift.finish();
    this.dropHeld();                   // (the run's own entry from a hidden page: its score has no place on the board of a run that was left)
    this.fileScore(Date.now());
  }
  // this run may go on its boards and has not yet: no device test, street chase, test ride or run continued with an ad
  private get counts() { return !(this.deviceRun || this.bests.banked || this.streetChase || this.attract || this.unpaid); }
  // the Fastest Minute or Best drift so far (a chain still running counts, as it does when a run is left), 0 for none that counts
  private scoreNow() { const b = this.bests; return b.diff ? (b.eased ? 0 : round1(b.minute.best)) : this.mode === 'free' ? Math.round(b.drift.live) : 0; }
  private fileScore(when: number, held = 0, v = this.scoreNow()): Placed | null {
    const b = this.bests; if (!(v > 0) && !held) return null;
    const e = { v, when, car: this.driving, wrap: ultraSlot('paint'), road: this.runRoad, run: this.mode };
    return b.diff ? recordBest(b.board, b.diff, e, held) : recordDrift(b.board, e, held);
  }
  // The page is hidden in a run (another app, a locked phone): the phone may throw it away with no further word, and the run's
  // records with it. So they are filed now, as if the run had ended here, and the run goes on: this one entry is brought up to
  // date at the next time the page is hidden, and makes way when the run ends (finishScores, endRun), is left (bankRun) or is
  // continued with an ad (dropHeld). A chase's score goes on its board too; Free Drive files one only when you end the drive.
  private holdScores() {
    if (this.over || !this.counts) return;
    const b = this.bests, h = b.held, v = this.scoreNow(), score = b.diff ? Math.round(this.score) : 0;
    if (h ? h.v === v && h.score === score : !v && !score) return;      // (nothing new: nothing is written)
    const when = h?.when ?? Date.now(), best = this.bestScore();
    if (v !== (h?.v ?? 0)) this.fileScore(when, h?.when, v);
    if (score && score !== h?.score) { recordRun(this.runFacts(score, when), h?.when); if (score > best) saveBest(this.mode, score); }
    b.held = { when, v, score, best };
  }
  private dropHeld() {
    const b = this.bests, h = b.held; if (!h) return;
    b.held = null;
    if (h.v) this.fileScore(h.when, h.when, 0);
    if (h.score) { dropRun(this.mode, h.when); if (h.score > h.best && loadBest(this.mode) === h.score) saveBest(this.mode, h.best); }
  }
  // the best score before this run: what a hidden page filed of this one is not an earlier best, what another tab saved since is
  private bestScore() { const h = this.bests.held, now = loadBest(this.mode); return h && now === h.score ? h.best : now; }
  private finishScores(): RunBests {
    const b = this.bests; b.drift.finish();
    if (!b.diff) {
      const value = Math.round(b.drift.best), filed = b.banked ? null : this.fileScore(Date.now(), b.held?.when, value), placed = value > 0 ? filed : null;
      b.banked = true; b.held = null;
      return { kind: 'drift', diff: null, board: b.board, value, counted: true, why: '', placed };
    }
    const value = round1(b.minute.best), counted = !b.eased;
    b.banked = true;
    const filed = this.fileScore(Date.now(), b.held?.when, counted ? value : 0), placed = counted && value > 0 ? filed : null;
    b.held = null;
    return { kind: 'minute', diff: b.diff, board: b.board, value, counted, why: counted ? '' : 'The game thinned the traffic to keep running smoothly, so this run does not count.', placed };
  }

  // END DRIVE (the pause screen's way out, every mode): the drive ends through endRun, so its summary and end card show and its
  // scores are filed. Free Drive has no ending of its own, so its score is the distance; a timed run keeps the score it has.
  endDrive() {
    if (this.attract || this.over) return;
    this.setPaused(false);
    if (this.mode === 'free') { this.score = Math.round(this.distance); this.endRun('Parked'); } else this.endRun('Drive ended');
  }
  endFreeDrive() { this.endDrive(); }

  // ----------------------------------------------------------------------------------------- cameras
  private tmpQ = new THREE.Quaternion(); private tmpE = new THREE.Euler(0, 0, 0, 'YXZ'); private tmpV = new THREE.Vector3(); private wantP = new THREE.Vector3(); private wantQ = new THREE.Quaternion();
  // the camera actually in use: the menu's attract drive is filmed cinematically, a run uses the player's choice
  private view3(): CamMode { return this.photo ? 'chase' : this.attract ? 'cinematic' : REDUCED_MOTION && this.loop.riding ? 'chase' : this.cam; }     // (reduced motion: the ribbon is seen from behind)
  // the sun and sky as the cabin's daylight takes them (cabin-light.ts setCabinDay; the cockpit interiors pass, 2026-12-07)
  private cabinSunO = { dir: null as unknown as THREE.Vector3, color: null as unknown as THREE.Color, intensity: 0, sky: null as unknown as THREE.Color, skyIntensity: 0 };
  private cabinSun() { const o = this.cabinSunO, e = this.env; o.dir = e.sunDir; o.color = e.sun.color; o.sky = e.hemi.color; o.intensity = e.sun.intensity; o.skyIntensity = e.hemi.intensity; return o; }
  // (Drive on with the chase camera: the rig stands where it stopped while you are on foot, and swings in behind the car
  // again as it wakes, 9 m/s at first; so the step ends beside it, not on it. The view leaves the step's last place, kept
  // with the car, for the live rig over a second and a half, driving or not. (2026-12-23) Round the car, as the rig itself
  // swings, and longer for a long way round, so it never passes 9 m/s: a straight line there cut the corner over the roof)
  private chaseHome: { p: THREE.Vector3; q: THREE.Quaternion; car: THREE.Vector3; fov: number; t: number; T: number; turn: number } | null = null;
  // (reduced motion, from the seat: the ribbon is seen from behind. The view goes there and back in one glide, both ends kept with the
  // car: from where it was on it to where it is wanted now)
  private glideFrom: { p: THREE.Vector3; q: THREE.Quaternion; fov: number; t: number } | null = null;
  private glide() {
    const c = this.camera, r = this.car.root, back = r.quaternion.clone().invert();
    this.glideFrom = { p: c.position.clone().sub(r.position).applyQuaternion(back), q: back.multiply(c.quaternion), fov: c.fov, t: 0 }; this.camBlend = 1;
  }
  // the eye is in the cabin at this end of the glide (the cabin is drawn, and not the car's outside)
  private inCabin() { const g = this.glideFrom, c = this.car; return !g || this.camera.position.distanceToSquared(c.eye.getWorldPosition(this.tmpV)) < 0.5; }
  private updateCamera(dt: number) {
    this.placeCamera(dt);
    const g = this.glideFrom;
    if (g) {
      if (this.photo || this.attract || this.crossing?.active || this.input.c.lookBack) this.glideFrom = null;
      else {
        g.t = Math.min(1, g.t + (this.paused ? 0 : dt) / 0.9);
        const k = g.t * g.t * (3 - 2 * g.t), c = this.camera, r = this.car.root;
        c.position.lerpVectors(this.tmpV.copy(g.p).applyQuaternion(r.quaternion).add(r.position), c.position, k);
        c.quaternion.slerp(this.tmpQ.copy(r.quaternion).multiply(g.q), 1 - k);
        c.fov = g.fov + (c.fov - g.fov) * k; c.updateProjectionMatrix(); c.updateMatrixWorld();
        if (g.t === 1) this.glideFrom = null;
      }
    }
    const j = this.chaseHome, c = this.camera, car = this.car.root.position;
    if (!j || this.crossing?.active) return;
    if (this.view3() !== 'chase' || this.photo || j.p.distanceToSquared(c.position) > 400) { this.chaseHome = null; return; }
    j.p.add(car).sub(j.car); j.car.copy(car);                       // (it goes along with the car)
    const ox = j.p.x - car.x, oz = j.p.z - car.z, lx = c.position.x - car.x, lz = c.position.z - car.z, a = Math.atan2(ox, oz), wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
    if (!j.T) j.T = Math.max(1.5, Math.abs(wrap(this.phys.psi + Math.PI - a)) * Math.hypot(lx, lz) * (4 / 3) / 8);
    j.t = Math.min(1, j.t + Math.min(dt, 1 / 16) / j.T);
    const k = glide(j.t);                                           // (its peak: 4/3 of the mean)
    j.turn += wrap(Math.atan2(lx, lz) - a - j.turn);                // (kept unwrapped: the way round never changes sides)
    const at = a + j.turn * k, far = lerp(Math.hypot(ox, oz), Math.hypot(lx, lz), k);
    c.position.set(car.x + Math.sin(at) * far, lerp(j.p.y, c.position.y, k), car.z + Math.cos(at) * far);
    // (2026-12-23) from the live rig's look back toward the kept one: slerpQuaternions(j.q, c.quaternion, k) copies its first
    // argument over its target before it reads the second, here the same object, so the look stood still for the whole
    // way and then snapped to the rig in one frame, 20 to 54 degrees when the rig had swung meanwhile
    c.quaternion.slerp(j.q, 1 - k);
    c.fov = j.fov + (c.fov - j.fov) * k; c.updateProjectionMatrix(); c.updateMatrixWorld();
    if (j.t === 1) this.chaseHome = null;
  }
  private placeCamera(dt: number) {
    if (this.crossing?.active) {
      this.crossing.doorKind = this.car.door?.kind ?? 'swing'; this.crossing.doorRear = this.car.doorRear;
      this.crossing.ride(this.car.hover?.sink ?? 0);             // (a floating body still settling: the seat you left goes down with it)
      this.crossing.drive(this.camera, dt);
      this.setDoor(this.crossing);
      this.car.stepOut(this.crossing.outside ? null : this.crossing, this.camera, dt);
      return;
    }
    this.car.stepOut(null);
    // (Drive on: the door shuts on its own clock after you have control again)
    if (this.doorTail) { this.doorTail.tickDoor(dt); this.setDoor(this.doorTail); if (!this.doorTail.doorBusy) this.doorTail = null; }
    else if (this.doorPose !== null) this.car.door?.set(this.doorPose);
    else if (this.car.door?.amount) this.car.door.set(0);
    if (this.photo) return this.photo.frame(this.camera, this.car.root.position, this.phys.psi, this.loop.riding ? this.car.root : null);
    const c = this.input.c, p = this.phys, portrait = this.camera.aspect < 0.95, view = this.view3();
    // Give the middle of the speed range more movement and ease into the
    // existing field-of-view stops at rest and at 90 m/s.
    const speedK = this.attract ? clamp(Math.abs(p.vx) / 90, 0, 1) : smoothstep(0, 90, this.loop.halted ? this.loop.v : Math.abs(p.vx));
    // a hard pull (PULL_FROM): none on the menu, in the intro or with reduced motion
    const pullT = REDUCED_MOTION || this.attract || this.intro || p.vx < 1 ? 0 : smoothstep(PULL_FROM, PULL_FULL, p.ax);
    const pull = this.pullK = damp(this.pullK, pullT, pullT > this.pullK ? 8 : 3, dt);
    let fov = 60;
    this.car.root.updateMatrixWorld(true);
    const lookBack = c.lookBack && !this.attract && !this.tag;   // (a round never leaves the seat: the mirror shows what is behind)
    if (lookBack) {
      this.car.rear.getWorldPosition(this.wantP); this.car.rear.getWorldQuaternion(this.wantQ);
      this.tmpQ.setFromEuler(this.tmpE.set(-0.08, 0, 0)); this.wantQ.multiply(this.tmpQ);
      fov = 62;
    } else if (view === 'cockpit' || view === 'free') {
      this.head.x = damp(this.head.x, clamp(p.ay * 0.0032, -0.04, 0.04), 6, dt);
      this.head.z = damp(this.head.z, clamp(p.ax * 0.0028, -0.035, 0.03), 6, dt);
      this.car.eye.getWorldPosition(this.wantP);
      this.car.body.getWorldQuaternion(this.wantQ);
      this.tmpV.set(this.head.x, 0, this.head.z).applyQuaternion(this.wantQ); this.wantP.add(this.tmpV);
      // the hypercar's seat camera sits ahead of its eye (car-shape eyeNudge), 6 cm off the A-pillar and the canopy
      // frame. Straight ahead that shows the hood; turned round with the mouse look or a stick (touch has none) it
      // would bury the view in the pillar, so the nudge eases back out as the look turns or tips up
      const back = smoothstep(0.35, 1.1, Math.max(Math.abs(c.lookYaw), Math.abs(c.lookPitch) * 2));
      if (back > 0) { this.tmpV.copy(this.car.eyeNudge).multiplyScalar(-back).applyQuaternion(this.wantQ); this.wantP.add(this.tmpV); }
      // portrait: aim for a 50-degree horizontal view (Three's fov is vertical, so it follows the aspect, 62..76
      // degrees, clamped at 76 on tall phones) with the horizon 31% from the top. The old 96 degrees took in a 61-degree
      // width at the owner's phone aspect: the door and the flank through the side window crowded the left edge and the
      // cluster was drawn small mid-screen. The cap was 84 until 2026-11-16 (owner, v19 at 207 mph on an iPhone: "the
      // hood being more presented"): with the default +10 and the speed's +4 that drew 98 degrees, a 56-degree width,
      // and the bonnet and fenders a sliver at the dash's corners; at 76 the default draws 90 (a 50-degree width) and
      // the hood 1.1x larger. Landscape's fov and pitch are unchanged, but the hypercar's eye moved (car-shape seatDrop,
      // eyeNudge), so its landscape and desktop seat views also lose the A-pillar band and show the hood.
      // (the hypercar's a few degrees wider: car-shape seatFov)
      const vBase = (portrait ? clamp(2 * Math.atan(Math.tan((SEAT_HFOV_P / 2) * DEG) / this.camera.aspect) / DEG, 62, SEAT_VMAX_P) : 58) + this.car.seatFov[portrait ? 0 : 1];
      // (the speed's widening, then the pull's out of what the speed has left of it: flooring it at 60 mph shows the
      // flat-out width at once, and nothing is ever wider than flat out)
      const wide = Math.max(0, Math.min(4, SEAT_FOV_FLAT_OUT - this.settings.fov));
      fov = vBase + (view === 'free' ? 8 : 0) + this.settings.fov + speedK * wide + pull * Math.min(PULL_FOV, (1 - speedK) * wide);
      // the horizon sits 31% of the way down the part of the screen below the top safe area (the notch or Dynamic
      // Island when the page runs edge to edge): with a 59 px inset the HUD comes down 59 px and the windscreen with it.
      // The pitch is aimed with the field of view drawn (the setting and the speed in it), so the horizon stays put
      // as they change; aimed with the base alone, the default +10 put it at 40% (owner, v19: the top 45% sky)
      const hz = SEAT_HORIZON_P + (1 - SEAT_HORIZON_P) * this.topInsetFrac();
      const basePitch = portrait ? -Math.atan((0.5 - hz) * 2 * Math.tan((fov / 2) * DEG)) : this.car.seatPitchL;   // (the hypercar's lower: car-shape seatPitchL)
      const sway = this.attract ? Math.sin(this.time * 0.25) * 0.18 : 0;
      this.tmpQ.setFromEuler(this.tmpE.set(basePitch + c.lookPitch, c.lookYaw + sway, 0));
      this.wantQ.multiply(this.tmpQ);
    } else if (view === 'hood') {
      this.car.hood.getWorldPosition(this.wantP); this.car.root.getWorldQuaternion(this.wantQ);
      this.tmpQ.setFromEuler(this.tmpE.set(-0.04 + c.lookPitch, c.lookYaw, 0)); this.wantQ.multiply(this.tmpQ);
      fov = (portrait ? 92 : 62) + this.settings.fov + speedK * 5 + pull * PULL_FOV_HOOD;
    } else if (view === 'cinematic') {
      // the shot's clock; a new shot is a hard cut (no blend), as an edit would be
      this.cineT += dt;
      if (this.cineT >= SHOTS[this.cineShot].len) { this.cineT = 0; this.cineShot = (this.cineShot + 1) % SHOTS.length; this.camBlend = 1; }
      const sh = SHOTS[this.cineShot], k = this.cineT / sh.len, ease = k * k * (3 - 2 * k);
      const root = this.car.root.position, fwd = this.tmpV.set(Math.sin(p.psi), 0, Math.cos(p.psi));
      this.chaseFwd.lerp(fwd, 1 - Math.exp(-dt * 3)).normalize();
      const F = this.chaseFwd, side = new THREE.Vector3(F.z, 0, -F.x), ahead = lerp(sh.f[0], sh.f[1], ease);
      this.wantP.copy(root).addScaledVector(F, ahead).addScaledVector(side, sh.s); this.wantP.y = root.y + sh.y;
      const look = root.clone().addScaledVector(F, sh.at); look.y += 0.55;
      this.wantQ.setFromRotationMatrix(new THREE.Matrix4().lookAt(this.wantP, look, new THREE.Vector3(0, 1, 0)));
      // on the menu the hero sits right of centre, clear of the rail (a turn to the left moves the subject right)
      // and tilted down a touch so it sits above the mode cards along the bottom
      if (this.attract && !portrait && this.cineShot === 0) { this.tmpQ.setFromEuler(this.tmpE.set(-0.07, 0.16, 0)); this.wantQ.multiply(this.tmpQ); }
      // on a phone's menu the car is framed wider and tipped down so it sits in the top sixth, under the bar (the front page
      // stacks its text below it, clear of the car)
      const menuP = this.attract && portrait;
      fov = (portrait ? sh.fov * (menuP ? 2.4 : 1.6) : sh.fov) + speedK * 3;
      if (menuP) { this.tmpQ.setFromEuler(this.tmpE.set(-Math.atan(0.37 * 2 * Math.tan((fov / 2) * DEG)), 0, 0)); this.wantQ.multiply(this.tmpQ); }
    } else {
      const root = this.car.root.position, psi = p.psi;
      const fwd = this.tmpV.set(Math.sin(psi), 0, Math.cos(psi));
      this.chaseFwd.lerp(fwd, 1 - Math.exp(-dt * 4)).normalize();
      // Past 80 mph the camera climbs instead of sinking (max heat, 2026-12-20): at 150 mph it sat 2.0 m up, 8 m
      // back, and a car 40 m ahead in your lane (0.6 s away) showed in a band 40 % thinner over your own roof than at
      // 60 mph, just when it has to be read sooner. 0.7 m higher by 150 mph gives that band back; under 80 mph nothing moves
      const high = smoothstep(36, 67, Math.abs(p.vx)) * 0.7;
      // (Pursuit) with a unit on your bumper it backs up and climbs over it, more at a stand than at speed
      const room = this.chaseMarks.ground.room;
      const back = (portrait ? 8.2 : 6.6) + speedK * 1.4 + pull * PULL_BACK + room * 3.4, up = (portrait ? 2.9 : 2.25) - speedK * 0.25 + high + room * (1.9 - speedK * 1.1);
      this.wantP.copy(root).addScaledVector(this.chaseFwd, -back); this.wantP.y = root.y + up;
      this.chasePos.y += (this.wantP.y - this.chasePos.y) * (1 - Math.exp(-dt * 8));
      this.chasePos.x = this.wantP.x; this.chasePos.z = this.wantP.z;
      this.wantP.copy(this.chasePos);
      const look = root.clone().addScaledVector(this.chaseFwd, 3.5); look.y += 0.9;
      const m = new THREE.Matrix4().lookAt(this.wantP, look, new THREE.Vector3(0, 1, 0));
      this.wantQ.setFromRotationMatrix(m);
      this.tmpQ.setFromEuler(this.tmpE.set(c.lookPitch * 0.5, c.lookYaw, 0)); this.wantQ.multiply(this.tmpQ);
      fov = (portrait ? 80 : 60) + this.settings.fov * 0.5 + speedK * 6 + pull * PULL_FOV_CHASE;
    }
    // (Locked In) the view sits a touch lower and closer, and shakes less
    if (this.phys.lock > 0 && !lookBack && !REDUCED_MOTION) { const k = smoothstep(0, 1, this.phys.lock), out = view === 'chase' || view === 'cinematic'; this.wantP.y -= k * (out ? 0.42 : 0.025); fov -= k * (out ? 4 : 2.5); }
    // (Pursuit) the view opens while a nitro burns and leans with the wobble of lost tyres; both 0 with reduced motion
    fov += this.chaseMarks.ground.fov;
    // (Heat 6) the picture pulls back wide, for the jets
    const six = this.chase.six && this.pur.on && !this.attract && !this.over && !this.comicWant && this.comicT <= 0 ? 1 : 0; this.wideK = this.camCut ? six : damp(this.wideK, six, 1.4, dt);
    if (this.wideK > 0.001 && !lookBack && !this.intro) {
      const k = this.wideK, out = view === 'chase' || view === 'cinematic'; fov += k * (out ? 9 : portrait ? 8 : 10);
      if (out) { this.wantP.addScaledVector(this.chaseFwd, -4.2 * k); this.wantP.y += 0.5 * k; this.wantQ.multiply(this.tmpQ.setFromEuler(this.tmpE.set((portrait ? 0.15 : 0.1) * k, 0, 0))); }
      else this.wantQ.multiply(this.tmpQ.setFromEuler(this.tmpE.set((portrait ? 0.07 : 0.05) * k, 0, 0)));
    }
    if (this.chaseMarks.ground.roll) this.wantQ.multiply(this.tmpQ.setFromEuler(this.tmpE.set(0, 0, this.chaseMarks.ground.roll)));
    if (this.intro) fov = this.introCamera(fov);
    if (this.loop.mode && !lookBack) fov = this.loop.view(this.paused ? 0 : dt, view === 'chase' || view === 'cinematic', REDUCED_MOTION, portrait, this.car.root, this.wantP, this.wantQ, fov);
    // Seat-relative road vibration so a bend never changes its apparent
    // direction. Keep all components below 12 Hz even on a 30 fps phone.
    if (this.ultraOn() && this.settings.ultraShake && !lookBack && !REDUCED_MOTION) {
      const b = smoothstep(TUNNEL_FROM, REAL_FULL, Math.abs(p.vx)) * 0.003 * (1 - 0.8 * p.lock), t = this.time;
      // Start at rest. Oppose the high harmonic on each axis to spread the peaks.
      const x = Math.sin(t * 36.1) * 0.5 + Math.sin(t * 51.3) * 0.3 - Math.sin(t * 67.7) * 0.2;
      const y = Math.sin(t * 39.9) * 0.5 - Math.sin(t * 56.1) * 0.3 + Math.sin(t * 71.3) * 0.2;
      this.tmpV.set(x * b * 0.5, (y * 0.7 + Math.sin(t * 23) * 0.4) * b, 0).applyQuaternion(this.wantQ);
      this.wantP.add(this.tmpV);
    }
    if (this.dip.t < 0.8) {
      // A hop landing compresses the springs and drops the view for a moment.
      if (!this.paused) this.dip.t += dt;
      const x = this.dip.t / 0.08;
      if (!REDUCED_MOTION) this.wantP.y -= this.dip.a * x * Math.exp(1 - x) * (lookBack ? 0.5 : 1);
    }
    if (this.shake > 0) {
      // Strength controls the envelope, elapsed time the phase. A light
      // impact starts at centre too. Further hits reinforce the same motion.
      if (!this.paused) {
        this.shake = Math.max(0, this.shake - dt * 2.5);
        this.shakeTime = this.shake > 0 ? this.shakeTime + dt : 0;
      }
      if (!REDUCED_MOTION) {
        const a = this.shake, phase = this.shakeTime * 2 * Math.PI;
        this.tmpV.set(0.022 * a * Math.sin(phase * 4.75), 0.018 * a * Math.sin(phase * 5.5), 0).applyQuaternion(this.wantQ);
        this.wantP.add(this.tmpV);
      }
    }
    // (into the SWAT wall: a blow you can see. The view is thrown forward and shaken, for half a second; from the seat it is mostly the head)
    const blow = this.wreck?.on && !REDUCED_MOTION && !this.attract ? this.wreck.jolt : 0;
    if (blow > 0.01) {
      const t = this.wreck!.t * 2 * Math.PI, m = view === 'chase' || view === 'cinematic' ? 1 : 0.2, x = Math.sin(t * 6.3) * 0.7 + Math.sin(t * 10.7) * 0.3, y = Math.sin(t * 7.9 + 0.6) * 0.65 - Math.sin(t * 11.3) * 0.35;
      this.tmpV.set(0.24 * m * blow * x, 0.2 * m * blow * y, -0.55 * m * blow * (lookBack ? -1 : 1)).applyQuaternion(this.wantQ); this.wantP.add(this.tmpV);
      this.wantQ.multiply(this.tmpQ.setFromEuler(this.tmpE.set((m < 1 ? -0.05 : -0.02) * blow + 0.012 * blow * y, 0, 0.03 * blow * x)));
    }
    if (this.camBlend < 1) {
      this.camBlend = Math.min(1, this.camBlend + dt / 0.5);
      const t = this.camBlend * this.camBlend * (3 - 2 * this.camBlend);
      this.camera.position.lerpVectors(this.camFrom.p, this.wantP, t);
      this.camera.quaternion.slerpQuaternions(this.camFrom.q, this.wantQ, t);
    } else { this.camera.position.copy(this.wantP); this.camera.quaternion.copy(this.wantQ); }
    const streetEye=view==='chase' && !this.photo && !this.intro && !this.attract && !lookBack;
    this.gantry.apply(streetEye ? this.city ?? this.departure?.city ?? null : null,
      this.car.root.position,this.camera.position,dt);
    // (a pickup's use: the kick, on top of the view's own field of view; it is not eased, so it lands as a jolt)
    if (this.fovKickT >= 0) { this.fovKickT += dt; if (this.fovKickT > 0.6) this.fovKickT = -1; }
    const kick = this.fovKick;
    if (Math.abs(this.camera.fov - this.lastKick - fov) > 0.005 || kick !== this.lastKick) { this.camera.fov = lerp(this.camera.fov - this.lastKick, fov, this.camCut ? 1 : 1 - Math.exp(-dt * 6)) + kick; this.camera.updateProjectionMatrix(); }
    this.lastKick = kick; this.camCut = false;
    this.camera.near = ((view === 'chase' || view === 'cinematic') && !lookBack) || this.introOutside ? 0.15 : 0.05;
  }

  // Speed in the picture and the ear, once a frame after the camera (2026-12-21, owner-refs/briefs/speed-2026-12-21.md:
  // "wind and road streaks build with speed, and a small thump on each shift. Gentle, off or reduced with reduced motion").
  // The thump: the automatic's own changes on the move (a paddle shift has its own sound, actions()): a soft thud, the
  // engine's level a quarter down for the moment the drive is cut (AudioEngine.gearThump) and the nose a quarter of a
  // degree (PlayerCar.nod; not with reduced motion). The streaks: SpeedStreaks, from 90 mph, none with reduced motion.
  private speedFeel(dt: number) {
    const p = this.phys, g = p.gear, was = this.gearWas;
    this.gearWas = g;
    const live = !this.attract && !this.intro && !this.photo && !this.venueState;
    // (one gear up or any number down: being put on the road at speed, three gears up at once, is not a change)
    if ((g === was + 1 || g < was) && g > 0 && was > 0 && p.auto && live && !this.paused && !this.over && p.vx > 4 && !p.airborne) {
      const k = clamp(Math.abs(p.ax) / PULL_FULL, 0.3, 1) * (g > was ? 1 : 0.6);
      this.audio.gearThump(k);
      if (!REDUCED_MOTION) this.car.nod(0.12 * k);
    }
    const eye = this.camera.position, fx = Math.sin(p.psi), fz = Math.cos(p.psi), root = this.car.root.position;
    // (the road's height under the eye: the car's own, less the hop, carried back along the grade to where the eye is)
    const lead = (root.x - eye.x) * fx + (root.z - eye.z) * fz;
    this.streaks.update(this.paused ? 0 : dt, eye, root.y - (p.airborne ? p.altitude : 0) - p.slope * lead, p.slope, fx, fz, Math.max(0, p.vx), this.pullK, this.env.daylight,
      live && !REDUCED_MOTION && !this.crossing?.active && !this.loop.riding);
  }

  // the top safe area as a fraction of the stage's height, from the --sa-t the HUD lays itself out by (styles.css; the
  // suite sets it to emulate an inset), read twice a second rather than every frame
  private insetAt = -1e9; private insetFrac = 0;
  private topInsetFrac() {
    const now = performance.now();
    if (now - this.insetAt > 500) {
      this.insetAt = now;
      const app = this.host.closest('.app') as HTMLElement | null, h = this.host.clientHeight || innerHeight;
      const v = app ? parseFloat(getComputedStyle(app).getPropertyValue('--sa-t')) : 0;
      this.insetFrac = Number.isFinite(v) && h > 0 ? clamp(v / h, 0, 0.15) : 0;
    }
    return this.insetFrac;
  }

  // ----------------------------------------------------------------------------------------- the corner window
  cornerRect() {
    // where the UI actually put the window (safe areas move it on notched phones)
    const el = document.querySelector('.corner') as HTMLElement | null;
    if (el) {
      const r = el.getBoundingClientRect(), h = this.host.getBoundingClientRect();
      return { x: r.left - h.left + 1, y: r.top - h.top + 1, size: Math.min(r.width, r.height) - 2 };
    }
    const size = CORNER_PX[this.settings.cornerSize] ?? CORNER_PX[1];
    return { x: (this.host.clientWidth || innerWidth) - size - 12, y: 64, size };
  }
  // The sky camera: a live camera 150 m up, heading-up, looking down just ahead of the car, shown in the corner
  // window's own canvas. It used to be drawn into the full-screen WebGL canvas behind the window with a scissor, which
  // went wrong three ways: setScissor/setViewport take CSS pixels and three.js multiplies them by the pixel ratio itself,
  // so the old `* pr` put the picture at pr times its place and size (Low on a desktop: 0.75; a phone on Medium or up:
  // 1.5 to 2, mostly off the window); a square drawn under the page can't follow the frame's rounded corners; and it
  // had the main view's resolution, 1 pixel per CSS pixel on a phone at Low, so a blur of 3x3 blocks on an iPhone. Now
  // it is rendered at the window's size times the screen's pixel ratio (up to 3; up to 2 at Low, a phone's default) into
  // the bottom-left of the drawing buffer before the main view, and copied out with drawImage while that buffer is still
  // this frame's (the main view then clears and covers it). The window's canvas sits inside the frame, so it is clipped,
  // moved and tucked with it. That copy has not been tried on WebKit (no WebKit here), so it checks itself once
  // (checkSkyCopy) and falls back to drawing straight into the main canvas (renderSkyDirect).
  private skyAt = -1e9;
  private skyDirect = false;           // the fallback is on, for the rest of the session
  private skyCopies = 0;
  skyCheck = '';                       // what checkSkyCopy found ('' before the third copy), for tests
  get skyMode(): 'copy' | 'direct' { return this.skyDirect ? 'direct' : 'copy'; }
  // the fallback on or off; also the test hook (window.__game.setSkyFallback(true), or ?skyfallback=1 at load). The stage
  // carries data-sky="direct" so the frame turns see-through and square for it (styles.css)
  setSkyFallback(on: boolean) {
    this.skyDirect = on;
    if (on) this.host.dataset.sky = 'direct'; else delete this.host.dataset.sky;
  }
  private renderSky(now: number) {
    const cv = this.mapCanvas;
    if (this.skyDirect || this.attract || this.settings.corner !== 'sky' || !cv) return;
    if (now - this.skyAt < 1000 / 30 - 2) return;          // 30 a second is plenty for a map view; the copy stays up between
    const css = cv.clientWidth;
    if (css <= 0 || this.cornerAway(this.cornerRect())) return;
    const gl = this.renderer.domElement, pr = this.renderer.getPixelRatio(), cap = this.settings.quality === 'low' ? 2 : 3;
    const want = Math.min(Math.round(css * Math.min(cap, window.devicePixelRatio || 1)), gl.width, gl.height);
    const v = want / pr, px = Math.floor(v * pr);          // three.js sets floor(v * pr) device pixels: copy exactly those
    if (px < 8) return;
    const g = cv.getContext('2d'); if (!g) return;
    if (cv.width !== px || cv.height !== px) { cv.width = px; cv.height = px; }
    this.skyAt = now;
    this.drawSky(0, 0, v);
    const check = ++this.skyCopies === 3, view = check ? this.readSkyView(px) : null;   // read before the copy touches it
    g.drawImage(gl, 0, gl.height - px, px, px, 0, 0, px, px);
    if (check) this.checkSkyCopy(g, px, view);
  }
  // the drawing buffer's bottom-left px x px, the sky view just rendered (null if it can't be read)
  private readSkyView(px: number): Uint8Array | null {
    try {
      const r = this.renderer, gl = r.getContext(), buf = new Uint8Array(px * px * 4);
      r.setRenderTarget(null);
      gl.readPixels(0, 0, px, px, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      return buf;
    } catch { return null; }
  }
  // One render of the sky camera into the square at (x, y) from the drawing buffer's bottom left, s on a side. The units
  // are CSS pixels: three's setScissor and setViewport multiply by the renderer's pixel ratio themselves (the old bug
  // multiplied by it again).
  private drawSky(x: number, y: number, s: number) {
    const p = this.car.root.position;
    const fx = Math.sin(this.phys.psi), fz = Math.cos(this.phys.psi);
    this.skyCam.position.set(p.x + fx * 40, p.y + 150, p.z + fz * 40);
    this.skyCam.up.set(fx, 0, fz);
    this.skyCam.lookAt(p.x + fx * 40, p.y, p.z + fz * 40);
    this.skyCam.aspect = 1; this.skyCam.updateProjectionMatrix();
    const r = this.renderer, fog = this.scene.fog as THREE.Fog, near = fog.near, far = fog.far, chev = this.chevrons.mesh.visible, shadows = r.shadowMap.autoUpdate;
    fog.near = 1e7; fog.far = 2e7;                         // no haze from up there (moved out of reach: a scene with no fog is another program for every material)
    this.car.setOutsideView(true);
    this.chevrons.mesh.visible = false;                    // the chevrons are for the road ahead, not the sky camera
    r.shadowMap.autoUpdate = false;                        // the shadows already made will do; the main view updates them
    r.setRenderTarget(null);
    r.setScissorTest(true); r.setScissor(x, y, s, s); r.setViewport(x, y, s, s);
    this.renderSecond(this.skyCam);                        // Retro: its pass, into the square
    r.setScissorTest(false);
    const size = r.getSize(this.tmpSize);
    r.setViewport(0, 0, size.x, size.y);
    r.shadowMap.autoUpdate = shadows;
    this.chevrons.mesh.visible = chev;
    fog.near = near; fog.far = far;
  }
  // Once, at the third copy: a 7 x 7 grid of the copy's pixels against the drawing buffer's own (readSkyView, read just
  // before the copy, while the buffer held the sky view). drawImage from a WebGL canvas without preserveDrawingBuffer is
  // not verified on WebKit (iOS Safari, the Claude iOS app); if the copy came back empty (all transparent, black where
  // the view is not, or not the view at all), or the check itself fails, the sky camera is drawn the direct way for the
  // rest of the session.
  private checkSkyCopy(g: CanvasRenderingContext2D, px: number, buf: Uint8Array | null) {
    let ok = false, why = '';
    try {
      if (!buf) throw new Error('readPixels failed');
      const img = g.getImageData(0, 0, px, px).data, N = 7;
      let opaque = 0, lit = 0, litCopy = 0, same = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = Math.floor(((i + 0.5) / N) * px), y = Math.floor(((j + 0.5) / N) * px);
        const c = (y * px + x) * 4, b = ((px - 1 - y) * px + x) * 4;          // the copy runs top down, the buffer bottom up
        if (img[c + 3] > 0) opaque++;
        if (buf[b] + buf[b + 1] + buf[b + 2] > 48) lit++;
        if (img[c] + img[c + 1] + img[c + 2] > 48) litCopy++;
        if (Math.max(Math.abs(img[c] - buf[b]), Math.abs(img[c + 1] - buf[b + 1]), Math.abs(img[c + 2] - buf[b + 2])) <= 40) same++;
      }
      const n = N * N;
      ok = opaque > 0 && !(lit >= n / 4 && litCopy === 0) && same >= n / 2;
      why = `${opaque}/${n} opaque, ${litCopy} lit (the view: ${lit}), ${same}/${n} match the view`;
    } catch (e) { why = 'the check failed: ' + String((e as Error)?.message ?? e); }
    this.skyCheck = (ok ? 'copy ok: ' : 'copy empty, direct: ') + why;
    if (!ok) this.setSkyFallback(true);
  }
  // The fallback: the sky camera drawn straight into the main canvas over the window's box (its own canvas hidden, the
  // frame see-through and square, styles.css), every frame after the main view, which clears the whole buffer. It has
  // the main view's resolution, not the screen's. A pixel wider each side, under the frame's 1 px border, so the floor()
  // three applies to each of x, y and size can't leave a sliver of the road showing at an edge.
  private renderSkyDirect() {
    const cv = this.mapCanvas;
    if (!this.skyDirect || this.attract || this.settings.corner !== 'sky' || !cv) return;
    const a = cv.getBoundingClientRect(), h = this.host.getBoundingClientRect(), s = Math.min(a.width, a.height) + 2;
    const x = a.left - h.left - 1, top = a.top - h.top - 1;
    if (s < 10 || this.cornerAway({ x: x + 1, size: s - 2 })) return;
    this.drawSky(x, this.renderer.getSize(this.tmpSize).y - top - s, s);
  }
  // the road map, ten times a second (the sky camera is renderSky)
  private renderCorner(dt: number) {
    if (this.attract || this.settings.corner !== 'map') return;
    this.mapT -= dt;
    if (this.mapT > 0 || !this.mapCanvas) return;
    this.mapT = 0.1;
    if (this.cornerAway(this.cornerRect())) return;
    this.drawMap(this.mapCanvas);
  }
  // tucked away (a phone past 100 mph, a desktop's Minimal HUD) the window is off the screen's edge: nothing to draw while it's there
  private cornerAway(r: { x: number; size: number }) { return r.size <= 0 || r.x >= (this.host.clientWidth || innerWidth) - 1; }

  // a heading-up road map: every freeway within a few kilometres, the route, you
  private drawMap(cv: HTMLCanvasElement) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), size = this.cornerRect().size;
    if (cv.width !== Math.round(size * dpr)) { cv.width = cv.height = Math.round(size * dpr); }
    const g = cv.getContext('2d'); if (!g) return;
    const W = cv.width, R = this.city ? 210 : this.mapRange(), k = (W / 2) / R;
    const p = this.phys, ch = Math.cos(p.psi), sh = Math.sin(p.psi);
    const tx = (x: number, z: number): [number, number] => {
      const dx = x - p.x, dz = z - p.z;
      const right = dx * -ch + dz * sh, fwd = dx * sh + dz * ch;
      return [W / 2 + right * k, W * 0.62 - fwd * k];
    };
    g.clearRect(0, 0, W, W);
    g.fillStyle = 'rgba(14,16,20,0.78)'; g.fillRect(0, 0, W, W);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const draw = (path: Path, color: string, width: number, step: number) => {
      if (path.maxX < p.x - R || path.minX > p.x + R || path.maxZ < p.z - R || path.minZ > p.z + R) return;
      g.strokeStyle = color; g.lineWidth = width * dpr; g.beginPath();
      let pen = false;
      for (let i = 0; i < path.n; i += step) {
        const x = path.xs[i], z = path.zs[i];
        if (Math.abs(x - p.x) > R * 1.5 || Math.abs(z - p.z) > R * 1.5) { pen = false; continue; }
        const [a, b] = tx(x, z);
        if (pen) g.lineTo(a, b); else { g.moveTo(a, b); pen = true; }
      }
      g.stroke();
    };
    if (this.city) {
      this.city.map(g, tx, dpr, this.path);
      if (this.tag) zoneMap(g, tx, W, k, dpr, this.tag.ring);
      else if (this.outing) this.outing.map(g,tx,W,dpr);
      else if (this.mode==='free' && !this.routeTarget) {
        g.save();
        g.font='bold '+Math.round(10*dpr)+'px sans-serif';
        g.textAlign='center'; g.textBaseline='middle';
        for (const {points:[a],kind} of ACTIVITY_ROUTES) {
          if (Math.abs(a.x-p.x)>R || Math.abs(a.z-p.z)>R) continue;
          const [x,y]=tx(a.x,a.z);
          g.fillStyle='#6ff7de'; g.beginPath(); g.arc(x,y,7*dpr,0,Math.PI*2); g.fill();
          g.fillStyle='#030915'; g.fillText(kind==='sprint'?'T':kind==='delivery'?'D':'P',x,y);
        }
        g.restore();
      }
    }
    else {
    for (const q of this.net.paths) if (!q.main && Math.abs(q.xs[0] - p.x) < 900 && Math.abs(q.zs[0] - p.z) < 900) draw(q, 'rgba(160,170,180,0.45)', 1, 3);
    for (const q of this.net.mains) draw(q, 'rgba(225,228,232,0.85)', 2.2, 10);
    // with a route, what's left of it; without one, the road you're on in yellow, as the map always drew it
    if (this.routeTarget) this.drawRoute(g, W, k, dpr);
    else { this.routeDrawn = 0; draw(this.path, '#f5c518', 3, this.path.main ? 6 : 2); }
    // where the next manoeuvre's arrow goes: no road shield is set down on it
    const jn = this.routeTarget ? this.route[0] : undefined, ji = jn ? clamp(Math.round(jn.s / STEP), 0, this.path.n - 1) : 0;
    const jx = jn ? this.mapX(this.path.xs[ji], this.path.zs[ji], W, k) : -1e9, jy = jn ? this.mapY(this.path.xs[ji], this.path.zs[ji], W, k) : -1e9;
    g.font = `${Math.round(9 * dpr)}px "Saira Semi Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const done = new Set<string>();
    for (const q of this.net.mains) {
      const key = q.route!;
      if (done.has(key) || q.maxX < p.x - R || q.minX > p.x + R || q.maxZ < p.z - R || q.minZ > p.z + R) continue;
      let bi = -1, bd = 1e18;
      for (let i = 0; i < q.n; i += 25) { const dd = (q.xs[i] - p.x) ** 2 + (q.zs[i] - p.z) ** 2; if (dd < bd) { bd = dd; bi = i; } }
      if (bi < 0 || bd > (R * 0.8) ** 2) continue;
      const i2 = Math.min(q.n - 1, bi + 250), [mx, my] = tx(q.xs[i2], q.zs[i2]);
      if (mx < 12 || my < 10 || mx > W - 12 || my > W - 10 || (Math.abs(mx - jx) < 24 * dpr && Math.abs(my - jy) < 20 * dpr)) continue;
      done.add(key);
      const inter = q.route!.startsWith('I-');
      g.fillStyle = inter ? '#1d4f9c' : '#f4f4ee';
      g.fillRect(mx - 11 * dpr, my - 6 * dpr, 22 * dpr, 12 * dpr);
      g.fillStyle = inter ? '#fff' : '#111';
      g.fillText(q.route!.replace(/^(I|SR)-/, ''), mx, my + 0.5);
    }
    if (this.routeTarget) this.drawManoeuvre(g, W, k, dpr);
    }
    if (this.city) {
      this.routeDrawn=0;
      if (this.streetRoute) this.drawRoute(g,W,k,dpr);
      if (this.mode==='free' && !this.outing && !this.tag) {
        // A short badge keeps the yellow line and the player arrow in view,
        // including on the 76 px portrait map. The full name is on Park.
        g.save();
        g.font='bold '+Math.round(9*dpr)+'px sans-serif';
        g.textAlign='center'; g.textBaseline='middle';
        for (const point of VENUE_PINS) {
          if (Math.abs(point.x-p.x)>R || Math.abs(point.z-p.z)>R) continue;
          const [x,y]=tx(point.x,point.z);
          const badgeY=y-16*dpr;
          g.fillStyle='#fcd57a';
          g.fillRect(x-11*dpr,badgeY-6*dpr,22*dpr,12*dpr);
          g.beginPath(); g.moveTo(x-3*dpr,badgeY+5*dpr);
          g.lineTo(x+3*dpr,badgeY+5*dpr); g.lineTo(x,y); g.fill();
          g.fillStyle='#101723'; g.fillText(point.label,x,badgeY,20*dpr);
        }
        g.restore();
      }
    }
    g.fillStyle = this.tag ? (this.tag.rules.holder === 0 ? '#ffcb31' : '#228bff') : '#d0141e'; g.strokeStyle = '#fff'; g.lineWidth = 1.5 * dpr;
    const cy = W * 0.62;
    g.beginPath(); g.moveTo(W / 2, cy - 7 * dpr); g.lineTo(W / 2 + 5 * dpr, cy + 5 * dpr); g.lineTo(W / 2, cy + 2 * dpr); g.lineTo(W / 2 - 5 * dpr, cy + 5 * dpr); g.closePath(); g.fill(); g.stroke();
  }

  // The route on the round map (owner, 2026-11-01): what is left of it, as a bright line in the car's accent over a
  // dark casing: this road from the car to the next hand-off, then each hand-off's road from where it is joined to the
  // next hand-off (the last one, the destination, for a couple of kilometres). Heading-up like the map: a point is
  // turned into the car's frame here, with no allocation per point.
  routeDrawn = 0;                    // points of route drawn on the map last time (for tests)
  // the map's reach (metres from the middle to the rim): 2.6 km, closing in to about 1.7 times the distance to the next
  // hand-off from 1.5 km out (never under 1.1 km), so the manoeuvre and the road to it fill the dial; eased per draw
  private mapR = 2600;
  private mapRange() {
    const j = this.routeTarget ? this.route[0] : undefined;
    const want = j ? clamp((j.s - this.phys.s) * 1.7, 1100, 2600) : 2600;
    this.mapR += (want - this.mapR) * 0.3;
    return this.mapR;
  }
  private accentKey = ''; private accentCol = '#408cff';
  private accent() {
    // the --ice token the car's atmosphere and the look set (styles.css), read again only when they change
    const de = document.documentElement, key = (de.dataset.car ?? '') + '/' + (de.dataset.look ?? '');
    if (key !== this.accentKey) { this.accentKey = key; this.accentCol = getComputedStyle(de).getPropertyValue('--ice').trim() || '#408cff'; }
    return this.accentCol;
  }
  private mapX(x: number, z: number, W: number, k: number) {
    const p = this.phys, dx = x - p.x, dz = z - p.z;
    return W / 2 + (dx * -Math.cos(p.psi) + dz * Math.sin(p.psi)) * k;
  }
  private mapY(x: number, z: number, W: number, k: number) {
    const p = this.phys, dx = x - p.x, dz = z - p.z;
    return W * 0.62 - (dx * Math.sin(p.psi) + dz * Math.cos(p.psi)) * k;
  }
  // one stretch of a road, s0 to s1, onto the current canvas path (a point every 8 m; pen up where it leaves the map)
  private traceRoad(g: CanvasRenderingContext2D, q: Path, s0: number, s1: number, W: number, k: number) {
    const p = this.phys, far = (this.city ? 210 : this.mapR) * 1.5, i0 = clamp(Math.floor(s0 / STEP), 0, q.n - 1), i1 = clamp(Math.ceil(s1 / STEP), 0, q.n - 1);
    let pen = false, n = 0;
    for (let i = i0; ; i = Math.min(i1, i + 4)) {
      const x = q.xs[i], z = q.zs[i];
      if (Math.abs(x - p.x) > far || Math.abs(z - p.z) > far) pen = false;
      else {
        const a = this.mapX(x, z, W, k), b = this.mapY(x, z, W, k);
        if (pen) g.lineTo(a, b); else { g.moveTo(a, b); pen = true; }
        n++;
      }
      if (i >= i1) break;
    }
    return n;
  }
  private drawRoute(g: CanvasRenderingContext2D, W: number, k: number, dpr: number) {
    let n = 0;
    for (let pass = 0; pass < 2; pass++) {
      g.beginPath();
      if (this.streetRoute) {
        n=0;
        for (const [i,leg] of this.streetRoute.legs.entries()) {
          n+=this.traceRoad(g,leg.path,i ? 0 : this.phys.s,leg.end,W,k);
        }
      } else {
        n = this.traceRoad(g, this.path, Math.max(0, this.phys.s), this.route.length ? this.route[0].s : Math.min(this.path.len, this.phys.s + 2500), W, k);
        for (let i = 0; i < this.route.length; i++) {
          const j = this.route[i], nx = this.route[i + 1];
          n += this.traceRoad(g, j.to, j.toS, nx ? nx.s : Math.min(j.to.len, j.toS + 2500), W, k);
        }
      }
      g.strokeStyle = pass === 0 ? 'rgba(0,0,0,0.6)' : this.accent();
      g.lineWidth = (pass === 0 ? 6.5 : 3.6) * dpr;
      g.stroke();
    }
    this.routeDrawn = n;
  }
  // the next manoeuvre: an arrow at its junction, pointing the way the route goes on (once the junction is on the dial),
  // and the distance to it on a pill at the dial's foot
  private drawManoeuvre(g: CanvasRenderingContext2D, W: number, k: number, dpr: number) {
    const j = this.route[0];
    if (!j) return;
    const q = this.path, i = clamp(Math.round(j.s / STEP), 0, q.n - 1), i0 = clamp(i - 15, 0, q.n - 1);
    const ax = this.mapX(q.xs[i], q.zs[i], W, k), ay = this.mapY(q.xs[i], q.zs[i], W, k);
    const r = W / 2, inside = Math.hypot(ax - r, ay - r) < r - 14 * dpr;
    if (inside) {
      // a guidance arrow at the junction: along this road, then bent 45 degrees to the side the hand-off leaves from
      // (exitSide, the network's data for the ramp), or straight on for a merge or a plain carry-on
      const fork = j.kind === 'diverge' || (j.kind === 'continue' && q.out.filter((o) => o.s >= q.len - 1).length > 1);
      const bend = fork ? (this.exitSide(q, j) === 'R' ? 1 : -1) * Math.PI / 4 : 0;
      const a0 = Math.atan2(ay - this.mapY(q.xs[i0], q.zs[i0], W, k), ax - this.mapX(q.xs[i0], q.zs[i0], W, k)), a1 = a0 + bend;
      const L0 = 9 * dpr, L1 = 7 * dpr;
      const sx = ax - Math.cos(a0) * L0, sy = ay - Math.sin(a0) * L0, hx = ax + Math.cos(a1) * L1, hy = ay + Math.sin(a1) * L1;
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (let pass = 0; pass < 2; pass++) {
        g.strokeStyle = pass === 0 ? 'rgba(0,0,0,0.75)' : '#fff'; g.lineWidth = (pass === 0 ? 5.5 : 2.6) * dpr;
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(ax, ay); g.lineTo(hx, hy); g.stroke();
      }
      g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 1.5 * dpr;
      const w = 6.5 * dpr, c = Math.cos(a1), sn = Math.sin(a1);
      g.beginPath(); g.moveTo(hx + c * w * 1.3, hy + sn * w * 1.3); g.lineTo(hx - sn * w, hy + c * w); g.lineTo(hx + sn * w, hy - c * w); g.closePath(); g.stroke(); g.fill();
    }
    const ac = this.accent();
    // the distance, on a pill in the accent at the foot of the dial, under the car's marker (clear of the shields)
    const m = Math.max(0, j.s - this.phys.s), text = m > 1609 ? (m / 1609.344).toFixed(1) + ' mi' : Math.round(m * 3.281 / 10) * 10 + ' ft';
    g.font = `700 ${Math.round(10 * dpr)}px "Saira Semi Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const tw = g.measureText(text).width + 8 * dpr, th = 13 * dpr;
    const px = W / 2, py = W * 0.84;
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(px - tw / 2 - dpr, py - th / 2 - dpr, tw + 2 * dpr, th + 2 * dpr);
    g.fillStyle = ac; g.fillRect(px - tw / 2, py - th / 2, tw, th);
    g.fillStyle = '#0b0b10'; g.fillText(text, px, py + 0.5 * dpr);
  }

  // what's next on the route, how far, which way it goes, and the road it leads to: the first freeway along the route
  // from there (a ramp that splits for both directions of a freeway leads to the one the route takes), or where the
  // ramp goes
  private nextManoeuvre(): [string, number, Turn, string, string] {
    const j = this.route[0];
    if (!j) return ['', 0, '', '', ''];
    // a diverge, or the end of a ramp that forks (for both directions of a freeway): keep to one side
    const fork = j.kind === 'diverge' || (j.kind === 'continue' && this.path.out.filter((o) => o.s >= this.path.len - 1).length > 1);
    const turn: Turn = fork ? (this.exitSide(this.path, j) === 'R' ? 'right' : 'left') : 'ahead';
    const side = turn === 'right' ? 'Keep right' : turn === 'left' ? 'Keep left' : 'Continue';
    const main = this.route.find((r) => r.to.main);
    const rv = this.routeVenue;
    const to = rv && rv.exit.ramps.includes(j.to.id) ? `${rv.exit.sign} exit to ${rv.venue.name}` : main ? main.to.label : this.net.leadsTo(j.to) || 'the ramp';
    return [`${side} for ${to}`, Math.max(0, j.s - this.phys.s), turn, side, to];
  }
  // which side a hand-off leaves from: the network's own data for that ramp (the side its guide sign stands for, from
  // the map data) where it has a sign, else judged from the roads' shapes (sideOf)
  private signSide: Map<Path, 'L' | 'R'> | null = null;
  private exitSide(path: Path, j: Junction): 'L' | 'R' {
    if (!this.signSide) { this.signSide = new Map(); for (const g of this.net.signs) this.signSide.set(g.ramp, g.side); }
    return (j.kind === 'diverge' && this.signSide.get(j.to)) || this.sideOf(path, j);
  }
  // the lane hint: the road's lanes, left to right, '1' for those the route leaves from (as many as the ramp has, short
  // of all of them), within LANE_HINT_M of a hand-off to one side; '' otherwise
  private laneHint(turn: Turn, dist: number) {
    const j = this.route[0], n = this.path.lanes;
    if (!j || (turn !== 'left' && turn !== 'right') || dist > LANE_HINT_M || n < 2) return '';
    const m = clamp(j.to.lanes, 1, n - 1);
    let out = '';
    for (let i = 0; i < n; i++) out += (turn === 'right' ? i >= n - m : i < m) ? '1' : '0';
    return out;
  }
  // the exits along a road, from the guide signs in the map data: where each ramp leaves (or where its sign stands) and
  // what the sign says, one per ramp, in order along the road. Worked out once per road.
  private exitIndex = new Map<Path, { s: number; ramp: Path; text: string }[]>();
  private exitsAlong(p: Path) {
    let a = this.exitIndex.get(p);
    if (!a) {
      const byRamp = new Map<Path, { s: number; ramp: Path; text: string }>();
      for (const g of this.net.signs) {
        if (g.path !== p) continue;
        const j = p.out.find((o) => o.to === g.ramp), text = g.text.join(' / '), had = byRamp.get(g.ramp);
        if (!had || text.length > had.text.length) byRamp.set(g.ramp, { s: j ? j.s : g.s, ramp: g.ramp, text });
      }
      a = [...byRamp.values()].sort((u, v) => u.s - v.s);
      this.exitIndex.set(p, a);
    }
    return a;
  }
  // the sign a ramp was taken from (the longest, where a ramp has more than one), '' for a ramp with none
  private rampSigns: Map<Path, string> | null = null;
  private rampSign(p: Path) {
    if (!this.rampSigns) {
      this.rampSigns = new Map();
      for (const g of this.net.signs) { const t = g.text.join(' / '), had = this.rampSigns.get(g.ramp); if (!had || t.length > had.length) this.rampSigns.set(g.ramp, t); }
    }
    return this.rampSigns.get(p) ?? '';
  }

  private hudBests(): BestsHud {
    const b = this.bests, m = b.minute, d = b.drift, on = !this.attract && !this.over;
    return {
      kind: on && !this.streetChase ? (b.diff ? 'minute' : 'drift') : '', board: b.board, diff: b.diff ?? '', avg: m.avg, t: m.t, full: m.full, runBest: m.best,
      cleanMiles: this.highlights.cleanMiles,
      angle: d.angle, chain: d.points, chainT: d.chainT, chainBest: d.best, best: b.stored, counts: !b.eased,
    };
  }
  private sendHud() {
    const p = this.phys;
    const [next, nextDist, turn, navAct, navTo] = this.streetRoute?.next(p.s) ?? this.nextManoeuvre();
    // the navigation card (U2): the next exit along this road, the destination, how far it is along the route and how
    // long that takes at your pace
    const onVenueRamp = !!this.routeVenue && this.path === this.routeTarget;
    const routed = (this.route.length > 0 || onVenueRamp) && !!this.routeTarget;
    const exit = routed ? this.exitsAlong(this.path).find((e) => e.s > p.s) : undefined;
    let destDist = this.streetRoute?.distance(p.s) ?? 0;
    if (routed) {
      let s = p.s; for (const j of this.route) { destDist += Math.max(0, j.s - s); s = j.toS; }
      const vr = this.routeVenue ? this.vramps().get(this.routeTarget!) : undefined;   // and down the venue's ramp
      if (vr) destDist += Math.max(0, toStreet(this.vramps(), vr, s) - 30);
    }
    // world x runs east and z south (tools/oc-network/common.py), and the car points along (sin psi, cos psi): its
    // bearing from north is pi - psi
    const heading = ((((Math.PI - p.psi) * 180) / Math.PI) % 360 + 360) % 360;
    const h: Hud = {
      speed: Math.round(Math.abs(p.vx) * MPH), gear: p.gear < 0 ? 'R' : String(p.gear), rpm: Math.round(p.rpm), rpmFrac: clamp(p.rpm / SPEC.redline, 0, 1),
      distance: this.distance, score: Math.round(this.score), combo: this.combo, fps: this.fps, mode: this.mode,
      auto: p.auto, cam: CAM_LABEL[this.cam],
      best: this.bestScore(), overtakes: this.overtakes,
      road: this.path.main ? shownRoad(this.path.label) : (this.path.label ? 'To ' + shownRoad(this.path.label) : 'Ramp'),
      next, nextDist, wrongWay: this.wrongWay, streak: this.streak, bestStreak: this.bestStreak, nearMisses: this.nearMisses, top: Math.round(this.top * MPH),
      ...this.abilityKey(), lock: this.fx.on('grip'),
      tunnel: this.tunnel, radio: this.radio.current ? `${this.radio.current.call} ${this.radio.current.freq}` : '',
      heading, tempF: this.env.tempF(), turn,
      navAct, navTo, exitText: exit?.text ?? '', exitMine: !!exit && exit.ramp === this.route[0]?.to, onSign: routed && !exit && !this.path.main ? this.rampSign(this.path) : '',
      dest: routed || this.streetRoute ? this.routeName : '', destDist, eta: (routed || this.streetRoute) && this.pace > 4.5 ? destDist / this.pace : -1,
      traffic: DENSITY[this.density].label,
      view: this.input.c.lookBack && !this.attract && !this.tag ? 'back' : this.view3(), liveCluster: this.car.clusterInView,
      brake: this.input.c.brake, clock: this.env.clockText(), tempNote: 'simulated',
      autoOffer: this.autoDriveOffered, autoOn: this.autoDrive, lanes: this.laneHint(turn, nextDist),
      venuePrompt: !this.venueState && !this.routeVenue && this.venueOk(this.localVenue()?.venue) && this.parkSlow() ? this.localVenue()?.venue.name ?? '' : '',
      streetPrompt: this.streetPrompt(),
      parked: this.venueState?.phase === 'parked' ? this.venueState.vr.venue.name : '',
      parkedNote: this.venueState?.phase === 'parked' ? 'Parked in Anaheim · Drive on to return to the street' : '',
      errand: this.errand ? { exit: this.errand.job.exit, left: Math.max(0, this.errand.t), dist: this.path === this.errand.sign.path ? Math.max(0, this.errand.sign.s - p.s) : -1 } : null,
      tune: hasRaceTune(this.driving) && !this.attract ? (this.mode === 'free' ? 'Unleashed' : 'Race tune') : '',
      thrustLive: this.hyper.live && !this.over, tank: this.hyper.tank, groundLock: this.hyper.fan > 0.3,
      hop: this.hopState(),
      driftAngle: p.drift.angle, driftOn: p.drift.active, driftTime: p.drift.time,
      bests: this.hudBests(),
      rear: this.rearShown() ? this.rearRect : null,
      pursuit: this.pur.on && !this.attract ? { heat: this.pur.heat, cops: this.traffic.cops.length, near: this.pur.near, bust: this.pur.bust / BUST_S, left: this.pur.left, block: this.pur.block, lane: this.pur.lane, tail: this.pur.tail, street: !!this.streetChase,
        escapeLeft: this.highlights.escapeLeft, escapeProgress: this.highlights.escapeProgress,
        goal: this.streetChase ? this.streetChase.goal(this.distance, p.s) : this.highlights.goal(this.overtakes, this.streak), time: this.pur.t, pace: this.pursuitPace, ...this.hudFloor(), ...this.hudChase(), pilot: this.drops.hud } : null,
    };
    this.ev.hud(h);
    // the car's own cluster shows the same facts (cockpit.ts / car-dash.ts): one object, filled in place
    const d = this.dashInfo;
    d.tripMi = this.distance / 1609.344; d.topMph = h.top; d.clock = h.clock; d.tempF = h.tempF;
    d.tune = h.tune; d.tank = h.tank; d.thrustLive = h.thrustLive; d.lock = h.groundLock; d.hop = h.hop;
    d.turn = h.dest ? h.turn : ''; d.nextMi = nextDist / 1609.344; d.navTo = navTo; d.dest = h.dest; d.destMi = destDist / 1609.344; d.road = h.road;
    d.heat = h.pursuit?.heat ?? 0; d.near = h.pursuit?.near ?? -1; d.wet = this.env.wet; d.station = Number(this.radio.current?.freq ?? 0); d.call = this.radio.current?.call ?? '';
    this.car.setDash(d);
  }
  private dashInfo = { tripMi: 0, topMph: 0, clock: '', tempF: 0, tune: '', tank: 0, thrustLive: false, lock: false, hop: '', turn: '' as Turn, nextMi: 0, navTo: '', dest: '', destMi: 0, road: '', heat: 0, near: -1, wet: 0, station: 0, call: '' };
  // the hop's state for the HUD and the cluster: in the air; a refusal's reason for HOP_SAY ms after it; ready when the
  // tank holds the default hop's gas at this speed (hopNeedAt); else charging or tank low
  private hopState() {
    const h = this.hyper, p = this.phys;
    if (!h.live) return '';
    if (p.airborne) return 'Airborne';
    if (performance.now() - this.hopLog.refusedAt < HOP_SAY && this.hopLog.refused) return this.hopLog.refused;
    return h.tank >= hopNeedAt(Math.abs(p.vx)) ? 'Hop ready' : h.charging ? 'Hop: charging' : 'Hop: tank low';
  }

  get inAnaheim() { return !!this.city; }
  /** the next exit onto Anaheim's streets within 2 km ahead on this freeway (Free Drive, nothing routed) */
  private streetExitAhead() {
    const p = this.phys, path = this.path;
    if (this.city || !path.main || this.routeTarget || this.venueState || !this.venueAllowed) return null;
    for (const j of path.out) {
      if (j.s < p.s + 140) continue;
      if (j.s > p.s + 2000) break;
      if (ANAHEIM_EXITS[j.to.id]) return { ramp: j.to, dist: j.s - p.s };
    }
    return null;
  }
  private streetPrompt(): Hud['streetPrompt'] {
    if (this.attract || this.over || this.venueState || this.streetChase || this.outing) return null;
    if (this.city) {
      if (this.streetRoute || this.mode !== 'free') return null;
      const label = this.cityMain || this.lastMain?.label;
      return label ? { id: label, kind: 'entrance', label, sub: 'Back to the freeway' } : null;
    }
    const ex = this.streetExitAhead();
    if (!ex) return null;
    const mi = ex.dist / 1609.34;
    return { id: `exit ${ex.ramp.id}`, kind: 'exit', label: STREETS_CLOSED ? VENUES[1].name : 'Anaheim streets', sub: `Exit ${mi < 0.2 ? 'ahead' : mi.toFixed(1) + ' mi'}${ex.ramp.name ? ' · ' + ex.ramp.name : ''}` };
  }
  /** a tap on the street prompt: guide to the exit ahead, or (on the streets) to the nearest entrance to your freeway */
  takeStreetPrompt() {
    if (this.city) {
      const label = this.cityMain || this.lastMain?.label;
      const ok = !!label && this.navigateTo(label);
      if (ok) this.ev.toast(`Follow the line to the ${label} entrance`, 'info');
      return ok;
    }
    const ex = this.streetExitAhead();
    if (!ex) return false;
    const r = this.net.route(this.path, Math.max(0, this.phys.s), ex.ramp);
    if (!r) return false;
    this.route = r; this.routeTarget = ex.ramp; this.routeVenue = null; this.navNow();
    this.ev.toast('Keep right · the exit puts you on Anaheim streets', 'info');
    return true;
  }
  get inAttract() { return this.attract; }
  // for the Feedback panel: the device and this drive, as numbers a player can paste to us. Nothing personal.
  report(): Report {
    const gl = this.renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const nav = navigator as Navigator & { deviceMemory?: number };
    const info = this.renderer.info, el = this.renderer.domElement;
    return {
      version: VERSION, host: location.protocol === 'file:' ? 'file' : location.host, ua: navigator.userAgent,
      screen: `${innerWidth}×${innerHeight} @${Math.round(devicePixelRatio * 100) / 100}`,
      pointer: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse',
      cores: navigator.hardwareConcurrency || 0, memoryGB: nav.deviceMemory ?? null,
      gpu: dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'not reported',
      quality: presetFor(this.settings).label, adaptive: this.settings.adaptive, pixelRatio: Math.round(this.renderer.getPixelRatio() * 100) / 100,
      buffer: `${el.width}×${el.height}`, fps: this.fps, calls: info.render.calls, tris: info.render.triangles, textures: info.memory.textures,
      mode: this.mode, attract: this.attract, road: this.path?.label || 'ramp', mph: Math.round(Math.abs(this.phys.vx) * MPH), density: this.density,
      cars: this.traffic.cars.length, runSeconds: Math.round(this.time),
      time: this.settings.time, weather: this.settings.weather, ultra: this.ultraOn(),
    };
  }
  // ----------------------------------------------------------------------------------------- progress (progress.ts)
  // what the progress engine says worth telling the player: cars opening, the Hypercar, goals, the passport. In a venue
  // the game's own toasts are hidden, so the venue card shows them (footMsg).
  private footMsg: ((t: string) => void) | null = null;
  private say(text: string, kind: 'good' | 'info' = 'good', prio?: 'result') {
    if (this.attract) return;
    if (this.footMsg) this.footMsg(text); else this.ev.toast(text, kind, prio);
  }
  private onProgress(e: ProgressEvent) {
    switch (e.type) {
      case 'carUnlock': { this.earnedCars(); const halo = e.car === HALO.after && this.carId === HALO.after && this.bodyOn(HALO.after) === HALO_BODY; this.say(e.via === 'case' ? `Unlocked: ${carById(e.car).name} · from an After Hours Case. It's yours for good` : `Unlocked: ${carById(e.car).name} · ${CAR_MILES[e.car]} miles driven${halo && e.car === HALO.after ? `. Your OC Halo drives like it from your next drive` : ''}`, 'good', 'result'); break; }
      case 'hypercar': this.earnedCars(); this.say("OC Hypercar unlocked: 400 miles and a 4:00 Heat 5 chase. It's yours for good", 'good', 'result'); break;
      case 'goal': this.say(`Goal done: ${e.text} · +${e.goal.cash} cash`); break;
      case 'allthree': dailyComplete(); this.say(`All three goals done · +${e.cash} cash`); break;
      case 'weekly': this.say(`Weekly challenge done: ${e.text} · +${e.weekly.cash} cash`); break;
      case 'streak': this.say(`${e.count}-day streak${e.saver ? " (this week's free saver used)" : ''}${e.cash ? ` · +${e.cash} cash` : ''}`); break;
      case 'stamp': if (this.tag && !this.tag.result) break;   // (saved all the same; a round shows nothing but the round)
        this.footMsg?.(`Passport stamp: ${e.label}`); break;
      case 'ladder': this.say(e.label); break;
      case 'member': this.say(`Welcome to ${MEMBERSHIPS[e.venue]?.name ?? 'the venue'}`); break;
      case 'break': this.say(GOAL_COPY.breakNote, 'info'); break;
      default: break;
    }
  }
  private readonly pin: TickIn = { mps: 0, driving: false, controls: { throttle: 0, brake: 0, steer: 0, handbrake: false }, tier: 'free' };
  /** the tier of this run (progress.ts TIER_MULT): Free Drive is always `free`; a timed run's tier is the menu's difficulty
   *  (runDiff), which is the same mapping tierOf makes from its traffic (light Easy, moderate Medium, expert Extreme) */
  get trafficTier() { return this.runDiff && this.mode !== 'free' ? this.runDiff : tierOf(this.density, this.mode); }
  /** what a run's own pay is multiplied by: 1.5 on Extreme (progress.ts TIER_CASH) */
  get cashMult() { return TIER_CASH[this.trafficTier]; }
  /** how this player comes by the OC Hypercar (founder.ts hypercarFrom): a Founder Edition, earned on Founders' Road, the
   *  regular one bought in the store, or null (not yours) */
  get hypercarFrom(): HypercarFrom {
    return hypercarFrom({ owner: this.settings.owner, plaque: has('plaque-founder-edition'), car: storeCars().owned.includes(FOUNDER_CAR), earned: this.progress.hypercarEarned() });
  }
  /** which edition that is: the Founder Edition (its numbered plaque, Glacier Silver and Founder Ice lights; owner mode
   *  counts), the standard car (earned, or the regular one from the store), or null */
  get hypercarEdition(): 'founder' | 'standard' | null { return editionOf(this.hypercarFrom); }

  // ----------------------------------------------------------------------------------------- the venues (Phase 3a)
  // Routed visits use the Anaheim parking aisle. The optional shortcut
  // on an unrouted exit and the title links still use automatic parking.
  private vr: Map<Path, VenueRamp> | null = null;
  private vramps() { return (this.vr ??= venueRamps(this.net)); }
  private get venueAllowed() { return !this.outing && !this.tag && !this.attract && !this.over && this.mode === 'free'; }
  venueState: { vr: VenueRamp; phase: 'parked' | 'leaving' | 'foot' | 'returning' } | null = null;
  private foot: Mounted | null = null;
  private footHost: HTMLDivElement | null = null;
  private crossing: CabinStep | null = null;
  // the driver's door in the drive scene follows the crossing's timeline (CabinStep.door), within the bay's limit,
  // which the walking page measured from its own parked cars
  private stepW: { car: string; W: (z: number) => number; card: number } | null = null;
  /** where the eye is on its way out: 0 in the cabin, 1 past the door card, 2 outside the skin */
  private stepSide() {
    if (this.stepW?.car !== this.shell) { const P = shapeFor(this.shell as CarId); this.stepW = { car: this.shell, W: curve(P.WP), card: P.cabinW }; }
    const p = this.car.root.worldToLocal(this.tmpV.copy(this.camera.position)), x = -p.x;
    return x > this.stepW.W(p.z) + (this.car.coach ? COACH_TILL : CABIN_TILL) ? 2 : x > this.stepW.card - 0.02 ? 1 : 0;
  }
  private setDoor(c: CabinStep) {
    const d = this.car.door; if (!d) return;
    const was = d.amount;
    d.limit = c.doorLimit; d.set(c.door); d.lighten(c.active ? c.adapt : 0, this.composer ? stepPatch(this.env.daylight, this.env.sunHeight) : undefined);
    // (2026-12-23, HD and Ultra) with the sun over the passenger's side the walking page's car shades its own doorway: all
    // of it casts there, its glass roof too. The drive's glass casts nothing, so the posts and the sill stood in full sun
    // and went dark in one frame at the swap. They go down into that shade as you step out, and come back on Drive on
    const y = this.car.root.rotation.y, s = this.env.sunDir, far = smoothstep(0, 0.3, s.x * Math.cos(y) - s.z * Math.sin(y));
    d.shade?.(c.active && !this.style ? c.bare * far * smoothstep(0.02, 0.4, this.env.daylight) : 0);
    // the latch (AudioEngine.latch): as the door starts to open, and as it shuts
    if (was === 0 && d.amount > 0) this.audio.latch(true, d.kind);
    else if (was > 0 && d.amount === 0) this.audio.latch(false, d.kind);
  }
  /** test hook: hold the driver's door at an opening outside a crossing (proof shots); null lets it go */
  doorPose: number | null = null;
  /** test hook: the driver's door now (kind, opening, hinge angle, how far its rear corner rose / stands out) */
  carDoor() { return this.car.door?.state() ?? null; }
  /** the owner's test build: wear a body that nothing offers yet ('' takes it off); '' elsewhere, whatever is asked (ultra/atelier.ts) */
  tryBody(id: string) { return tryBody(id); }
  /** test hook: a floating body now (hover.ts): its height 0..1, the seat's offset, the shell's lift and the air under it, or null */
  hoverState() { const h = this.car.hover; return h ? { up: +h.up.toFixed(4), sink: +h.sink.toFixed(4), lift: +h.lift.toFixed(4), air: +h.air.toFixed(4), gap: +(h.keel).toFixed(4) } : null; }
  /** test hook: the door's clipping report (preview/car-doors.ts doorClearance) for the car you drive */
  doorCheck() { const d = this.car.door; return d ? { kind: d.kind, ...doorClearance(this.shell as CarId, d), follow: d.followCheck() } : null; }
  /** test hook: the same for every body and both kinds, with each leaf's distance to a person at the walking spawn */
  doorCheckAll() { return clearanceAll(CAR_IDS as CarId[], { x: -SPAWN_SIDE, z: SPAWN_BACK }); }
  /** test hook: the crossing's own numbers (its game seconds, the door's clock) */
  crossState() { const c = this.crossing ?? this.doorTail; return c ? { progress: c.progress, elapsed: +c.elapsed.toFixed(3), door: +c.door.toFixed(4), returning: c.returning } : null; }
  /** test hook: the game's sound while the walk holds it (its context stays suspended; latches play on their own) */
  audioState() { return this.audio.state(); }
  private doorTail: CabinStep | null = null;
  private readonly walkCode = new Set<VenueId>();
  /** how wet the road under the car looks: the city's streets from dusk, the simulated rain anywhere */
  private roadWet() { return clamp(Math.max(this.city ? this.city.look.wet.value : 0, this.env.wet), 0, 1); }
  // (2026-12-29, the owner on their iPhone: "it takes like 15 seconds to get off") the walk was built from Park on, so a Get out
  // tapped soon after waited at the open door for all of it: 6 to 20 s here on Ultra. It is built on the way in now, a few ms of
  // a frame while the car rolls, and only put where you stopped at Park (Mounted.place). It goes again when you drive on past.
  private static readonly AHEAD = 1500;
  private static readonly PAST = 1900;
  private walkedAt: VenueId | null = null;
  private readonly lots: { id: VenueId; x: number; z: number }[] = [{ id: 'lot57', x: STREETS_CLOSED ? 1e9 : -5140, z: -8340 }, { id: 'stoppage', x: -6621, z: -9343 }];
  private walkAhead() {
    if (this.venueState || this.footHost) return;
    const { x, z } = this.phys, st = this.staged, far = (l: { x: number; z: number }) => Math.hypot(x - l.x, z - l.z);
    const can = !!this.city && this.venueAllowed && !this.streetChase && !this.gpuGone();
    const near = far(this.lots[0]) < far(this.lots[1]) ? this.lots[0] : this.lots[1];
    if (st) {
      const l = this.lots.find((v) => v.id === st.id)!;
      if (!can || far(l) > Game.PAST || (near !== l && far(near) < 500) || (!this.paused && this.steps % 60 === 0 && st.open !== this.walkKey())) this.dropStaged();
      return;
    }
    if (!can || this.paused || this.intro || this.starting || this.warming || this.swaps || this.still) return;
    const l = near, d = far(l); if (d > Game.AHEAD) { this.walkedAt = null; return; }
    const nearer = this.apart.id === l.id && this.apart.d - d > 0.02; this.apart = { id: l.id, d };
    if (this.walkedAt === l.id) { if (d < 120) return; this.walkedAt = null; }
    // (coming nearer, or in the lot already: not on the way out of it)
    if ((d > 70 && !nearer) || (!this.settings.owner && !this.progress.canEnter(l.id))) return;
    const own: { vs: Game['venueState'] } = { vs: null }, cross = this.makeCross(own); cross.held = true;
    const host = this.footHostFor(); host.hidden = true;
    this.keepWalk({ id: l.id, own, cross, host, mounted: this.mountFor(l.id, host, cross, true), open: this.walkKey(), card: !!this.car.door?.card?.() });
  }
  private apart: { id: VenueId | null; d: number } = { id: null, d: 0 };
  /** ms of a frame the hidden walk may take: little while the car rolls (more of a longer frame, which it lengthens no more than a short one), more
   *  at a walking pace, and most of it once the picture stands still */
  private walkPace() {
    const frame = this.fps > 0 ? 1000 / this.fps : 17, v = Math.abs(this.phys.vx);
    // (Get out tapped before it was built: the eye all but stands at the open door and waits for this alone: more of a
    // frame that is long anyway. At 60 a second STILL is most of one)
    const c = this.crossing;
    if (this.venueState) return c && c.progress > 0.2 && !c.ready ? clamp((frame - 17) * 5, STILL, 120) : clamp((frame - 17) * 2, STILL, 60);
    return v > 6 ? clamp(frame * 0.2, 3, 30) : v > 1 ? clamp(frame * 0.3, 6, 40) : clamp(frame * 0.5, 8, 40);
  }
  private preloadWalk() {
    const {x,z} = this.phys;
    const id = Math.hypot(x+5140,z+8340) < 200 ? 'lot57' : Math.hypot(x+6621,z+9343) < 200 ? 'stoppage' : null;
    if (!id || this.walkCode.has(id)) return;
    this.walkCode.add(id);
    void prepareVenue(id).catch(() => this.walkCode.delete(id));
  }
  /** where you are: null driving; else the venue, the ramp you came by and parked, getting out, on foot or driving off */
  venue() { const v = this.venueState; return v ? { id: v.vr.venue.id, name: v.vr.venue.name, phase: v.phase, ramp: v.vr.path.id, street: v.vr.exit.street, from: v.vr.exit.from } : null; }
  get venues() { return VENUES.map((v) => v.name); }
  /** Only the local lot can offer Park. An exit is still a live road. */
  private localVenue() {
    if (!this.city) return undefined;
    const p = this.phys;
    // The radius also touches Dupont and Anaheim Way. Only offer Park on
    // the actual aisles and the marked curbs at the cantina and studio.
    if (studioCurb(this.path,p.x,p.z)) {
      return { venue: STUDIO, path: this.path, sTerm: Infinity, exit: {
        ramps: [], street: STUDIO_ROAD, from: this.cityMain, sign: STUDIO.name, x:p.x, z:p.z,
      } };
    }
    const road = this.path.label;
    const ramp = road === LOT57_ROAD && Math.hypot(p.x+5140,p.z+8340) < 48 ? 1142 :
      (road === BAR_ROAD || road === 'South Claudina Way') && Math.hypot(p.x+6621,p.z+9343) < 65 ? 124 : null;
    return ramp ? this.vramps().get(this.net.paths[ramp]) : undefined;
  }
  // Park needs a near stop. phys.park() zeroes the car in one tick, so a Park tap at 40 mph used to stop it dead
  // (review 2026-12-16). The prompt shows once the car is down to a walking pace; a direct link starts stationary.
  private parkSlow() { return Math.abs(this.phys.vx) < PARK_SPEED; }
  arriveVenue(vr = this.localVenue()) {
    if (!vr || this.localVenue()?.venue !== vr.venue || this.venueState || !this.venueOk(vr.venue) || this.paused || !this.parkSlow()) return false;
    const auto = this.autoDrive;
    this.rewardsDrive.park(vr.venue !== STUDIO && !!this.city && this.manualPlay);
    this.venueState = { vr, phase: 'parked' };
    if (this.tag) this.tagVisit();                                 // a round's stop for the stash: the round goes on
    this.setRoute(null);
    this.input.clear();
    this.stopMile();
    this.bests.minute.broken();
    this.apPush = 0;
    this.car.settle(this.phys.vx);                                // the body rocks to rest on its springs (no snap)
    this.phys.park();
    this.car.snapshot(this.phys);
    this.lastVenueToast = 'Parked in Anaheim';
    this.adoptWalk();
    if (auto) this.ev.toast('Auto-drive off: you have control', 'info');
    const vs = this.venueState;
    // Leave the first half second to the car settling on its springs.
    // An earlier Get out starts the walk immediately. Drive on or a second
    // visit invalidates this specific park, even at the same venue.
    setTimeout(() => { if (this.venueState === vs && vs.phase === 'parked') this.stageVenue(vs); }, 500);
    return true;
  }
  lastVenueToast = '';
  /** Only a link or an explicit direct start may land here. Reuse the mapped
   * parking aisle and the live street world for the whole return trip. */
  async jumpToVenue(id: string, handoff?: { from: number; shown: () => void }): Promise<boolean> {
    const venue = VENUES.find(v => v.id === id);
    const start = venue && CITY_STARTS.find(s => s.label === 'Anaheim: ' + venue.name);
    if (!start) return false;
    await this.start('free', start.label, null, { explicitStart: true });
    this.handoff = handoff ?? null;
    try {
      if (this.localVenue()?.venue.id !== id || !this.arriveVenue()) return false;
      // A direct link can park before the first city frame. The menu's
      // camera is still on the freeway. Resolve the actual seat now so
      // CabinStep returns to this car, even when warm-up drew no frames.
      this.cam = 'cockpit'; this.camBlend = 1; this.input.freeLook = false;
      this.car.rest(true, this.roadWet(), REDUCED_MOTION, true);   // (a floating body is down already: nobody saw it land)
      this.car.update(0, 1, this.phys, false, this.time, this.path);
      this.updateCamera(1);
      this.stageVenue(this.venueState!);
      return await this.getOut();
    } finally { this.handoff = null; }
  }
  private handoff: { from: number; shown: () => void } | null = null;
  // the car's paint as it is drawn (a store paint if one is on), for your car in the venue's lot
  private paintNow() { const c = carById(this.shell); return equippedPaint(c.id)?.hex ?? paintFor(c, this.settings.paints); }
  private driveParked = false;
  private parkedAt = 0;
  // A phone can reach this lot with every freeway atlas from the menu
  // still uploaded. The parked drive keeps drawing while the venue builds.
  // Include hidden materials (the cockpit, the outside of the car) and sky
  // so a cancelled step or a camera turn needs no replacement street maps.
  private prepareWalkMemory() {
    if (!this.dev.phone || !this.city || this.approach || this.departure || this.ctxLost || this.warming || this.driveParked) return;
    this.trimTextures();
    this.releaseDriveTargets(false);
  }
  // (2026-12-22, the owner's iPhone ran out on Ultra in Anaheim) the freeway's own atlases stayed on the GPU in town,
  // about 76 MB nothing drew. On a phone they go once the streets stand alone (a street start, before its warm-up; a
  // drive in, once the ramp is out of sight), and come back one a frame from the entrance's own street on (awayTex:
  // reloadAway), before the freeway is on screen. The CPU images stay, so three uploads each again as it is asked for.
  private awayTex = new Set<THREE.Texture>();
  private trimTextures() {
    if (!this.dev.phone || !this.city || this.approach || this.departure || this.ctxLost || this.driveParked || !this.warmTex.size) return;
    const live = this.sceneTextures();
    for (const t of this.warmTex) {
      if (live.has(t) || t === this.scene.background || t === this.scene.environment || t.isRenderTargetTexture) continue;
      t.dispose();
      this.warmTex.delete(t); this.awayTex.add(t);
    }
  }
  private townAlone = false;
  private reloadAway() {
    const alone = !!this.city && !this.approach && !this.departure;
    if (alone && !this.townAlone) this.trimTextures();
    this.townAlone = alone;
    if (alone || !this.awayTex.size) return;
    if (!this.warmNeeded() || (!this.city && !this.departure)) { this.awayTex.clear(); return; }   // (another preset, or back on the freeway: uploaded as drawn)
    for (const t of this.awayTex) {
      this.awayTex.delete(t);
      if (!t.image) continue;
      this.renderer.initTexture(t); this.warmTex.add(t);
      break;
    }
  }
  // Settings and the governor can leave the targets of disabled passes
  // allocated. Active passes keep theirs through the last driving draw.
  private releaseDriveTargets(retired: boolean) {
    if (retired) {
      this.composer?.renderTarget1.dispose();
      this.composer?.renderTarget2.dispose();
      if (this.dev.phone) this.style?.pass.target.dispose();
    }
    if ((retired || !this.renderer.shadowMap.enabled) && this.env.sun.shadow.map) {
      this.env.sun.shadow.map.dispose();
      this.env.restoreShadows();
    }
    if (this.bloom && (retired || !this.bloom.enabled)) {
      this.bloom.renderTargetBright.dispose();
      for (const t of [...this.bloom.renderTargetsHorizontal, ...this.bloom.renderTargetsVertical]) t.dispose();
    }
    if (this.gtao && (retired || !this.gtao.enabled)) {
      // Three r160 exposes the normal target at runtime only.
      (this.gtao as GTAOPass & { normalRenderTarget?: THREE.WebGLRenderTarget }).normalRenderTarget?.dispose();
      this.gtao.gtaoRenderTarget.dispose();
      this.gtao.pdRenderTarget.dispose();
    }
  }
  // Hold the CPU scene, canvas, programs, car and traffic in place. Drop
  // their replayable GPU allocations while the walking renderer owns the view.
  private parkGpu() {
    if (this.driveParked || this.ctxLost) return;
    this.driveParked = true;
    this.programs.park(true);
    this.releaseDriveTargets(true);
    this.probe.park();
    this.env.parkSky();
    const textures = this.sceneTextures();
    for (const t of this.warmTex) textures.add(t);
    this.warmTex.clear();
    for (const t of textures) if (t.image && !t.isRenderTargetTexture) t.dispose();

    // Gantry faces own a live reference count. Retro's extra UV attributes
    // use a disposal hook too. Leave both intact until their actual unload.
    const geometry = new Set<THREE.BufferGeometry>();
    this.scene.traverse(o => {
      const mesh = o as THREE.InstancedMesh, g = mesh.geometry;
      if (!g || g.userData.signRef || g.attributes.retroU) return;
      if (mesh.isInstancedMesh) mesh.dispose();
      geometry.add(g);
    });
    for (const g of geometry) g.dispose();
  }
  // the game stops for the walk (its loop, its sound, its input) and starts again
  private hold(on: boolean) {
    if (!on) this.env.catchUp();
    if (on && this.city && this.venueState?.phase === 'leaving') this.parkGpu();
    if (!on && this.driveParked) {
      this.driveParked = false; this.parkedAt = 60;
      // The sky renders first, also advancing r160’s once-per-frame
      // geometry upload cache past the previous view’s shadow pass.
      if (!this.ctxLost) this.env.flushEnv(true);
    }
    if (on) { cancelAnimationFrame(this.raf); this.raf = 0; this.audio.suspend(); this.input.detach(); this.input.clear(); this.input.takeActions(); return; }
    this.input.attach(); this.input.clear(); this.input.takeActions();
    this.audio.start(); this.audio.resume(); this.audio.engineFade(true);
    this.last = performance.now(); this.acc = 0;
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }
  /** Keep rendering the drive during the step down to the lot. */
  // (owner, 2026-12-15, from an iPhone: getting out "took forever and was glitchy") the walking scene used to be built
  // at Get out, several seconds of work behind the head turn (measured: 7.4 s at Diamond Boulevard, frames up to 1.6 s
  // apart, on the suite's software renderer). It's now built as soon as you park, hidden and drawing nothing (the page
  // waits at CabinStep.canDrawLot), so Get out plays the step itself. Driving off drops it.
  // (2026-12-29) or before, on the way in (walkAhead): `own.vs` is the park it belongs to, null while you still drive
  private staged: { id: VenueId; own: { vs: Game['venueState'] }; cross: CabinStep; host: HTMLDivElement; mounted: Promise<Mounted>; open: string; card: boolean } | null = null;
  private keepWalk(st: NonNullable<Game['staged']>) {
    this.staged = st;
    st.mounted.then((m) => { void m.ready.catch(() => {}); }, () => { if (this.staged === st) this.dropStaged(); });
  }
  /** you have parked: the walk built on the way in is this visit's, with your car where it stands and the lot as it is now */
  private adoptWalk() {
    const st = this.staged, vs = this.venueState; if (!st || !vs || st.own.vs) return;
    // (a door card the cockpit had not made yet, another car or outfit, a round's stash: built again, as before)
    if (st.id !== vs.vr.venue.id || this.tag || st.open !== this.walkKey() || (!st.card && !!this.car.door?.card?.())) { this.dropStaged(); return; }
    st.own.vs = vs;
    this.prepareWalkMemory();
    const at = this.city?.lotArrival(st.id, this.phys), weather = this.env.currentWeather(), keep = this.driveListeners();
    void st.mounted.then((m) => { if (this.staged === st || this.footHost === st.host) m.place(at, weather, keep); }, () => {});
  }
  private makeCross(own: { vs: Game['venueState'] }): CabinStep {
    const app = this.host.parentElement, current = () => !!own.vs && this.venueState === own.vs;
    const cross: CabinStep = new CabinStep(this.camera, this.car.root, REDUCED_MOTION, () => {
      if (!current()) return;
      if (app) app.style.display = 'none';
      this.foot?.present();
      this.handoff?.shown();
    }, () => {
      if (!current() || this.crossing !== cross) return;
      this.leaveFoot(true);
      this.hold(false);
      // Draw before the browser can present the newly exposed canvas.
      this.frames++;
      this.updateCamera(1/60);
      if (!this.gpuGone()) this.draw(performance.now(), 1/60);
    }, () => { if (current()) this.hold(true); }, () => {
      if (!current() || this.crossing !== cross) return;
      // The last walking image has been drawn. Release its assets, keeping
      // its live canvas until the next refresh. Restore the visible maps and
      // sky now, so uploads for the first drive frame needn't wait behind
      // the sky filter. The two sets of scene resources never overlap.
      try { this.foot?.retireScene(); }
      catch (error) { console.warn('venue dispose', error); return; }
      if (this.driveParked && !this.gpuGone()) {
        uploadAhead(this.renderer, this.scene, this.camera);
        this.env.catchUp(); this.env.flushEnv();
      }
    });
    cross.doorKind = this.car.door?.kind ?? 'swing';
    return cross;
  }
  private footHostFor() {
    const host = document.createElement('div'); host.id = 'onfoot-host'; document.body.appendChild(host);
    // the walking page has a 3D context of its own; when it went (data-lost), for checkWalk
    host.addEventListener('webglcontextlost', () => {
      host.dataset.lost = String(performance.now());
      // (as onContextLost: on a phone in front of the player it is most likely memory, so Ultra is lighter from now on)
      if (this.dev.phone && this.preset().post && !document.hidden) markLean();
    }, true);
    host.addEventListener('webglcontextrestored', () => { delete host.dataset.lost; }, true);
    return host;
  }
  private walkWatch = 0;
  // The step between the car and the lot is drawn half by each page. With the walking page's context gone its half never
  // ends: on the way back the player is put in the seat at once; on the way out, once it has had its time to come back.
  private checkWalk() {
    const at = Number(this.footHost?.dataset.lost ?? 0), vs = this.venueState;
    if (!at || !vs || !(vs.phase === 'returning' || (vs.phase === 'leaving' && !document.hidden && performance.now() - at > GFX_WAIT_MS))) return;
    this.venueState = null;
    this.leaveFoot(); this.hold(false);
    if (this.paused) this.audio.suspend(); else this.audio.start();
    this.navNow();
  }
  // (the free Ultra try is for Free Drive: a venue walked into during it opens as it does for everybody)
  private walkQuality() { return venueQuality(tryRunning() && !ultraAllowed() ? 'low' : this.settings.quality, COARSE); }
  private mountFor(vid: VenueId, host: HTMLElement, cross: CabinStep | undefined, ahead = false) {
    // Shared by staging at Park and an immediate Get out before its timer.
    if (cross && !ahead) this.prepareWalkMemory();
    return mountVenue(vid, host, {
      ahead, pace: () => this.walkPace(), rolling: () => !this.venueState,
      crossing: cross,
      onContextRestored: (rebuild) => this.onContextRestored(rebuild),
      car: this.shell, paint: this.paintNow(), quality: this.walkQuality(), ...(VV_SHUT && vid === VV_ID && this.settings.time !== 'live' ? { clock: venueClock('night'), sky: 'night' as const } : { clock: venueClock(this.settings.time), sky: this.settings.time }),
      reducedMotion: REDUCED_MOTION, onDrive: () => { void this.drive(); },
      doors: this.car.door?.kind ?? 'swing', doorCard: this.car.door?.card?.() ?? null, doorSound: (open: boolean) => this.audio.latch(open, this.car.door?.kind ?? 'swing'),
      lotArrival: this.city?.lotArrival(vid, this.phys), far: this.camera.far,
      houseMiles: this.progress.s.miles,
      weather: this.env.currentWeather(),
      loadFrom: this.handoff?.from,
      keep: this.driveListeners(),
      stash: vid === 'lot57' ? this.tagStashFor() : undefined,
      round: vid === 'lot57' ? this.tagRoundFor() : undefined,
    });
  }
  // The driving renderer's own 'dispose' listeners, read off your car (drawn
  // all the way here; three keeps one such listener per renderer). The page
  // draws the same car materials, and its release leaves these on, so the
  // drive keeps those programs linked for the way back (embed.ts disposeTree).
  private driveListeners() {
    const keep = new Set<unknown>();
    this.car.root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      for (const mt of m ? (Array.isArray(m) ? m : [m]) : []) {
        for (const f of (mt as unknown as { _listeners?: Record<string, unknown[]> })._listeners?.dispose ?? []) keep.add(f);
      }
    });
    return keep;
  }
  /** everything the walk on foot is built from: a walk built ahead is only good while this is the same */
  private walkKey() {
    const s = this.settings, who = playableCharacter(s)?.id, c = this.driving;
    return JSON.stringify([this.walkQuality(), ultraAllowed(), who, s.driver, s.presentation, s.skin, this.wardrobe.read(who), c, this.paintNow(), equippedPaint(c)?.id, this.hypercarEdition,
      carFinish().key, fitted(c as CarId, this.hasCar(c), this.mode === 'free'), s.time, s.weather]);
  }
  /** (2026-12-27) back from the pause with another character, outfit, car or paint: the walk built ahead before it is thrown
   *  away and built again now, not on the frame you get out */
  private restage() {
    const st = this.staged; if (!st || st.open === this.walkKey()) return;
    this.dropStaged(); if (st.own.vs) this.stageVenue(st.own.vs);
  }
  /** build the walk ahead, behind the parked car (Anaheim's step only; a members-only door you can't open is skipped) */
  private stageVenue(vs: NonNullable<Game['venueState']>) {
    if (!this.city || this.staged || this.footHost || this.venueState !== vs || vs.phase !== 'parked') return;
    if (!this.settings.owner && !this.progress.canEnter(vs.vr.venue.id)) return;
    const own = { vs }, cross = this.makeCross(own); cross.held = true;
    const host = this.footHostFor(); host.hidden = true; const id = vs.vr.venue.id;
    this.keepWalk({ id, own, cross, host, mounted: this.mountFor(id, host, cross), open: this.walkKey(), card: true });
  }
  private dropStaged() {
    const st = this.staged; if (!st) return;
    this.staged = null;
    st.cross.cancel();
    void st.mounted.then((m) => { try { m.dispose(); } catch { /* already gone */ } }, () => {});
    st.host.remove();
    // (its textures' size and sharpness are the page's: the drive's own again)
    if (st.own?.vs === null) configureTextures(capPreset(QUALITY[this.settings.quality], this.dev).texture, this.renderer.capabilities.getMaxAnisotropy());
  }
  async getOut(): Promise<boolean> {
    const vs = this.venueState;
    if (!vs || !this.city || vs.phase !== 'parked' || this.paused) return false;
    // Vega & Vinnie's asks a one-time cash membership (owner mode skips it; the first visit is a free guest pass); the
    // HUD's Join button buys it
    const vid = vs.vr.venue.id, guest = !this.settings.owner && this.progress.guestPass(vid);
    if (!this.settings.owner && !this.progress.canEnter(vid)) {
      const m = MEMBERSHIPS[vs.vr.venue.id];
      this.ev.toast(`${m.name} is members only: ${m.price.toLocaleString()} cash for a lifetime entry. Join from the Get out panel`, 'info', 'result');   // (a price: never cut short for a reward)
      return false;
    }
    if (guest) { const m = MEMBERSHIPS[vid]; this.ev.toast(`Guest pass: your first visit to ${m.name} is on the house. After tonight, entry is ${m.price.toLocaleString()} cash, once`, 'info', 'result'); }
    vs.phase = 'leaving'; this.navNow();
    this.audio.engineFade(false);                                 // the engine off as the door opens (the latch: CabinStep)
    const current = () => this.venueState === vs;
    // a walk built ahead while parked (stageVenue) takes the seat as it is now; else build it here, as before
    // (not one built at a graphics setting, with a character, an outfit, a car or a paint that has changed since)
    if (this.staged && this.staged.open !== this.walkKey()) this.dropStaged();
    if (this.staged && this.staged.own.vs !== vs) this.dropStaged();
    const st = this.staged; this.staged = null;
    const cross = st?.cross ?? this.makeCross({ vs });
    cross.rebase(this.camera, this.car.root, this.car.hover?.sink ?? 0);
    cross.held = false;
    this.crossing = cross;
    const handoff = this.handoff;
    this.input.detach(); this.input.clear(); this.input.takeActions();
    const host = st?.host ?? this.footHostFor();
    this.footHost = host;
    if (this.tag?.visit) { this.tagFoot?.dispose(); this.tagFoot = mountTagFoot(host, (down) => this.tag?.visit?.round?.press(down), REDUCED_MOTION); this.tagFootShow(); }
    this.setFoot(true);
    try {
      const mounted = await (st?.mounted ?? this.mountFor(vid, host, cross));
      if (!current()) {
        mounted.dispose(); void mounted.ready.catch(() => {}); return false;
      }
      this.foot = mounted;
      await mounted.ready;
      if (!current()) return false;
      await cross.entered;
      if (this.venueState === vs) { vs.phase = 'foot'; this.startFootPoll(vs.vr.venue); }
      return true;
    } catch (e) {
      if (!current()) return false;
      this.leaveFoot(); this.hold(false);
      if (this.venueState === vs) vs.phase = 'parked';
      this.navNow();
      handoff?.shown();
      this.ev.toast(`Couldn't open ${vs.vr.venue.name}: ${String((e as Error)?.message ?? e).slice(0, 120)}`, 'bad');
      return false;
    }
  }
  // the venue's page off (disposed: its renderer, people, listeners and hooks), the game's UI back
  private leaveFoot(stepping = false) {
    // (a step cut short, by a lost page, a quit or a restart: nobody is left to ease the worn stones, the thinned shadow
    // and the dark light strips back, and the stones ride on the car)
    if (!stepping) { this.crossing?.cancel(); STEP_HOLD.clear(); this.crossing = null; this.car?.door?.lighten(0); this.car?.door?.shade?.(0); this.car?.dimStrips(0); STEP_U.bare.value = 0; }
    this.stopFootPoll();
    const f = this.foot; this.foot = null;
    try { f?.dispose(); } catch (e) { console.warn('venue dispose', e); }
    this.footHost?.remove(); this.footHost = null;
    const app = this.host.parentElement; if (app) app.style.display = '';
    configureTextures(capPreset(QUALITY[this.settings.quality], this.dev).texture, this.renderer.capabilities.getMaxAnisotropy());
    if (!stepping) this.setFoot(false);
    this.resize(!this.city);
  }
  // a quit or a new drive while parked or on foot: no fade, nothing to drive back to
  private leaveVenue() { this.dropStaged(); if (!this.venueState) return; const foot = !!this.footHost || !!this.crossing || this.venueState.phase === 'foot'; this.venueState = null; if (foot) { this.leaveFoot(); this.hold(false); } this.tagCamBack(); }
  // The venue passport while you walk (progress.ts): once a second the venue page's `passport()` hook says where you are, whether you
  // sit, order or talk and whether it is paused; the game turns that into stamps, active time, Road Points and (at Vega &
  // Vinnie's, for members) marketer cash. Standing still for 30 s counts as idle; sitting or talking counts for up to 10 min.
  private footPoll = 0; private footCard: VenueCard | null = null;
  private startFootPoll(venue: Venue) {
    this.stopFootPoll();
    const id = venue.id;
    const pv = passportVenue(id), host = this.footHost; if (!pv || !host) return;
    const pr = this.progress;
    // A single walk includes the studio, the taproom and their connecting
    // sidewalk. Stamp a visit only after actually reaching the taproom site.
    const enter = () => {
      pr.venueEnter(id);
      if (!this.deviceRun && !this.attract) played(id);
      const card = this.footCard = mountVenueCard(host, id, pr);
      this.footMsg = (t) => card.say(t);
      return card;
    };
    let card = venue === STUDIO ? null : enter();
    let last = performance.now(), clock = 0, lastAct = 0, holdFrom = -1e9, px = NaN, pz = NaN, spot = '', sat = false, talked = false, orders = 0;
    const step = () => {
      const now = performance.now(); let dt = (now - last) / 1000; last = now; dt = Math.min(dt, 2);
      const hook = (window as unknown as { __onfoot?: { passport?: () => { spot: string | null; sitting: boolean; moving: boolean; talking: boolean; orders: number; paused: boolean; x: number; z: number } } }).__onfoot?.passport;
      if (typeof hook !== 'function') return;
      let s: ReturnType<NonNullable<typeof hook>>; try { s = hook(); } catch { return; }
      if (id === 'lot57') {
        const x = s.x - TAPROOM_ORIGIN.x, z = s.z - TAPROOM_ORIGIN.z;
        if (x > TAPROOM_SITE.x1 || (!card && (x < TAPROOM_SITE.x0 || z < TAPROOM_SITE.z0 || z > TAPROOM_SITE.z1))) {
          card?.update(false);
          return;
        }
      }
      card ??= enter();
      clock += dt;
      if (s.spot && s.spot !== spot) { pr.venueSpot(id, s.spot); lastAct = clock; }
      spot = s.spot ?? '';
      if (Math.hypot(s.x - px, s.z - pz) > 0.3 || s.moving) lastAct = clock;
      px = s.x; pz = s.z;
      if (s.sitting && !sat) { pr.venueDid(id, 'sit'); lastAct = holdFrom = clock; }
      sat = s.sitting;
      if (s.talking && !talked) { pr.venueDid(id, 'talk'); lastAct = holdFrom = clock; }
      talked = s.talking;
      if (s.orders > orders) { pr.venueDid(id, 'order'); lastAct = clock; }
      orders = Math.max(orders, s.orders);
      const holding = (s.sitting || s.talking) && clock - holdFrom <= SIT_IDLE_SECS;
      const active = !s.paused && !document.hidden && (clock - lastAct <= VENUE_IDLE_SECS || holding);
      pr.venueTick(id, dt, { active, social: s.talking });
      card.update(active);
    };
    this.footPoll = window.setInterval(step, 1000);
    this.progress.save();
  }
  private stopFootPoll() {
    if (this.footPoll) { clearInterval(this.footPoll); this.footPoll = 0; }
    this.footMsg = null;
    this.footCard?.dispose(); this.footCard = null;
    this.earnedCars(); this.progress.save(); this.profile.save();
  }
  /** Return to the same parked seat. The world stays mounted throughout. */
  async drive(): Promise<boolean> {
    const vs = this.venueState;
    if (!vs || !this.city || (vs.phase !== 'foot' && vs.phase !== 'parked')) return false;
    const fromFoot = vs.phase === 'foot', cross = this.crossing;
    if (fromFoot && !cross) {
      // (unreachable today: every walk has a crossing) Never leave Drive doing nothing. Take the walking page down and
      // sit in the same bay, the drive held still behind it, with no fade (review 2026-12-16).
      this.leaveFoot(); this.hold(false);
      this.venueState = null; this.tagCamBack();
      this.audio.start(); this.navNow(); return true;
    }
    this.walkedAt = vs.vr.venue.id;                               // (on your way out: nothing is built again until you turn round)
    if (!fromFoot) this.dropStaged();
    vs.phase = 'returning'; this.navNow();
    if (fromFoot && cross) {
      this.stopFootPoll();
      await cross.returnToSeat();
      if (this.venueState !== vs) return false;
      this.crossing = null;
      if (this.view3() === 'chase') this.chaseHome = { p: this.camera.position.clone(), q: this.camera.quaternion.clone(), car: this.car.root.position.clone(), fov: this.camera.fov, t: 0, T: 0, turn: 0 };
      if (cross.doorBusy) this.doorTail = cross;
      this.setFoot(false);
    }
    this.venueState = null; this.tagCamBack();
    if (!this.paused) this.audio.start();                         // (paused: a lost picture's card is up)
    this.navNow(); return true;
  }

  // testing aids: run the simulation ahead with fixed controls (or the autopilot), without waiting for frames
  // (`gas`: the driver's gas under Auto-drive, as a held key gives it)
  fastForward(seconds: number, c: Partial<Controls> = {}, cruise = 0, gas = 0) {
    this.endIntro('test');                                        // (the suite's own clock: an intro still up ends, control first)
    Object.assign(this.input.c, c);
    this.input.c.noLine = false;                                  // (the autopilot sets it again each step it steers)
    this.takeOver(Math.abs(c.steer ?? 0) > 0.02 || !!c.handbrake, (c.brake ?? 0) > 0.05 || !!c.handbrake);
    if (c.steer !== undefined || c.brake !== undefined || c.handbrake) this.drops.ask(c.steer ?? 0, (c.brake ?? 0) > 0.05 || !!c.handbrake);
    for (let t = 0; t < seconds; t += DT) {
      if (IOS_APP && adHooks.run.hold) break;                     // (the app build: held at a bust while the continue card is up)
      if (cruise > 0) this.autopilot(this.input.c, cruise);
      else if (this.autoDrive) this.autopilot(this.input.c, this.autoCruise, gas);
      else this.drops.wheel(DT, this.input.c, this.phys, this.path, this.traffic, this.worldScale);
      this.simulate(DT);
      if (this.steps % 24 === 0) this.stream(1);
    }
  }
  get stats() {
    return { roads: this.roads.count, tiles: this.terrain.count, traffic: this.traffic.cars.length, path: this.path.label, main: this.path.main, id: this.path.id, s: this.phys.s, d: this.phys.d, v: this.phys.vx,
      x: this.phys.x, z: this.phys.z, y: this.phys.y, scale: this.renderScale, calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles, switches: this.switches,
      visited: [...this.visited], route: this.route.map((j) => j.to.label), score: this.score, streak: this.streak, wrongWay: this.wrongWay, sky: this.skyMode };
  }

  dispose() {
    clearTimeout(this.gfxTimer);
    this.leaveCity();
    this.stopMile();
    removeEventListener('ocu:bar', this.askBar); this.bar?.close();
    removeEventListener('pointerdown', this.menuTouch, true); removeEventListener('keydown', this.menuTouch, true); this.menuMusic.stop();
    this.leaveVenue(); this.progress.save();
    cancelAnimationFrame(this.raf);
    this.offWardrobe();
    this.offStore();
    removeEventListener('resize', this.onResize);
    this.offFinish();
    this.resizeObs?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const k of ['pointerdown', 'pointerup', 'pointercancel']) window.removeEventListener(k, this.onFinger, { capture: true });
    this.input.detach();
    const cv = this.renderer.domElement;
    cv.removeEventListener('webglcontextlost', this.onContextLost);
    cv.removeEventListener('webglcontextrestored', this.onContextRestore);
    this.restorers.clear();
    this.style?.detach(); this.style = null;
    this.fire?.dispose(); this.fire = null;
    this.shadows?.dispose();
    this.offBodywork(); this.car.releaseBodywork();
    this.reflected?.dispose();
    STEP_HOLD.leave('drive', this.renderer); this.renderer.dispose();
  }
}

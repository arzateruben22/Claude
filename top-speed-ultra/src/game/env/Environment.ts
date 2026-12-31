// The sky over Orange County: an atmospheric sky with the sun where it really is (from this device's clock, or a
// chosen time), sunlight and skylight that follow it, haze and fog by the weather, clouds, rain, stars and the moon
// at night, soft sun shadows that follow the car, and reflections from the sky (image-based lighting).
// Weather is chosen in Settings or changes on its own ("Changing"). Nothing here is fetched: no live weather data.

import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as T from '../textures';
import { fbm2, clamp, lerp, smoothstep } from '../util';
import { FilmFog, FilmSky } from './FilmSky';
import { FilmHills } from './FilmHills';

import { beforeTone, newTone, skyTone } from './skyTone';
import { GameDate, gameNow, gameSun, clockLabel } from '../gameClock';

export type TimeOfDay = 'live' | 'sunrise' | 'day' | 'sunset' | 'night';
export type Weather = 'clear' | 'cloudy' | 'rain' | 'fog' | 'mist' | 'changing';
type Sky5 = Exclude<Weather, 'changing'>;

export const HAZE = new THREE.Color(0xa9bfd6);
const LAT = 33.72, LON = -117.83;

// where the sun is for a moment and place: altitude and azimuth (from north, clockwise), radians
export function sunPosition(date: Date, lat = LAT, lon = LON) {
  const rad = Math.PI / 180, d = date.getTime() / 86400000 - 10957.5;
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const ha = (gmst * 15 + lon) * rad - ra, la = lat * rad;
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha));
  return { alt, az };
}
// x east, y up, z south
const dirFrom = (alt: number, az: number, out = new THREE.Vector3()) => out.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).normalize();

// sunset: the sun 5.5° up at azimuth 292° (a late-June sunset over OC). The procedural mountain ring's crest is
// 3° to 12° high round the compass and 5.1° there, its lowest in the western half (6.9° at the old 258°, where a 3°
// sun never showed), so the whole disc and its lens flare clear the ridge while daylight stays 0.91, under day's 1
const PRESETS: Record<Exclude<TimeOfDay, 'live'>, { alt: number; az: number }> = {
  sunrise: { alt: 4, az: 100 }, day: { alt: 55, az: 195 }, sunset: { alt: 5.5, az: 292 }, night: { alt: -28, az: 330 },
};
// the simulated temperature (tempF): the hour each preset stands for, and what each weather takes off
const TEMP_HOUR: Record<Exclude<TimeOfDay, 'live'>, number> = { sunrise: 6.5, day: 12.5, sunset: 19.5, night: 23 };
const TEMP_WX: Record<Sky5, number> = { clear: 0, cloudy: -3, rain: -8, fog: -6, mist: -4 };
const WX: Record<Sky5,{ turb: number; sun: number; sky: number; cloud: number; cloudDark: number; fogNear: number; fogFar: number; haze: number; wet: number; grip: number }> = {
  clear:  { turb: 1.3, sun: 1,    sky: 1,    cloud: 0.78, cloudDark: 0,    fogNear: 220, fogFar: 1,    haze: 0xa9bfd6, wet: 0, grip: 1 },
  cloudy: { turb: 5,   sun: 0.42, sky: 0.72, cloud: 1,    cloudDark: 0.5,  fogNear: 180, fogFar: 0.9,  haze: 0x9ea6b0, wet: 0, grip: 1 },
  rain:   { turb: 9,   sun: 0.2,  sky: 0.5,  cloud: 1,    cloudDark: 0.65, fogNear: 50,  fogFar: 0.55, haze: 0x7f8891, wet: 1, grip: 0.8 },
  fog:    { turb: 10,  sun: 0.3,  sky: 0.62, cloud: 0.7,  cloudDark: 0.3,  fogNear: 12,  fogFar: 0.14, haze: 0xb2b7bc, wet: 0.35, grip: 0.95 },
  mist:   { turb: 4,   sun: 0.65, sky: 0.85, cloud: 0.8,  cloudDark: 0.15, fogNear: 50,  fogFar: 0.42, haze: 0xbfc8d2, wet: 0.1, grip: 0.98 },
};

// the light under an overcast sky: a near-neutral, slightly cool sky light, a grey ground bounce, a cool sun. Red sits
// a touch above green in each: the asphalt and concrete maps lean green and went cyan under a plain cool light.
const GOLDEN_FILL = new THREE.Color(0xffc489);
const OVERCAST_SKY = new THREE.Color(0.88, 0.86, 0.93), OVERCAST_GROUND = new THREE.Color(0.44, 0.42, 0.45), OVERCAST_SUN = new THREE.Color(0.93, 0.93, 1);
// (freeway pass 4) the environment map at night, for the game (Environment.nightLights): its ground by day, the tan
// it always was; at night a dark neutral grey (a tenth of a mid grey: the lit road and verge, not a sunlit tan); and
// the street lamps' glints in its sky after dark, a warm white near the pools' sodium amber, ENV_LAMP_I bright
const ENV_GROUND = new THREE.Color(0x8a8070);
const ENV_GROUND_NIGHT = new THREE.Color(0x818181).multiplyScalar(0.1);
const ENV_LAMP = new THREE.Color(1, 0.86, 0.66), ENV_LAMP_I = 6;

// red, green and blue in one 32-bit word (R11F_G11F_B10F), where the device can draw into it

export const packFloats = (r: THREE.WebGLRenderer) => r.capabilities.isWebGL2 && r.extensions.has('EXT_color_buffer_float');
export const packed = (t: THREE.Texture) => { const x = t as unknown as { internalFormat: string; format: string }; x.internalFormat = 'R11F_G11F_B10F'; x.format = 'RGB'; };
/** a reflection filter whose maps are packed so (its scratch target too) */
export const packedFilter = (pm: THREE.PMREMGenerator) => {
  const own = pm as unknown as { _allocateTargets(): THREE.WebGLRenderTarget; _pingPongRenderTarget: THREE.WebGLRenderTarget | null }, make = own._allocateTargets.bind(pm);
  own._allocateTargets = () => { const t = make(); packed(t.texture); if (own._pingPongRenderTarget) packed(own._pingPongRenderTarget.texture); return t; };
  return pm;
};
interface State { alt: number; az: number; turb: number; sun: number; sky: number; cloud: number; cloudDark: number; fogNear: number; fogFar: number; haze: THREE.Color; wet: number; grip: number }

// how far apart two skies are, as update() measures its easing
const apart = (a: State, b: State) => {
  let d = Math.abs(Math.atan2(Math.sin(a.az - b.az), Math.cos(a.az - b.az)));
  for (const k of ['alt', 'turb', 'sun', 'sky', 'cloud', 'cloudDark', 'fogNear', 'fogFar', 'wet', 'grip'] as const) d += Math.abs(a[k] - b[k]);
  return d;
};

export class Environment {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly sky: Sky;
  readonly clouds: THREE.Mesh;
  readonly mountains: THREE.Mesh;
  readonly stars: THREE.Points;
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  // the sun's lens flare, drawn in screen space over the finished frame (see updateFlare)
  readonly flare = new THREE.Group();
  private flareScene = new THREE.Scene();
  private flareCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  private flareEls: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; base: THREE.Color; d: number; size: number; gain: number }[] = [];
  private flareRay = new THREE.Raycaster();
  private flareRoots: THREE.Object3D[] = [];
  private flarePropRoots: THREE.Object3D[] = [];
  private flareBlocker: ((origin: THREE.Vector3, dir: THREE.Vector3) => boolean) | null = null;
  private flareHits: THREE.Intersection[] = [];
  private flareTick = 0;
  private flareClear = 1;          // the last raycast: 1 nothing between the camera and the sun, 0 something
  private flareOpen = 1;           // the same, blended over 0.3 s
  private flareClock = 0;
  private ridge = new Float32Array(0);
  readonly flareStats = { k: 0, ndc: [0, 0], open: 1, ridge: 1, rayMs: 0, hit: '' };
  private rain: THREE.LineSegments | null = null;
  private drops = new Float32Array(0);
  private shadowSize = 0;
  private snapX = new THREE.Vector3();
  private snapY = new THREE.Vector3();
  private snapF = new THREE.Vector3();
  private farPlane = 2000;
  private renderer: THREE.WebGLRenderer;
  private envSky: Sky;
  private envScene = new THREE.Scene();
  private envSkies = new THREE.Group();
  /** (the Ultra leap, 2026-12-22) High's and Ultra's own sky, light and haze (FilmSky): null on every other look */
  film: FilmSky | null = null;
  /** and their own far ranges (FilmHills), a child of `mountains`, drawn over it by day in its place */
  hills: FilmHills | null = null;
  // (freeway pass 4) the environment map's ground, and its street lamps at night (apply(), when nightLights is on)
  private envGround = new THREE.MeshBasicMaterial({ color: ENV_GROUND });
  private envLampMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
  private envLamps: THREE.Mesh;
  /** the environment map's street-lamp glints (a ring of discs 50 m out, shown after dark): the reflection probe draws
   *  them behind the real surroundings too, so the car's map by night is the sky map's with the place standing in it */
  get lampRing(): THREE.Mesh { return this.envLamps; }
  /** the environment map's own sky (brighter than the visible one under cloud: see apply): the probe's backdrop, so
   *  the car is lit from the same sky as everything that takes the sky map */
  get mapSky(): THREE.Object3D { return this.envSkies; }
  /** the rain's streaks (they ride with the main camera: left out of the probe's faces), or null in the dry */
  get rainLines(): THREE.Object3D | null { return this.rain; }
  // (freeway pass 4) the game turns this on (Game): the environment map's ground darkens after dark and the street
  // lamps' glints come up in its sky; and the visible sky glows low down at night over a darker range. Off, the map
  // and the sky are as they were at every hour (the on-foot pages dim its ground themselves, and the preview pages
  // keep what they were tuned with).
  nightLights = false;
  /** (2026-12-28, owner: "Make sure night time looks just as goated") Ultra's own night, clear weather: the visible sky is lit by a
   *  moon that stands where the night's lamp shines from (the sky's own shader, its sun set there: a disc, the air bright round
   *  it, the air faintly lit), the stars brighter, the cloud silver, a deep blue low in the sky and
   *  a stronger moonlight. Uniforms and colours only: no program, no pass, nothing drawn that was not. Off, everything is as it was. */
  set deepNight(on: boolean) { if (on !== this.deep) { this.deep = on; this.apply(); } }
  get deepNight() { return this.deep; }
  private deep = false;
  private envT = 0;
  private envDirty = true;
  private envTex: THREE.Texture | null = null;
  time: TimeOfDay = 'day';
  weather: Weather = 'clear';
  private cur: State; private tgt: State;
  private liveT = 0;
  private easeT = 0;                 // (the running clock) how long another hour or weather still has to ease in
  private overcastK = 0;
  overcastDeck = 1;                  // how much of the rain sky's grey deck is applied (tests and the before/after frames: 0 is the sky as it was)
  private deckK = 0;
  /** (tests) the grey deck now: 0 clear .. 1 rain by day */
  get deck() { return this.deckK; }

  constructor(private scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.sky = new Sky();
    this.sky.scale.setScalar(1800);
    this.sky.renderOrder = -3;
    tameSky(this.sky, 0.36);
    scene.add(this.sky);
    this.envSky = new Sky(); this.envSky.scale.setScalar(900); tameSky(this.envSky, 0.36);
    this.envSkies.add(this.envSky); this.envScene.add(this.envSkies);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(800, 32), this.envGround);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -2; this.envScene.add(ground);
    // (freeway pass 4) the lamps: two rings of small discs facing the centre, 50 m out (inside the PMREM's 100 m far
    // plane), 16 at 12 degrees up (the far lamps along the road) and 12 at 30 (the near heads), as one mesh
    {
      const parts: THREE.BufferGeometry[] = [], o = new THREE.Object3D();
      for (const [el, n, ph] of [[12, 16, 0], [30, 12, 0.5]]) {
        for (let k = 0; k < n; k++) {
          const a = ((k + ph) / n) * Math.PI * 2, e = (el * Math.PI) / 180;
          o.position.set(Math.cos(a) * Math.cos(e) * 50, Math.sin(e) * 50, Math.sin(a) * Math.cos(e) * 50);
          o.lookAt(0, 0, 0); o.updateMatrix();
          parts.push(new THREE.CircleGeometry(1.6, 12).applyMatrix4(o.matrix));
        }
      }
      this.envLamps = new THREE.Mesh(mergeGeometries(parts)!, this.envLampMat);
      parts.forEach((g) => g.dispose());
      this.envLamps.visible = false; this.envScene.add(this.envLamps);
    }

    this.sun = new THREE.DirectionalLight(0xfff1dc, 3.1);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbcd2ee, 0x7a6a55, 0.55);
    scene.add(this.hemi);
    scene.fog = new THREE.Fog(HAZE.clone(), 220, 2000);
    scene.background = HAZE.clone();

    // (freeway pass 1: the deck is a level layer of cloud in perspective. Each vertex takes the uv of the point where
    // the eye's ray through it meets a flat plane overhead, so the field closes up into flat rows toward the horizon;
    // its alpha fades the last few degrees into the haze. The eye sits CLOUD_DROP below the dome's centre and the dome
    // is CLOUD_FLAT high on a clear day: both as update() and apply() set them.)
    const cg = new THREE.SphereGeometry(5200, 64, 28, 0, Math.PI * 2, 0, Math.PI * 0.42);
    {
      const cp = cg.getAttribute('position'), cuv = cg.getAttribute('uv'), cc = new Float32Array(cp.count * 4);
      for (let i = 0; i < cp.count; i++) {
        const x = cp.getX(i), z = cp.getZ(i), y = Math.max(40, cp.getY(i) * CLOUD_FLAT + 5200 * CLOUD_DROP);
        cuv.setXY(i, 0.5 + 0.4 * x / y, 0.5 + 0.4 * z / y);
        cc[i * 4] = cc[i * 4 + 1] = cc[i * 4 + 2] = 1; cc[i * 4 + 3] = smoothstep(0.085, 0.2, y / Math.hypot(x, z));
      }
      cg.setAttribute('color', new THREE.BufferAttribute(cc, 4));
    }
    const ct = T.cloudField();
    this.clouds = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ map: ct, vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, opacity: 0.9, color: 0xffffff }));
    this.clouds.renderOrder = -2;
    scene.add(this.clouds);

    // the sun's lens flare: a warm glow at the sun and a few ghosts down the lens axis. Each is a plane in a
    // screen-space scene (x in units of the screen's height, so they stay round and the same size in portrait and
    // on any pixel ratio) that renderFlare() draws over the finished frame. three's Lensflare is not used: it
    // reads the framebuffer back for its occlusion test, which fails on the multisampled target High and Ultra
    // render into (it drew a black square there). Occlusion is a raycast toward the sun instead (updateFlare).
    const glow = T.flareGlow(), ghost = T.flareGhost(), pg = new THREE.PlaneGeometry(1, 1);
    // texture, height as a share of the screen's, where on the axis (0 the sun, 0.5 the centre, 1 opposite), tint, gain
    const els: [THREE.Texture, number, number, number, number][] = [[glow, 0.26, 0, 0xfff0d8, 1.7], [ghost, 0.05, 0.42, 0xffd6a0, 0.9], [ghost, 0.095, 0.6, 0xc4dcff, 0.6], [ghost, 0.035, 0.78, 0xffe4bc, 0.9], [ghost, 0.15, 1.02, 0xcad4ff, 0.45]];
    for (const [t, size, d, col, gain] of els) {
      const mat = new THREE.MeshBasicMaterial({ map: t, color: col, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, fog: false });
      const mesh = new THREE.Mesh(pg, mat); mesh.frustumCulled = false; mesh.scale.setScalar(size * 2);
      this.flare.add(mesh); this.flareEls.push({ mesh, mat, base: new THREE.Color(col), d, size, gain });
    }
    this.flare.visible = false;
    this.flareScene.add(this.flare);
    this.flareRay.far = 400;

    // distant mountains: a ring of hazy ridges that travels with you (the real ones nearby come from the terrain)
    const n = 256, pos: number[] = [], idx: number[] = [], col: number[] = [];
    this.ridge = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, h = 180 + 520 * fbm2(Math.cos(a) * 3 + 10, Math.sin(a) * 3, 5, 3) ** 1.6 * 2.2;
      const R = 4200;
      this.ridge[i] = h;
      pos.push(Math.cos(a) * R, -60, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
      // (freeway pass 1: the haze thickest at the range's foot and thinning up it: the foot the haze's own colour, the
      // crest a shade darker and bluer, where it was one flat tone cut out against the sky)
      col.push(1.06, 1.06, 1.05, 0.74, 0.79, 0.9);
      if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    // (freeway pass 5: by day the ring read as one flat tone from foot to ridge, a single far range with nothing in it.
    // Now a nearer, lower line of foothills stands in front of it in the same mesh (no draw call more; 512 triangles),
    // its crest darker and less hazed than the far one's, so the far range reads behind a ridge line as layered haze
    // does. It stays under the far crest in every direction (its height at most FOOT_K of the far one's, as seen from
    // the middle), so the sun still sets behind the far ridge (ridgeAltitude))
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, R = 4200 * FOOT_R;
      const h = Math.min(this.ridge[i] * FOOT_R * FOOT_K, 70 + 260 * fbm2(Math.cos(a) * 6 - 21, Math.sin(a) * 6 + 4, 4, 11) ** 1.3 * 2);
      pos.push(Math.cos(a) * R, -60, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
      col.push(1.0, 1.0, 1.0, FOOT_CREST[0], FOOT_CREST[1], FOOT_CREST[2]);
      if (i < n) { const k = (n + 1 + i) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); mg.setIndex(idx);
    // it writes depth, so the clouds (drawn later, being transparent) stop showing through the ridges; the stars
    // are drawn just before it (see below) and it paints over them
    this.mountains = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ color: 0xa3abb6, vertexColors: true, fog: false, side: THREE.DoubleSide, depthWrite: true }));
    this.mountains.renderOrder = -1;
    scene.add(this.mountains);

    // stars, for the night: 1400 points over the upper sky (even on the sphere down to 3°, thinned under 10°,
    // where haze dims them and the ridge hides most). Each has its own brightness (a power law: a handful
    // bright, most faint, dimmer near the horizon), tint (blue-white to warm) and size, and the shader draws it
    // round. The brightest is 0.78, under the bloom pass's threshold (0.92), so none blooms into a cross.
    // They're additive and sit in the opaque pass right after the sky dome, so the mountain ring (drawn next)
    // paints over them whatever the depth buffer's precision; they write no depth, so the scene draws over them.
    const sp: number[] = [], sc: number[] = [], ss: number[] = [];
    while (ss.length < 1400) {
      const th = Math.random() * Math.PI * 2, y = 1 - Math.random() * 0.95;
      if (y < 0.17 && Math.random() > y / 0.17) continue;
      const r = Math.sqrt(1 - y * y), warm = Math.random();
      const b = 0.78 * (0.03 + 0.97 * Math.random() ** 5) * lerp(0.35, 1, smoothstep(0.05, 0.35, y));
      sp.push(r * Math.cos(th), y, r * Math.sin(th));
      sc.push(b * lerp(0.78, 1, warm), b * lerp(0.86, 0.92, warm), b * lerp(1, 0.74, warm));
      ss.push(1 + 1.6 * (b / 0.78) ** 2);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sg.setAttribute('aColor', new THREE.Float32BufferAttribute(sc, 3));
    sg.setAttribute('aSize', new THREE.Float32BufferAttribute(ss, 1));
    const sm = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uPR: { value: 1 } },
      vertexShader: 'attribute float aSize; attribute vec3 aColor; uniform float uPR; varying vec3 vColor;\n'
        + 'void main() { vColor = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uPR; }',
      fragmentShader: 'uniform float uOpacity; varying vec3 vColor;\n'
        + 'void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float a = max(0.0, 1.0 - dot(p, p)); gl_FragColor = vec4(vColor, a * a * uOpacity);\n'
        + '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.stars = new THREE.Points(sg, sm);
    this.stars.renderOrder = -2.5;
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    this.cur = this.targetFor(gameNow());
    this.tgt = { ...this.cur, haze: this.cur.haze.clone() };
    this.apply();
  }

  /** the film sky on or off (Game.applyQuality: the presets with post). Off lets go everything it holds. */
  setFilm(on: boolean) {
    if (on === !!this.film) return;
    const f = this.scene.fog as THREE.Fog;
    if (on) {
      const s = this.film = new FilmSky(this.renderer, this.venue);
      this.scene.add(s.mesh); this.envSkies.add(s.map); s.map.scale.setScalar(150);
      this.hills = new FilmHills(this.renderer, this.ridge, (s.map.material as THREE.ShaderMaterial).uniforms, this.venue); this.mountains.add(this.hills.mesh);
      this.scene.fog = new FilmFog(f.color.clone(), f.near, f.far);
    } else {
      const s = this.film!; s.release(); s.mesh.removeFromParent(); s.map.removeFromParent();
      (s.mesh.material as THREE.Material).dispose(); (s.map.material as THREE.Material).dispose(); s.mesh.geometry.dispose();
      this.hills!.dispose(); this.hills = null; (this.mountains.material as THREE.Material).visible = (this.mountains.material as THREE.Material).depthWrite = true;
      this.film = null;
      this.scene.fog = new THREE.Fog(f.color.clone(), f.near, f.far);
    }
    this.pm?.dispose(); this.pm = null;                 // (its targets' format is the look's: reflectionFilter)
    this.sky.visible = this.envSky.visible = this.clouds.visible = true;
    this.apply(); this.envDirty = true; this.envT = 0;
  }

  // how much rain is on the road (0..1), and the grip that leaves
  get wet() { return this.cur.wet; }
  get grip() { return this.cur.grip; }
  // During civil twilight the western sky still lights the plaza. Previously the moon took
  // over at +1.15 degrees, while the winter sun was still above the Anaheim horizon.
  private ambientDay(alt: number) {
    return this.venue && !this.asDrive ? smoothstep(-0.105, 0.044, alt) : smoothstep(-0.1, 0.14, alt);
  }
  /** can the headlamps go on or off by themselves in the next `minutes`: the running clock, a changing sky by day */
  lampsMayChange(minutes: number, time: TimeOfDay = this.time, weather: Weather = this.weather): boolean {
    if (weather === 'changing') return time === 'live' || time === 'day' || time === this.time && this.ambientDay(this.tgt.alt) > 0.6;
    return time === 'live' && minutes > 0;       // (the game's own clock: dusk or dawn is never more than a few minutes off)
  }
  /** would the car's beams and the street lamps be lit under this sky (the sums of Game.weatherTick) */
  lampsOnAt(time: TimeOfDay, weather: Weather): boolean {
    const t = this.time, w = this.weather;
    this.time = time; this.weather = weather;
    try { const c = this.targetFor(gameNow()); return smoothstep(0.35, 0.8, Math.max(1 - this.ambientDay(c.alt), c.fogFar < 0.3 ? 0.6 : 0, c.wet > 0.5 ? 0.5 : 0)) > 0.02; }
    finally { this.time = t; this.weather = w; }
  }
  get daylight() { return this.ambientDay(this.cur.alt); }
  /** the sun's height now, degrees */
  get sunHeight() { return this.cur.alt * 180 / Math.PI; }
  get visibility() { return this.cur.fogFar; }
  /** (tests/walk-light.mjs) the light as it is set now, to hold the drive's against the walk's */
  reading() {
    const c = this.cur, deg = 180 / Math.PI, n = (x: number) => +x.toFixed(3), rgb = (k: THREE.Color) => [n(k.r), n(k.g), n(k.b)], sky = this.sky.material as THREE.ShaderMaterial;
    return { alt: n(c.alt * deg), az: n(c.az * deg), daylight: n(this.daylight), city: n(this.cityAmount), sun: rgb(this.sun.color), sunI: n(this.sun.intensity), sunDir: this.sunDir.toArray().map(n),
      hemi: rgb(this.hemi.color), hemiI: n(this.hemi.intensity), haze: rgb((this.scene.fog as THREE.Fog).color), exposure: n(this.renderer.toneMappingExposure), glow: rgb(sky.uniforms.skyGlow.value as THREE.Color),
      stars: this.stars.visible, film: this.film ? n(this.film.k) : null };
  }
  // how dark the weather's cloud is (clear 0, mist 0.15, fog 0.3, cloudy 0.5, rain 0.65): the Retro sky's rain cloud
  get cloudDark() { return this.cur.cloudDark; }
  // the grade under cloud, for the output pass on High and Ultra: a little less saturation (1 = untouched)
  get saturation() { return 1 - 0.15 * this.overcastK; }

  set(time: TimeOfDay, weather: Weather, instant = false) {
    this.time = time; this.weather = weather; this.easeT = instant ? 0 : 10;
    this.tgt = this.targetFor(gameNow());
    if (instant) { this.cur = { ...this.tgt, haze: this.tgt.haze.clone() }; this.apply(); }
    // (2026-12-22) the same sky as the environment map holds: nothing to make again. A drive started under the menu's own
    // sky used to remake it anyway, on one of its first frames: a long one
    if (!this.baked || apart(this.baked, this.tgt) > 0.02) this.envDirty = true;
  }
  private baked: State | null = null;          // the sky the environment map was made from

  // the weather that's in force now ("Changing" moves through a cycle on the clock, about 4 minutes a step)
  currentWeather(now = new Date()): Sky5 {
    if (this.weather !== 'changing') return this.weather;
    const cycle: Sky5[] = ['clear', 'cloudy', 'rain', 'cloudy', 'clear', 'mist', 'clear', 'fog', 'mist'];
    return cycle[Math.floor(now.getTime() / 240000) % cycle.length];
  }

  // the air temperature on the HUD's clock chip, °F (U1). Simulated, and the chip says so: Orange County's mild coast
  // by the hour (58° at 3 am up to 74° at 3 pm; the game's clock, the presets their own hour) less a few
  // degrees for the weather in force. A clear day reads 72°. Nothing live is fed in.
  tempF(): number {
    const hour = this.time === 'live' ? gameNow().hour : TEMP_HOUR[this.time];
    return Math.round(66 + 8 * Math.cos(((hour - 15) / 24) * Math.PI * 2) + TEMP_WX[this.currentWeather()]);
  }

  // the time the sky shows, for the HUD: a preset's own hour (Day is 12:30 PM), or the game's running clock (gameClock.ts)
  private clockAt = -1; private clockWas = '';
  clockText(): string {
    if (this.time === 'live') {
      const m = Math.floor(gameNow().hour * 12);
      if (this.clockAt !== m) { this.clockAt = m; this.clockWas = clockLabel(); }
      return this.clockWas;
    }
    const h = TEMP_HOUR[this.time], hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
  }

  private targetFor(now: Date): State {
    const w = WX[this.currentWeather(now instanceof GameDate ? undefined : now)];     // (the changing weather keeps real minutes)
    let alt: number, az: number;
    if (this.time === 'live') { const p = now instanceof GameDate ? gameSun(now.hour) : sunPosition(now); alt = p.alt; az = p.az; }
    else { const p = PRESETS[this.time]; alt = (p.alt * Math.PI) / 180; az = (p.az * Math.PI) / 180; }
    // the haze: blue by day, gold at the ends of the day, deep blue at night, greyed by the weather
    const day = this.ambientDay(alt), golden = smoothstep(0.35, 0.02, alt) * day;
    const haze = new THREE.Color(w.haze);
    haze.lerp(new THREE.Color(az < Math.PI ? 0xe2b896 : 0xe0a07c), golden * 0.55 * (w.sun > 0.5 ? 1 : 0.4));
    haze.lerp(new THREE.Color(0x0b111c), 1 - day);
    return { alt, az, turb: w.turb, sun: w.sun, sky: w.sky, cloud: w.cloud, cloudDark: w.cloudDark, fogNear: w.fogNear, fogFar: w.fogFar, haze, wet: w.wet, grip: w.grip };
  }

  // The venues set the clock in one step. Settle the sky and dim the bounce from the ground
  // before generating the reflection map, so we never bake (and immediately discard) a daylight map.
  private venue = false;
  /** the walk has the drive's own light: its time of day, its twilight and its colours (the walks read this for their looks) */
  asDrive = false;
  /** `drive`: the time of day the drive you got out of is set to. (2026-12-28) The walk took only its hour, and today's real
   *  sun at that hour: on Sunset, 5.5 degrees up in the drive, it stood 32 degrees under the horizon. Without it (the page
   *  on its own, a clock the player set on foot) the sun is where that hour has it. */
  setVenueTime(now: Date, drive?: TimeOfDay) {
    this.venue = true;
    this.asDrive = drive !== undefined; this.time = drive ?? 'live';
    this.update(1000, now, true);
  }

  // ease toward the target conditions; call every frame
  /** `now`: the game's clock, unless a walk or a test holds an hour of its own */
  update(dt: number, now: Date = gameNow(), settingClock = false) {
    const runs = this.runs = this.time === 'live' && now instanceof GameDate;
    if (runs) this.liveT = Math.min(this.liveT, 0.05);      // (from a held hour, the menu's: its 20 s wait does not carry into the drive)
    this.liveT -= dt; this.easeT -= dt;
    if (this.liveT <= 0) {
      // (2026-12-28, the fast clock) the sun moves by a hundredth of a degree or two, twenty times a second: no step of it can be
      // seen, and the frames between do none of this. The hour is followed exactly (the drive and the walk each have their own
      // sky, and after an hour on foot the car's is the walk's at once); another weather still eases in
      this.liveT = runs ? 0.05 : 20; const wx = this.tgt; this.tgt = this.targetFor(now);
      if (runs) {
        if (wx.turb !== this.tgt.turb || wx.wet !== this.tgt.wet) this.easeT = Math.max(this.easeT, 10);
        if (this.easeT <= 0) { this.cur.alt = this.tgt.alt; this.cur.az = this.tgt.az; this.cur.haze.copy(this.tgt.haze); this.apply(); }
      }
    }
    const k = 1 - Math.exp(-dt / 2.5), c = this.cur, t = this.tgt;
    let moved = 0;
    for (const key of ['alt', 'turb', 'sun', 'sky', 'cloud', 'cloudDark', 'fogNear', 'fogFar', 'wet', 'grip'] as const) {
      const d = t[key] - c[key]; c[key] += d * k; moved += Math.abs(d);
    }
    let daz = t.az - c.az; daz = Math.atan2(Math.sin(daz), Math.cos(daz)); c.az += daz * k; moved += Math.abs(daz);
    c.haze.lerp(t.haze, k);
    if (moved > 1e-4) { this.apply(); if (moved > 0.02 && !runs) this.envDirty = true; }
    // the reflections: a new map each time the sun has gone far enough to show in one (about every 5 s at the ends of the day, 13 s
    // by day), and none all night, when nothing in it moves
    if (runs) this.envDirty ||= !this.baked || (c.alt > -0.2 || this.baked.alt > -0.2) && apart(this.baked, c) > (c.alt < 0.25 ? 0.06 : 0.16);
    if (settingClock) {
      this.envGround.color.copy(ENV_GROUND).multiplyScalar(0.03 + 0.97 * this.daylight ** 1.5);
      this.envDirty = true;
    }
    if (this.venue && this.film && (this.ahead || this.aheadFor !== this.film)) { this.film.late = true; this.skyStep(); } else if (this.film?.tick(dt) && !runs) this.envDirty = true;
    this.envT -= dt;
    if (this.envDirty && this.envT <= 0) { this.envT = 4; this.envDirty = false; this.rebuildEnv(); }
  }

  /** the running clock's hour at once, before the first picture of a scene that has stood still: the drive while you walked, a walk
   *  built ahead while you were parked. Its first three pictures had the hour it stopped at, and the light jumped after them */
  catchUp() {
    if (this.time !== 'live') return;
    const c = this.cur, t = this.tgt = this.targetFor(gameNow());
    c.alt = t.alt; c.az = t.az; c.haze.copy(t.haze); this.apply();
    if (this.baked && apart(this.baked, c) > (c.alt < 0.25 ? 0.06 : 0.16)) this.envDirty = true;
  }

  // (Anaheim neon pass 2) the district's own night haze and sky glow: Game sets it from how far into the district the
  // car is (0 on the freeways: nothing changes there) times the dusk. Applied with the rest of the sky's state.
  private cityColour = new THREE.Color(0x1b2a55);
  private cityTint = new THREE.Color();
  private cityAmount = 0;
  cityGlow(colour: THREE.Color, amount: number) {
    // (repair, 2026-12-21: steps of 0.02, not 0.004: the ramp into the district recomputes the sky at most 45 times,
    // not every frame; the ends (0 and the full amount) are still reached exactly)
    if (Math.abs(amount - this.cityAmount) < 0.02 && (amount > 0) === (this.cityAmount > 0) && !(amount >= 0.9 && this.cityAmount < 0.9)) return;
    this.cityAmount = amount; this.cityColour.copy(colour);
    this.apply();
  }
  // (Pursuit, crazier) a mood laid over whatever the hour and the weather have set (src/game/pursuit/show/airSky.ts); touch():
  // it changed, set the sky again
  mood: { over(e: Environment, scene: THREE.Scene): void; mood: { k: number; high: THREE.Color; cloud: THREE.Color; dark: number } } | null = null;
  touch() { this.apply(); }
  /** the weather's own fog distances, before Game draws them in over Anaheim */
  openNear = 1; openFar = 1000;
  private apply() {
    const c = this.cur, day = this.daylight;
    dirFrom(c.alt, c.az, this.sunDir); this.trueSun.copy(this.sunDir);
    const u = this.sky.material.uniforms;
    for (const uu of [u, this.envSky.material.uniforms]) {
      uu.turbidity.value = c.turb; uu.rayleigh.value = lerp(1.2, 3.0, smoothstep(0, 0.5, c.alt));
      uu.mieCoefficient.value = lerp(0.0025, 0.009, 1 - smoothstep(0.02, 0.4, c.alt)); uu.mieDirectionalG.value = 0.8;
      uu.sunPosition.value.copy(this.sunDir).multiplyScalar(1000);
    }
    // overcast: how much of the sun the weather hides (clear 0, mist 0.44, cloudy 0.73, fog 0.88, rain 1). Under
    // cloud the sky does the lighting: the direct sun falls away much faster than the weather's sun factor (cloudy
    // keeps 7% of it: a faint grounding shadow under the cars rather than hard shadows; PCFSoft shadows ignore
    // shadow.radius, so this blend is what softens them), it turns neutral-cool, and the hemisphere light rises,
    // brighter, cooler and nearer neutral. By day only; night keeps its moonlight and the old small lift under cloud.
    const overcast = clamp((1 - c.sun) / 0.8, 0, 1) * day, direct = c.sun ** 3;
    this.overcastK = overcast;
    const gain = 0.36 * (0.03 + 0.97 * day) * c.sky;
    // the visible sky goes grey rather than white under cloud (the reference's overcast is a mid grey with a bright
    // horizon), so the deck's undersides can stay a light grey and still read against it
    // (freeway pass 1: on a clear day the visible sky a deeper blue: a fifth darker, so the tone map leaves it its
    // colour instead of washing it to a pale grey, and that colour lifted by a third. Under cloud, at dusk and at night
    // it is as it was; the sky that lights the scene is untouched, so nothing on the ground changes with it.)
    const blue = day * (1 - overcast) * smoothstep(0.12, 0.45, c.alt);
    // (the max-graphics pass 2) rain fell from a blue sky: under the heaviest cloud (rain in full, fog half, the
    // cloudy preset not at all) the sky kept its Rayleigh blue between fair-weather clouds over a dark, wet road. Now
    // the visible sky there loses its colour and a quarter of its level (a grey deck with the clouds' darker bases
    // in it), and the sky light on the ground comes down a fifth: a rain day is a darker day. `overcastDeck` scales
    // it (0: as it was).
    const deck = smoothstep(0.75, 1, overcast) * this.overcastDeck;
    this.deckK = deck;
    (this.sky.material as THREE.ShaderMaterial).uniforms.skyGain.value = gain * (1 - 0.18 * overcast) * (1 - 0.2 * blue) * (1 - 0.25 * deck);
    (this.sky.material as THREE.ShaderMaterial).uniforms.skySat.value = lerp(1 + 0.38 * blue, 0.1, deck);
    // the sky that lights the scene (the environment map) is bright and even under cloud, so it isn't dimmed with
    // the visible sky: the cabin's dark plastics and the paint are lit mostly by its reflection and would go black
    (this.envSky.material as THREE.ShaderMaterial).uniforms.skyGain.value = gain * (1 + 0.6 * overcast);
    // (freeway pass 4) in the game its ground goes down with the daylight as its sky does: the tan disc stayed a sunlit
    // tan at every hour, so after dark it lit the walls, the houses, the cars and the cabin warm from below like a dim
    // day (a sound wall in Ultra's night frame 53,51,53 with the map, 30,33,41 without). By day it is as it was. And
    // as the lamps come on (with their pools, Roads.setNight) their glints come up in its sky: the cars' paint and the
    // cabin's trim, lit from below by that tan till now, take the lamps' reflections instead, as at night on a lit
    // freeway (rough walls and ground take little of a few small bright lamps).
    if (this.nightLights) {
      this.envGround.color.copy(ENV_GROUND_NIGHT).lerp(ENV_GROUND, day);
      const on = smoothstep(0.35, 0.8, 1 - day);
      this.envLampMat.color.copy(ENV_LAMP).multiplyScalar(ENV_LAMP_I * on);
      this.envLamps.visible = on > 0.01;
    }
    // sunlight by day (warm when it's low), moonlight by night
    const low = 1 - smoothstep(0.05, 0.6, c.alt);
    if (day > 0.02) {
      this.sun.color.setRGB(1, lerp(0.95, 0.66, low), lerp(0.86, 0.42, low)).lerp(OVERCAST_SUN, overcast);
      const beam = this.venue && !this.asDrive ? smoothstep(-0.015, 0.035, c.alt) : smoothstep(-0.02, 0.12, c.alt);
      this.sun.intensity = 3.1 * lerp(c.sun, direct, day) * beam;
    }
    // (2026-12-28, the fast clock) the lamp is the sun above half daylight and the moon below it. It went from one to the other on
    // one frame, with its colour, its strength and every shadow's direction: now the sun's last light is gone as it gets there,
    // and the moon's comes up after it
    const moon = 1 - day, handover = day > 0.5 ? smoothstep(0.5, 0.66, day) : smoothstep(0.5, 0.32, day);
    if (moon > 0.5) { this.sun.color.setRGB(0.55, 0.66, 1); this.sun.intensity = 0.32 * c.sun + 0.08; dirFrom(0.7, 2.8, this.sunDir); }
    // (Ultra's night) the moon low ahead on the northbound freeways, where the sunset's sun stands, and its light stronger: long cool
    // shadows and a sheen on the road toward it. Under cloud and rain the old night (`clear` 0).
    const clear = smoothstep(0.3, 0.8, c.sun), deep = this.deep ? (1 - smoothstep(-0.2, -0.11, c.alt)) * clear : 0;
    if (this.deep && moon > 0.5) { dirFrom(MOON.alt, MOON.az, this.sunDir); this.sun.intensity *= 1 + MOON.light * deep; }   // (the extra light comes up with the moon's sky, not before its disc shows)
    {
      const su = (this.sky.material as THREE.ShaderMaterial).uniforms;
      // (the last of the dusk's own sky is out before the moon's comes up, so the sky's sun changes place while nothing of it shows)
      if (this.deep) su.skyGain.value *= smoothstep(-0.11, -0.075, c.alt);
      if (deep > 0) {
        su.sunPosition.value.copy(this.sunDir).multiplyScalar(1000); su.turbidity.value = MOON.turb; su.rayleigh.value = MOON.rayleigh; su.mieCoefficient.value = MOON.mie; su.mieDirectionalG.value = MOON.g;
        su.skyGain.value = MOON.sky * deep; su.skySat.value = MOON.sat;
      }
    }
    this.hemi.color.setRGB(lerp(0.12, 0.74, day), lerp(0.16, 0.82, day), lerp(0.28, 0.93, day)).lerp(OVERCAST_SKY, overcast);
    this.hemi.groundColor.setRGB(lerp(0.03, 0.48, day), lerp(0.03, 0.42, day), lerp(0.04, 0.33, day)).lerp(OVERCAST_GROUND, overcast);
    this.hemi.intensity = lerp(0.25, 0.55, day) * (1 + (1 - c.sun) * lerp(0.15, 1.6 * c.sky, day)) * (1 - 0.2 * deck);
    if (this.venue && !this.asDrive) {
      const gold = day * (1 - smoothstep(0.03, 0.19, c.alt)) * c.sun;
      this.hemi.color.lerp(GOLDEN_FILL, gold * 0.78);
      this.hemi.intensity *= 1 + 1.65 * gold;
    }
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(c.haze); (this.scene.background as THREE.Color).copy(c.haze);
    // (Anaheim neon pass 2) over the district after dark the haze is the city's own light, a deep blue-violet, not
    // the freeway's near black: the fog the tiles fade into, the sky's low glow and Retro's horizon band all follow
    if (this.cityAmount > 0) { fog.color.lerp(this.cityColour, this.cityAmount); (this.scene.background as THREE.Color).copy(fog.color); }
    fog.near = this.openNear = Math.min(c.fogNear, this.farPlane * 0.12);
    fog.far = this.openFar = Math.max(fog.near + 60, this.farPlane * 0.92 * c.fogFar);
    // the cloud deck: under cloud its undersides go a mid grey against the bright haze and the dome flattens, so the
    // deck comes down toward the horizon as a real one does (clear keeps its high, fading fair-weather cloud). The
    // rim fades out through the texture's own edge and the world draws over the dome, so nothing shows at the join.
    const cm = this.clouds.material as THREE.MeshBasicMaterial;
    cm.opacity = c.cloud * lerp(0.25, 1, day);
    // (freeway pass 1: with the sun low on a clear evening the deck takes its light: peach, not grey)
    const warm = low * day * (1 - overcast);
    cm.color.setRGB(1, lerp(1, 0.8, warm), lerp(1, 0.64, warm)).multiplyScalar(lerp(0.15, 1 - c.cloudDark * lerp(0.6, 0.9, overcast), day));
    // (freeway pass 1: fair-weather cloud sits a little lower too, in view from the seat and the chase camera, not only overhead)
    this.clouds.scale.y = this.clouds.scale.x * lerp(CLOUD_FLAT, 0.4, overcast);
    // (freeway pass 2: with the sun low, the far range against the bright sky a dark silhouette, as it was before pass 1,
    // instead of the pale lilac of the evening haze: toward a dusk slate as the sun goes down, most at sunset and through
    // dusk, none with the sun high, so the clear day keeps pass 1's look; under cloud the haze has it)
    const sil = 0.72 * low * Math.sqrt(day) * (1 - overcast);
    (this.mountains.material as THREE.MeshBasicMaterial).color.copy(c.haze).lerp(MOUNTAIN, 0.14 * day).lerp(DUSK_RANGE, sil);
    // (freeway pass 4) at night the sky was black down to the range and the range the haze's navy, lighter than the
    // sky over it (4,6,13 under 0,0,0 on Ultra), so the cloud deck hung over the city as a dark lid with the ridge line
    // for its torn lower edge. Now, as the lamps come on, the visible sky takes a glow of the haze's colour low down
    // (the light over the city, as the fogged world fades to it) and the range goes darker, a silhouette against it.
    // (the game's only, with nightLights, as the environment map's night: the other pages keep their sky)
    const glowOn = this.nightLights || this.asDrive ? smoothstep(0.35, 0.8, 1 - day) : 0;
    ((this.sky.material as THREE.ShaderMaterial).uniforms.skyGlow.value as THREE.Color).copy(c.haze).multiplyScalar(NIGHT_GLOW * glowOn);
    if (this.cityAmount > 0) {
      ((this.sky.material as THREE.ShaderMaterial).uniforms.skyGlow.value as THREE.Color).lerp(this.cityTint.copy(this.cityColour).multiplyScalar(CITY_SKY), this.cityAmount);
      // the cloud deck's underside takes the city's light
      cm.color.lerp(this.cityTint.copy(this.cityColour).multiplyScalar(CITY_CLOUD), this.cityAmount * 0.85);
    }
    (this.mountains.material as THREE.MeshBasicMaterial).color.multiplyScalar(1 - (1 - RANGE_NIGHT) * glowOn);
    if (deep > 0) {
      // the air's own blue low in the sky, deepest at the horizon (the sky shader's glow), the cloud's moonlit silver, the range a silhouette against both
      const glow = (this.sky.material as THREE.ShaderMaterial).uniforms.skyGlow.value as THREE.Color, out = deep * (1 - this.cityAmount);
      glow.r += MOON.town[0] * out; glow.g += MOON.town[1] * out; glow.b += MOON.town[2] * out;
      cm.color.lerp(this.cityTint.setRGB(MOON.cloud[0], MOON.cloud[1], MOON.cloud[2]), out); cm.opacity = lerp(cm.opacity, c.cloud * MOON.cloudK, out);
    }
    // (in the neon district the range stands at the end of the long streets: a black block there without the city's air on it)
    if (this.cityAmount > 0) (this.mountains.material as THREE.MeshBasicMaterial).color.lerp(this.cityTint.copy(this.cityColour).multiplyScalar(0.8), this.cityAmount * 0.7);
    this.mountains.visible = c.fogFar > 0.3;
    // the stars come out once the sun is 1° under the horizon and are all there by 9° (civil twilight ends at
    // 6°); cloud and haze take them away. Hidden outright by day, so they cost no draw call
    const sm = this.stars.material as THREE.ShaderMaterial;
    sm.uniforms.uOpacity.value = smoothstep(-0.02, -0.16, c.alt) * smoothstep(0.3, 0.8, c.sun) * (1 + MOON.stars * deep);
    this.stars.visible = sm.uniforms.uOpacity.value > 0.002;
    // exposure set for the outside: under cloud the camera opens up a little, as a real one would, so the sky
    // reads bright and the road mid-grey while the cockpit stays the darker thing in frame
    this.renderer.toneMappingExposure = lerp(1.25, 0.92, day) * (1 + 0.2 * overcast * c.sky);
    // (the running clock) the owner's colours for the hour, on the sky you see
    const T = this.tone, L = this.toneLight, su = (this.sky.material as THREE.ShaderMaterial).uniforms;
    T.k = this.runs && (this.nightLights || this.asDrive) ? (1 - overcast) * smoothstep(0.4, 0.9, c.sun) * (1 - 0.55 * this.cityAmount * (1 - day)) : 0;
    if (T.k > 0) { skyTone(c.alt, Math.sin(c.az) > 0, T); const e = this.renderer.toneMappingExposure; beforeTone(T.top, e, L.top); beforeTone(T.mid, e, L.mid); beforeTone(T.low, e, L.low, this.film ? 0.8 : 1.2); }
    L.k = su.skyK.value = T.k; su.skyTop.value.copy(L.top); su.skyMid.value.copy(L.mid); su.skyLow.value.copy(L.low);
    if (this.film) { this.applyFilm(this.film); this.film.tone(L); }
    this.sun.intensity *= handover;
    // (the running clock) the lamp itself, and so the shadows, turn a quarter of a degree at a time, about a texel of the map: turned by
    // less on every frame, the map's grid slid under every hard edge and they crawled
    if (!this.runs || this.lampDir.angleTo(this.sunDir) > 0.0044) this.lampDir.copy(this.sunDir);
    this.mood?.over(this, this.scene);
  }

  // (the Ultra leap) over the light set above, by how much of the day is the film sky's: after dark nothing here applies
  /** the owner's sky at this hour as it looks on the screen (Retro's sky takes it so), and the light that gives it through the tone map */
  readonly tone = newTone(); private readonly toneLight = newTone();
  private runs = false; private readonly lampDir = new THREE.Vector3(0, 1, 0);
  private trueSun = new THREE.Vector3(0, 1, 0);
  private filmHaze = new THREE.Color();
  private townK = 0;
  /** how far into Anaheim's streets the car is, 0..1 (Game): the film haze there */
  set town(k: number) { if (this.film && Math.abs(k - this.townK) > 0.02 || (k !== this.townK && (k === 0 || k === 1))) { this.townK = k; if (this.film) this.apply(); } }
  private applyFilm(f: FilmSky) {
    const c = this.cur, fog = this.scene.fog as THREE.Fog, haze = this.filmHaze.copy(c.haze);
    f.set(c, this.trueSun, haze,        // (the sun's own place, under the horizon too: the afterglow stays where it went down)
      this.cityColour, this.cityAmount, this.townK);
    const k = f.k, L = f.light;
    // the film's ranges over the old ring; once they are whole it is not drawn (a mesh with a hidden material still draws its children)
    this.hills!.set(k, L, smoothstep(1, 0.4, c.fogFar)); this.hills!.mesh.renderOrder = this.townK > 0 || this.cityAmount > 0 ? -1 : 50;
    const old = this.mountains.material as THREE.Material; old.visible = !f.whole || !this.hills!.made; old.depthWrite = k <= 0.002;     // (while both are drawn the old one is a backdrop: its nearer line must not cut the new ranges)
    if (k <= 0.002) { this.sky.visible = this.envSky.visible = this.clouds.visible = true; return; }
    fog.color.lerp(haze, k); (this.scene.background as THREE.Color).copy(fog.color);
    if (this.daylight > 0.5) {
      this.sun.color.lerp(L.sun, k); this.sun.intensity = lerp(this.sun.intensity, L.sunI, k);
    }
    this.hemi.color.lerp(L.sky, k); this.hemi.groundColor.lerp(L.ground, k); this.hemi.intensity = lerp(this.hemi.intensity, L.hemi, k);
    (this.mountains.material as THREE.MeshBasicMaterial).color.lerp(this.filmHaze.copy(haze).lerp(L.mid, 0.55).multiplyScalar(0.8), k);
    this.sky.visible = this.envSky.visible = this.clouds.visible = !f.whole;
  }

  // One generator for the session (2026-11-24, the Ultra warm-up's measurements): a new generator each rebuild compiled
  // its blur program again, and the background box material fromScene makes and disposes on every call took its
  // program with it, so every sky change (and the first one after a run starts) compiled two programs on a driven
  // frame (PMREM.Background and SphericalGaussianBlur, on every preset). The generator keeps its blur material, and
  // `pmKeep` holds a twin of the box's material (a back-sided MeshBasicMaterial drawn into a linear half-float target:
  // the same program) so three's program cache keeps that program. The output target is still new each time (the old
  // map is in use until the swap).
  private pm: THREE.PMREMGenerator | null = null;
  // The driving probe and sky use the same 256-face filter, sequentially
  // on this renderer. Each owns its output, only the scratch target is shared.
  reflectionFilter() {
    if (this.pm) return this.pm;
    const pm = this.pm = new THREE.PMREMGenerator(this.renderer);
    // (the Ultra leap) three colours in one 32-bit word instead of four half floats: the maps have no use for alpha, and
    // the three alive while driving take 9 MB, not 18 (what pays for the clouds' panorama)
    if (this.film && packFloats(this.renderer)) packedFilter(pm);
    return pm;
  }
  private pmKeep: THREE.MeshBasicMaterial | null = null;
  // the environment map now if the sky has moved since it was made (the warm-up: behind the loading screen, not on
  // the run's first seconds)
  // `quick` (back from a walk): never the clouds in one go. Those already drawn, if for a sun a little lower, do, and the drive's own frames bring them up to it
  flushEnv(quick = false) {
    this.hills?.unpark();
    if (!quick && this.film?.tick(0, Infinity)) this.envDirty = true;
    if (this.envDirty || !this.envTex) { this.envDirty = false; this.envT = 4; this.rebuildEnv(); }
  }
  /** (a walk under the drive's light) its hills, its clouds and then the reflection of the whole sky: one small draw a call, one call
   *  a tick while the car stands parked (2026-12-28: several in one tick were one long wait for the graphics card). What Get
   *  out came too early for is made the same way on foot, over the first frames (update) */
  skyStep(): boolean { if (this.film && this.film.k > 0.002) { if (this.aheadFor !== this.film) { this.aheadFor = this.film; this.ahead = this.skyAhead(this.film, this.hills!); } if (this.ahead?.next().done) this.ahead = null; } return !!this.ahead; }
  private ahead: Generator<void> | null = null;
  private aheadFor: FilmSky | null = null;
  private *skyAhead(film: FilmSky, hills: FilmHills): Generator<void> {
    for (const _ of hills.strips(8)) yield;
    this.apply(); yield;                                   // (the old ring goes)
    for (let i = 0; i < 40 && !film.tick(0, 2); i++) yield;
    yield;
    this.envDirty = false; this.envT = 4; const was = film.cloudsAt(1); this.rebuildEnv(); film.cloudsAt(was);
    film.park();                                           // (their noise leaves the GPU)
  }
  /** the film sky's share of the loading screen, a little between breaths (the rest of flushEnv is then short) */
  async warmSky(breathe: () => Promise<void>, stop: () => boolean) { if (await this.film?.warm(breathe, stop)) this.envDirty = true; }
  // (behind the loading screen) every part of the reflection's own little sky, those not up at this hour too (the lamps after
  // dark, the film's sky by day): each was compiled on the frame of the drive that first made the map with it
  compileEnv() {
    const r = this.renderer, t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }), prev = r.getRenderTarget();
    try { r.setRenderTarget(t); const cam = new THREE.PerspectiveCamera(); r.compile(this.envScene, cam);
      // (and the probe's sky: each layer drawn on its own, so without the scene's haze: render/probe.ts)
      for (const o of [this.stars, this.mountains, this.clouds, this.lampRing]) if (o) r.compile(o, cam); } finally { r.setRenderTarget(prev); t.dispose(); }
  }
  private rebuildEnv() {
    const r = this.renderer;
    if (!this.pmKeep) {
      this.pmKeep = new THREE.MeshBasicMaterial({ name: 'PMREM.Background', side: THREE.BackSide, depthWrite: false, depthTest: false });
      const box = new THREE.Mesh(new THREE.BoxGeometry(), this.pmKeep), t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
      const prev = r.getRenderTarget();
      r.setRenderTarget(t); r.compile(box, new THREE.PerspectiveCamera()); r.setRenderTarget(prev);
      t.dispose(); box.geometry.dispose();
    }
    if (this.venue) { this.envRT?.dispose(); this.envRT = null; }   // (a walk: the old map goes first, never both beside the filter's own: 2026-12-28)
    const rt = this.reflectionFilter().fromScene(this.envScene, 0.02);
    this.scene.environment = rt.texture;
    this.envRT?.dispose();                 // the target with its texture (the texture alone left the framebuffer behind)
    this.envRT = rt;
    this.envTex = rt.texture; this.baked = { ...this.cur };
    // The drive probe reuses the scratch target frequently. A venue only bakes on clock changes.
    // Keep its output, free the filter before warming any lot maps alongside the driving renderer.
    // (2026-12-28: with the clock running a walk bakes too, every few seconds: the filter's storage goes, its programs stay)
    if (this.venue) this.idleFilter();
  }
  private idleFilter() {
    const scratch = (this.pm as unknown as { _pingPongRenderTarget?: THREE.WebGLRenderTarget | null } | null)?._pingPongRenderTarget;
    if (scratch) scratch.dispose(); else { this.pm?.dispose(); this.pm = null; }
  }
  private envRT: THREE.WebGLRenderTarget | null = null;
  // After a lost WebGL context comes back (Game's restore path): the environment map lived only on the GPU, so it is
  // rendered again now, at once, rather than at the next sky change (on a still day there may never be one, and every
  // lit material sampled an empty map: the cabin drew pure black). Returns the old texture and the new one, so the
  // caller can move any material that held the old one as its own envMap.
  // The old target is dropped, not disposed: its GPU objects went with the old context, and three's dispose would send
  // their stale handles to the new one ("object does not belong to this context").
  restore(): { from: THREE.Texture | null; to: THREE.Texture } {
    const from = this.envTex;
    this.envDirty = false; this.envT = 4;
    this.envRT = null; this.envTex = null;
    this.film?.release(true); this.hills?.restore();      // (Game.skyBack makes the clouds again, a few slices at a time: all at once is a stall on a phone that has just run short)
    this.pm = null; this.pmKeep = null;    // (their GPU side went with the old context: made again on the new one)
    this.rebuildEnv();
    return { from, to: this.envTex! };
  }

  // The walking page has its own sky. Keep the CPU scene and rebuild the
  // driving sky map once, before the next visible drive frame.
  parkSky() {
    if (this.venue) this.setFilm(false);   // (a walk is over: its clouds' panorama goes with it)
    this.film?.park(); this.hills?.park();
    this.scene.environment = null;
    this.envRT?.dispose(); this.envRT = null; this.envTex = null;
    // Free the filter's 6 MiB scratch target but keep the generator itself.
    // Disposing it took the blur program too, linked again inside the first
    // driving frame back (13 to 22 ms on the suite's software GPU; a phone's
    // shader compiler is no quicker). Three remakes a disposed target's
    // storage at its next use. (r160 keeps the target in a private field.)
    this.idleFilter();
  }

  // the sun's shadow map after a lost context: its target is let go (dropped, as in restore) so the renderer makes and
  // draws a new one
  restoreShadows() {
    const s = this.sun.shadow;
    (s as unknown as { map: THREE.WebGLRenderTarget | null }).map = null;
    this.leanMap();
    s.needsUpdate = true;
  }

  // (a venue on a phone) the sun's map with a 16 bit depth buffer, as Game.prepareShadowStorage makes the drive's: that
  // buffer only sorts the casters, the depth the shader reads is packed in the colour in full. 8 MB, not 16, at 2048
  leanShadows = false;
  private leanMap() {
    const s = this.sun.shadow, size = this.shadowSize;
    if (!this.leanShadows || size <= 0 || s.map) return;
    s.map = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    s.map.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType);
    s.map.texture.name = this.sun.name + '.shadowMap';
  }

  // far: the camera's far plane. The background layers are sized to sit inside it.
  setQuality(shadowSize: number, far: number) {
    this.sky.scale.setScalar(far * 0.9);
    this.clouds.scale.setScalar((far * 0.86) / 5200);
    this.mountains.scale.setScalar((far * 0.8) / 4200);
    this.stars.scale.setScalar(far * 0.85);
    this.farPlane = far;
    this.apply();
    if (shadowSize === this.shadowSize) return;
    this.shadowSize = shadowSize;
    this.sun.castShadow = shadowSize > 0;
    if (shadowSize > 0) {
      const s = this.sun.shadow;
      s.mapSize.set(shadowSize, shadowSize);
      // (the max-graphics pass: Ultra's and High's boxes a little wider, 34 to 44 m and 28 to 32 m of half-width, 2.1 and
      // 3.1 cm a texel; with the box ahead of the car (follow) Ultra's shadows now reach 70 m up the road, High's 51 m,
      // Retro's and Medium's 35 m on their 1,024 map, whose hard-edged texels are as wide as they can be at 4.3 cm)
      const half = shadowSize >= 4096 ? 44 : shadowSize >= 2048 ? 32 : 22;
      const cam = s.camera as THREE.OrthographicCamera;
      cam.left = -half; cam.right = half; cam.top = half; cam.bottom = -half; cam.near = 1; cam.far = 260;
      cam.updateProjectionMatrix();
      s.bias = -0.00025; s.normalBias = 0.035; s.radius = 3;
      if (s.map) { s.map.dispose(); (s as unknown as { map: THREE.WebGLRenderTarget | null }).map = null; }
      this.leanMap();
    }
  }

  /** Signed distance to the sun map border in projected metres. Negative inside. */
  shadowEdge(at: THREE.Vector3) {
    const v = this.tmpV.copy(at).sub(this.sun.target.position);
    return Math.max(Math.abs(v.dot(this.snapX)), Math.abs(v.dot(this.snapY))) - this.sun.shadow.camera.right;
  }

  /** Can a car standing (dx, dz) metres from yours throw a shadow into the sun's map, whichever way the camera looks? The
   *  map's box sits up to SHADOW_AHEAD of its half-width from your car; 34 m to spare: half a truck, and a road up a ramp.
   *  (2026-12-29) and by its depth, from its eye toward the sun to its far end: under a low sun the box lies almost flat along
   *  the road, and every car for half a mile was drawn into it at sunset, past its ends. */
  castsNear = (dx: number, dz: number) => {
    const half = this.sun.shadow.camera.right, reach = half * (1 + SHADOW_AHEAD) + 34, a = this.snapX, b = this.snapY;
    if (Math.abs(dx * a.x + dz * a.z) >= reach || Math.abs(dx * b.x + dz * b.z) >= reach) return false;
    const cam = this.sun.shadow.camera, spare = reach - half, sunward = dx * this.lampDir.x + dz * this.lampDir.z;
    return sunward < SUN_EYE - cam.near + spare && sunward > SUN_EYE - cam.far - spare;
  };

  // keep the sun's shadow box centred on the car (snapped to whole texels), the sky layers round the camera,
  // and the rain falling around you
  follow(target: THREE.Vector3, camera: THREE.Camera, time: number, dt = 0, carVel?: THREE.Vector3) {
    const s = this.sun;
    const cam = s.shadow.camera as THREE.OrthographicCamera;
    const texel = (cam.right - cam.left) / Math.max(1, s.shadow.mapSize.x);
    // snapped to whole texels in the shadow camera's own frame (its right and up axes: the camera looks along -sunDir
    // with the world's up), so the map's texel grid stays put on the world as the car moves. Snapping the world's x
    // and z did not: the light's axes are turned from them, so every frame moved the grid by a fraction of a texel and
    // every hard shadow edge crawled (Retro's one-step shadows most of all)
    const ax = this.snapX.set(0, 1, 0).cross(this.lampDir);
    if (ax.lengthSq() < 1e-8) ax.set(1, 0, 0); else ax.normalize();
    const ay = this.snapY.copy(this.lampDir).cross(ax);
    const t = s.target.position.copy(target);
    // (the max-graphics pass, 2026-12-07) the box sits where the camera looks, not round the car: SHADOW_AHEAD of its
    // half-width ahead of the car along the view (level), so the picture's side of it reaches 1.6 half-widths out and
    // 0.4 stays behind the car (its own shadow and the road under the chase camera). Centred, half of the map lay behind
    // the car where no camera looks, and a deck's, a wall's or a gantry's shadow came on 22 m (Retro) or 34 m (Ultra)
    // ahead of the bumper. Only for a camera riding with the car (the seat, the hood, the chase: within SHADOW_RIDE of
    // it); a roadside or drone camera keeps the box round the car.
    if (camera.position.distanceToSquared(target) < SHADOW_RIDE * SHADOW_RIDE) {
      const f = camera.getWorldDirection(this.snapF); f.y = 0;
      if (f.lengthSq() > 1e-6) t.addScaledVector(f.normalize(), SHADOW_AHEAD * (cam.right - cam.left) / 2);
    }
    const px = t.dot(ax), py = t.dot(ay);
    t.addScaledVector(ax, Math.round(px / texel) * texel - px).addScaledVector(ay, Math.round(py / texel) * texel - py);
    s.position.copy(t).addScaledVector(this.lampDir, SUN_EYE);
    s.target.updateMatrixWorld();
    const cp = camera.position;
    this.sky.position.set(cp.x, 0, cp.z);
    this.clouds.position.set(cp.x, cp.y + this.clouds.scale.x * 5200 * CLOUD_DROP, cp.z);
    this.clouds.rotation.y = time * 0.002;
    this.mountains.position.set(cp.x, cp.y - this.farPlane * 0.01, cp.z);
    this.film?.follow(cp, this.farPlane, time);
    this.stars.position.copy(cp);
    (this.stars.material as THREE.ShaderMaterial).uniforms.uPR.value = this.renderer.getPixelRatio();
    this.updateFlare(camera);
    this.updateRain(dt, cp, carVel);
  }

  // what can hide the sun from the camera: whole groups (the roads with their walls and bridges, the traffic),
  // groups whose instanced props count but whose ground doesn't (the terrain: its buildings and trees block the
  // sun, its big tile meshes are too costly to test and too flat to matter), and a test of our own for the
  // player's car (PlayerCar.sunBlocked: its cabin and glass, since its real body is too heavy to raycast)
  setFlareOccluders(roots: THREE.Object3D[], propRoots: THREE.Object3D[] = [], blocker: ((origin: THREE.Vector3, dir: THREE.Vector3) => boolean) | null = null) {
    this.flareRoots = roots; this.flarePropRoots = propRoots; this.flareBlocker = blocker;
  }

  // how high the mountain ring's crest is at a sun azimuth (radians, from north clockwise), as seen from the camera
  ridgeAltitude(az: number) {
    const n = this.ridge.length - 1;
    if (n < 1) return -1;
    let a = Math.atan2(-Math.cos(az), Math.sin(az)); if (a < 0) a += Math.PI * 2;      // the ring's own parameter
    const f = (a / (Math.PI * 2)) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
    let h = this.ridge[i] * (1 - t) + this.ridge[i + 1] * t;
    if (this.hills?.mesh.visible) h = this.hills.crest(f / n, h);
    // the ring is scaled by far * 0.8 / 4200 and sits far * 0.01 below the camera
    return Math.atan2(h - 0.01 * 4200 / 0.8, 4200);
  }

  // the flare for this frame: the sun's place on screen from the camera's own orientation (the camera sits at the
  // scene's root), its strength from daylight, the sun's height and the weather, and whether anything hides it:
  // the mountain ring by its crest height, nearer things by a raycast toward the sun every third frame (blended
  // over 0.3 s). Nothing of this touches the main render.
  private tmpV = new THREE.Vector3(); private tmpQ = new THREE.Quaternion();
  private updateFlare(camera: THREE.Camera) {
    const st = this.flareStats, c = this.cur;
    const now = performance.now(), fdt = this.flareClock ? Math.min(0.1, (now - this.flareClock) / 1000) : 0;
    this.flareClock = now;
    const k = this.daylight * smoothstep(0.01, 0.1, c.alt) * clamp((c.sun - 0.25) / 0.75, 0, 1) * 0.85;
    st.k = k;
    if (k <= 0.02) { this.flare.visible = false; return; }
    const pc = camera as THREE.PerspectiveCamera;
    const v = this.tmpV.copy(this.sunDir).applyQuaternion(this.tmpQ.copy(camera.quaternion).invert());
    if (v.z > -1e-3) { this.flare.visible = false; return; }          // the sun is behind the camera
    const tan = Math.tan((pc.fov * Math.PI) / 360), aspect = pc.aspect || 1;
    const nx = v.x / -v.z / (tan * aspect), ny = v.y / -v.z / tan;
    st.ndc[0] = nx; st.ndc[1] = ny;
    // the flare fades as the sun leaves the frame (the ghosts linger a little past the edge, as on a real lens)
    const edge = 1 - smoothstep(1.0, 1.35, Math.max(Math.abs(nx), Math.abs(ny)));
    // the crest of the distant ridges: the sun's disc is about half a degree across
    const ridge = this.mountains.visible ? smoothstep(this.ridgeAltitude(c.az) - 0.005, this.ridgeAltitude(c.az) + 0.005, c.alt) : 1;
    st.ridge = ridge;
    if (edge > 0 && ridge > 0) {
      if (this.flareTick++ % 3 === 0) this.castFlareRay(camera);
      const step = fdt / 0.3;
      this.flareOpen += clamp(this.flareClear - this.flareOpen, -step, step);
    }
    st.open = this.flareOpen;
    const vis = k * edge * ridge * this.flareOpen;
    this.flare.visible = vis > 0.01;
    if (!this.flare.visible) return;
    if (this.flareCam.right !== aspect) { this.flareCam.left = -aspect; this.flareCam.right = aspect; this.flareCam.updateProjectionMatrix(); }
    for (const f of this.flareEls) {
      const s = 1 - 2 * f.d;
      f.mesh.position.set(nx * s * aspect, ny * s, 0);
      f.mat.color.copy(f.base).multiplyScalar(vis * f.gain * (this.film ? (f.d === 0 ? 0.32 : 0.16) : 1));   // (the film sky has its own bright air round the sun)
    }
  }

  // one ray from the camera toward the sun, through what's near (400 m): the first solid, visible thing on it
  // hides the sun. Glass and other see-through materials don't count; neither do hidden parts (the exterior's
  // tinted glass is hidden from the seat) or skinned meshes (the driver can't block their own view, and skinned
  // raycasts are dear).
  private castFlareRay(camera: THREE.Camera) {
    const t0 = performance.now(), ray = this.flareRay, hits = this.flareHits;
    hits.length = 0;
    if (this.flareBlocker?.(camera.position, this.sunDir)) { this.flareClear = 0; this.flareStats.hit = 'car'; this.flareStats.rayMs = performance.now() - t0; return; }
    ray.set(camera.position, this.sunDir);
    const test = (o: THREE.Object3D, propsOnly: boolean) => {
      const m = o as THREE.Mesh, im = o as THREE.InstancedMesh;
      if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (propsOnly && !im.isInstancedMesh)) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();       // Mesh.raycast culls by it when it exists
      if (im.isInstancedMesh && (im.boundingSphere === null || im.instanceMatrix.usage === THREE.DynamicDrawUsage)) im.computeBoundingSphere();
      m.raycast(ray, hits);
    };
    for (const r of this.flareRoots) r.traverse((o) => test(o, false));
    for (const r of this.flarePropRoots) r.traverse((o) => test(o, true));
    hits.sort((a, b) => a.distance - b.distance);
    let hit = '';
    for (const h of hits) {
      const o = h.object as THREE.Mesh, mats = o.material, mat = Array.isArray(mats) ? mats[h.face?.materialIndex ?? 0] : mats;
      if (mat.transparent && mat.opacity < 0.5) continue;
      let shown = true;
      for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) { shown = false; break; }
      if (!shown) continue;
      hit = `${o.name || o.type} ${h.distance.toFixed(1)}m`;
      break;
    }
    this.flareClear = hit ? 0 : 1;
    this.flareStats.hit = hit; this.flareStats.rayMs = performance.now() - t0;
  }

  /** (2026-12-20) the flare's program ahead of its first draw (a walking page, while parked): it is drawn straight to
   *  the screen, tone mapped, so it is compiled against the screen. It used to link on the first frame the sun came
   *  into view, 15 ms of a frame in the middle of the step out of the car (tests/_park-trace.mjs, Ultra 375). */
  compileFlare() {
    const r = this.renderer, prev = r.getRenderTarget();
    try { r.setRenderTarget(null); r.compile(this.flareScene, this.flareCam); }
    finally { r.setRenderTarget(prev); }
  }
  // draw the flare over the finished frame (after the composer or the plain render; before the corner window)
  renderFlare() {
    if (!this.flare.visible) return;
    const r = this.renderer, ac = r.autoClear;
    r.autoClear = false;
    r.render(this.flareScene, this.flareCam);
    r.autoClear = ac;
  }

  // streaks of rain in a box round the camera; they lean back as you drive into them
  // The two walking scenes exclude the room from outdoor rain. With
  // fewer drops the solid storm sky replaces the cloud sprite draw.
  rainShelter?: (x: number, z: number) => boolean;
  /** the streaks' material, there before the first rain so its program is too (render/Programs.ts) */
  readonly rainMat = new THREE.LineBasicMaterial({ color: 0xc8d2dc, transparent: true, opacity: 0.38, depthWrite: false });
  compactRain = false;
  private updateRain(dt: number, cp: THREE.Vector3, v?: THREE.Vector3) {
    const amount = this.cur.wet * (this.currentWeather(new Date()) === 'rain' ? 1 : 0);
    if (this.rainShelter) {
      if (this.compactRain && amount >= 0.05) this.clouds.layers.disable(0);
      else this.clouds.layers.enable(0);
    }
    if (amount < 0.05) { if (this.rain) this.rain.visible = false; return; }
    const N = 1800, B = 34, H = 22;
    if (!this.rain) {
      this.drops = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { this.drops[i * 3] = (Math.random() - 0.5) * 2 * B; this.drops[i * 3 + 1] = Math.random() * H - 6; this.drops[i * 3 + 2] = (Math.random() - 0.5) * 2 * B; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
      this.rain = new THREE.LineSegments(g, this.rainMat);
      this.rain.frustumCulled = false;
      this.scene.add(this.rain);
    }
    this.rain.visible = true;
    const pos = this.rain.geometry.attributes.position as THREE.BufferAttribute, a = pos.array as Float32Array, d = this.drops;
    const vx = v ? v.x : 0, vz = v ? v.z : 0, fall = 9.5;
    const count = this.compactRain ? 720 : N, n = Math.floor(count * amount);
    this.rain.geometry.setDrawRange(0, count * 2);
    for (let i = 0; i < count; i++) {
      d[i * 3 + 1] -= fall * dt; d[i * 3] -= vx * dt; d[i * 3 + 2] -= vz * dt;
      if (d[i * 3 + 1] < -6 || Math.abs(d[i * 3]) > B || Math.abs(d[i * 3 + 2]) > B) {
        d[i * 3] = (Math.random() - 0.5) * 2 * B; d[i * 3 + 1] = H - 6 + Math.random() * 4; d[i * 3 + 2] = (Math.random() - 0.5) * 2 * B;
      }
      const x = cp.x + d[i * 3], y = cp.y + d[i * 3 + 1], z = cp.z + d[i * 3 + 2], o = i * 6;
      if (i >= n || this.rainShelter?.(x, z)) { a[o] = a[o + 3] = x; a[o + 1] = a[o + 4] = y - 1000; a[o + 2] = a[o + 5] = z; continue; }
      a[o] = x; a[o + 1] = y; a[o + 2] = z;
      a[o + 3] = x + vx * 0.03; a[o + 4] = y + fall * 0.045; a[o + 5] = z + vz * 0.03;
    }
    pos.needsUpdate = true;
  }
}

// the sun's shadow box: how far ahead of the car it is centred, in half-widths, and how near a camera must be to count
// as riding with the car (Environment.follow)
export const SHADOW_AHEAD = 0.6, SHADOW_RIDE = 16;
const SUN_EYE = 120;                       // m: the sun's shadow camera from the middle of its box
const MOUNTAIN = new THREE.Color(0x5d6470), DUSK_RANGE = new THREE.Color(0x2a2a3b);
// (freeway pass 5) the foothills in front of the far range: their radius and the most of the far crest's
// height they reach as seen from the middle (of the ring's 4200 m), and their crest's colour (the far crest's 0.74, 0.79, 0.9)
const FOOT_R = 0.86, FOOT_K = 0.8, FOOT_CREST = [0.6, 0.65, 0.78];
// (freeway pass 4) the night sky's glow low down, as a multiple of the haze's colour, and the range's share of its colour
// at night (Environment.apply)
const NIGHT_GLOW = 1.4, RANGE_NIGHT = 0.5;
// (2026-12-28) Ultra's night (Environment.deepNight): where the moon stands (radians; azimuth 298 degrees, 6 past the sunset's sun), how
// much stronger its light, the sky shader's settings under it and its gain, the blue added low in the sky, the cloud's colour and
// share, and how much brighter the stars
const MOON = { alt: 0.34, az: 298 * Math.PI / 180, light: 0.9, turb: 2, rayleigh: 3, mie: 0.003, g: 0.86, sky: 0.011, sat: 1.25, town: [0.02, 0.042, 0.105], cloud: [0.17, 0.23, 0.37], cloudK: 0.5, stars: 0.6 };
const CITY_SKY = 2.4, CITY_CLOUD = 1.5;
// the cloud deck: how high the dome stands on a clear day (of its radius), and how far its centre sits under the eye
const CLOUD_FLAT = 0.66, CLOUD_DROP = -0.08 / 0.86;
// the stock sky is calibrated for a much lower exposure than this scene; scale its output
function tameSky(sky: Sky, gain: number) {
  const m = sky.material as THREE.ShaderMaterial;
  m.uniforms.skyTop = { value: new THREE.Color() }; m.uniforms.skyMid = { value: new THREE.Color() }; m.uniforms.skyLow = { value: new THREE.Color() }; m.uniforms.skyK = { value: 0 };   // (skyTone.ts; the one that lights the scene keeps 0)
  m.uniforms.skyGain = { value: gain }; m.uniforms.skySat = { value: 1 }; m.uniforms.skyGlow = { value: new THREE.Color(0, 0, 0) };
  // (skySat, freeway pass 1: the visible sky's colour lifted on a clear day; the sky that lights the scene keeps 1)
  // (skyGlow, freeway pass 4: the glow over the city low in the visible sky at night, fading out by 24 degrees up;
  // the sky that lights the scene keeps none)
  m.fragmentShader = 'uniform float skyGain;\nuniform float skySat;\nuniform vec3 skyGlow;\nuniform vec3 skyTop;\nuniform vec3 skyMid;\nuniform vec3 skyLow;\nuniform float skyK;\n' + m.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', 'retColor = max( mix( vec3( dot( retColor, vec3( 0.2126, 0.7152, 0.0722 ) ) ), retColor, skySat ), vec3( 0.0 ) );\n\tgl_FragColor = vec4( mix( retColor * skyGain + skyGlow * ( 1.0 - smoothstep( 0.0, 0.4, direction.y ) ), mix( mix( skyTop, skyMid, exp( - max( direction.y - 0.05, 0.0 ) * 6.0 ) ), skyLow, exp( - max( direction.y - 0.05, 0.0 ) * 17.0 ) ), skyK ), 1.0 );');
  m.needsUpdate = true;
}

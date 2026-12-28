// Turntable sheets for the OC Halo beside the prize bodies and the paid cars (owner-refs/briefs/prize-cars-2026-12-21.md):
// one page draws a grid of views of one car in one light, so any two sheets are the same place and the same cameras.
//   ?car=halo | vespera | oc-hyper | ...      &q=high|phone
//   &light=day | sunset | night | room        a painted sky and its sun over an open floor, or the garage's showroom
//   &set=turn (eight angles) | low (low close-ups, hovering) | belly (from under it) | detail | doors | hero | top
//   &cols=4   &parked=1 (skids, lamps off)   &drive=1   &doors=0..1
//   &street=1 (the silver and the glass mirror a street, as in the game)   &who=<character> (somebody at the yoke)
//   &lamps=off|parked|low|high|brake|left|right|reverse   &float=0..1
// Logs (console.warn, so preview-shoot prints it): the car's visible meshes, triangles and draw calls, by name.
import * as THREE from 'three';
import { makeStage } from './stage';
import { buildReveal, WAKE_ONLY_SECONDS } from './reveal';
import { WAKE } from './car-wake';
import { buildVespera, DONOR as VESPERA_DONOR } from '../ultra/vespera';
import { buildHalo, DONOR, type Halo, type Level } from '../ultra/halo';
import { buildCar } from './car';
import { PLATE } from '../ultra/halo-body';
import { shapeFor, type CarId } from './car-shape';
import { LIQUID, liquidDay } from './car-mats';
import { seatDriver } from '../ultra/halo-driver';
import { buildBlockyArms, armLookOf } from '../onfoot/blocky/arms';
import { lookFor } from '../game/drivers';

const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d;
const high = get('q', 'high') === 'high', quality = high ? 'high' as const : 'phone' as const, which = get('car', 'halo'), set = get('set', 'turn'), light = get('light', 'day'), cols = Number(get('cols', '4'));
const stage = await makeStage({ stretch: false }), r = stage.renderer;
r.shadowMap.enabled = false;
let scene: THREE.Scene, table: THREE.Object3D, car: THREE.Group;
if (light === 'room') {
  const st = buildReveal(r, quality, (which === 'halo' ? DONOR : which === 'vespera' ? VESPERA_DONOR : which) as CarId), p = st.pose(WAKE_ONLY_SECONDS, 'wake');
  WAKE.value = p.wake; r.toneMappingExposure = p.exposure; scene = st.scene; car = st.car; table = st.car.parent!;
} else {
  // an open wet-dark floor under a painted sky, the same sky in the reflections
  const S = { day: { up: [.20, .42, .78], mid: [.62, .78, .95], low: [.8, .86, .92], floor: [.13, .13, .135], sun: [-.55, .75, -.5], sunC: [1, .95, .86], k: 3, sunK: 60, fill: 1, exp: .8, sharp: 900 }, sunset: { up: [.13, .1, .3], mid: [.62, .24, .4], low: [1.25, .5, .22], floor: [.1, .085, .1], sun: [-.86, .12, -.45], sunC: [1, .55, .28], k: 2.1, sunK: 60, fill: .7, exp: .95, sharp: 500 }, night: { up: [.006, .008, .02], mid: [.018, .02, .045], low: [.09, .07, .1], floor: [.02, .02, .025], sun: [.4, .8, .3], sunC: [.55, .68, 1], k: .35, sunK: 0, fill: .5, exp: 1.05, sharp: 900 } }[light as 'day'];
  scene = new THREE.Scene(); table = new THREE.Group(); scene.add(table); car = new THREE.Group(); table.add(car);
  const glsl = (o: number[]) => `vec3(${o.map((x) => x.toFixed(4)).join()})`, sun = new THREE.Vector3(...(S.sun as [number, number, number])).normalize();
  const sky = (lamps: boolean) => new THREE.Mesh(new THREE.SphereGeometry(60, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 v=normalize(d);float y=v.y;vec3 c=mix(${glsl(S.low)},${glsl(S.mid)},smoothstep(0.,.22,y));c=mix(c,${glsl(S.up)},smoothstep(.12,.75,y));
      if(y>.02){vec2 p=v.xz/(y+.12)*1.3;float cl=smoothstep(.5,.85,.6*n(p)+.3*n(p*2.3)+.15*n(p*5.));c=mix(c,${glsl(S.low)}*1.12,cl*.55*smoothstep(.02,.2,y));}
      float s=max(0.,dot(v,${glsl(sun.toArray())}));c+=${glsl(S.sunC)}*(pow(s,${S.sharp}.)*${S.sunK.toFixed(1)}+pow(s,14.)*${(S.k * .12).toFixed(3)});
      if(y<0.)c=mix(${glsl(S.low)}*.5,${glsl(S.floor)},smoothstep(0.,-.12,y));
      float a=atan(v.x,v.z)*7.;float hill=.035+.03*n(vec2(a,1.))+.02*n(vec2(a*3.,4.));if(y>0.&&y<hill)c=mix(c,${glsl(S.floor)}*.6,.85);
      ${lamps ? 'float b=atan(v.x,v.z)*22./6.2832;float row=exp(-pow((fract(b)-.5)/.014,2.))*exp(-pow((y-.16)/.008,2.));c+=vec3(1.,.72,.4)*row*30.;float town=step(.93,h(floor(vec2(b*60.,y*420.))))*step(.0,y)*step(y,hill);c+=vec3(1.,.7,.4)*town*.8;' : ''}
      gl_FragColor=vec4(c,1.);
      #ifdef TONE_MAPPING
      gl_FragColor.rgb=toneMapping(gl_FragColor.rgb);
      #endif
      gl_FragColor=linearToOutputTexel(gl_FragColor);}` }));
  const env = new THREE.Scene(); env.add(sky(light === 'night')); const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(env, 0, .1, 100).texture;
  scene.add(sky(light === 'night'));
  const key = new THREE.DirectionalLight(new THREE.Color(...(S.sunC as [number, number, number])), S.k); key.position.copy(sun).multiplyScalar(10); scene.add(key, new THREE.HemisphereLight(0xffffff, 0x555555, S.fill * .25));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(58, 64).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...(S.floor as [number, number, number])).multiplyScalar(1.1), roughness: .55, clearcoat: light === 'day' ? .1 : .7, clearcoatRoughness: .18 })); scene.add(floor);
  r.toneMappingExposure = S.exp; WAKE.value = 1;
  if (which !== 'halo' && which !== 'vespera') car.add(buildCar({ car: which as CarId, quality, cabin: 'full' })); else { const s = new THREE.Group(); const base = buildCar({ car: which === 'halo' ? DONOR : VESPERA_DONOR, quality: 'phone' }); const sh = base.getObjectByName('contact-shadow'); if (sh) s.add(sh); car.add(s); }
}
let body: ReturnType<typeof buildVespera> | ReturnType<typeof buildHalo> | null = null;
const drive = q.get('drive') === '1', parked = q.get('parked') === '1', lamps = get('lamps', '');
if (which === 'halo' || which === 'vespera') {
  if (light === 'room') for (const o of car.children) if (o.name !== 'contact-shadow' && !(o as THREE.Light).isLight) o.visible = false;
  const t0 = performance.now(); body = which === 'halo' ? buildHalo(high, drive, parked) : buildVespera(high, drive, parked); const ms = Math.round(performance.now() - t0);
  car.add(body.group);
  if (which === 'halo') { const h = body as Halo; if (['off', 'parked', 'low', 'high'].includes(lamps)) h.light(lamps as Level); if (q.get('float')) h.float(Number(q.get('float'))); }
  body.lamps(lamps === 'brake', lamps === 'left' ? -1 : lamps === 'right' ? 1 : 0, lamps === 'reverse', Infinity);
  const who = q.get('who');
  if (who && which === 'halo') {
    const look = lookFor('closer', 'm', 1), id = who === 'none' ? null : who, sat = seatDriver({ character: id, look, presentation: 'm', high }), arms = buildBlockyArms({ look: armLookOf(id, look), quality, room: shapeFor(DONOR).armRoom, rim: 'thin' });
    (body as Halo).frame.add(sat.group, arms.group); arms.setWheelAngle(0, 0); console.warn('[halo] driver ' + sat.tris + ' triangles, size ' + sat.size.toFixed(3));
  }
  if (q.get('doors')) body.doors(Number(q.get('doors')));
  console.warn('[halo] built in ' + ms + ' ms');
}
{
  const by: Record<string, number> = {}; let tris = 0, calls = 0;
  car.traverseVisible((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; tris += n; calls++; const k = m.name || '?'; by[k] = (by[k] ?? 0) + Math.round(n); });
  console.warn('[halo] ' + JSON.stringify({ car: which, quality, tris: Math.round(tris), calls, by }));
}
type Cell = { yaw: number; cam?: [number, number, number]; at?: [number, number, number]; fov?: number; doors?: number };
if (which === 'halo') console.warn('[halo] plate ' + JSON.stringify(PLATE));
const D = Math.PI / 180, V = (yaw: number, cam: [number, number, number], at: [number, number, number], fov: number, doors?: number): Cell => ({ yaw: yaw * D, cam, at, fov, doors });
const SETS: Record<string, Cell[]> = {
  turn: [0, 45, 90, 135, 180, 225, 270, 315].map((a) => V(a, [-6.4, 1.5, -8.4], [0, .62, 0], 32)),
  hero: [V(0, [-5.2, 1.05, -7.6], [.1, .62, 0], 28)], tail: [V(180, [-3.2, 1.25, -8.4], [0, .62, 0], 27)],
  pair: [V(0, [-5.2, 1.05, -7.6], [.1, .62, 0], 28), V(168, [-3.2, 1.35, -8.6], [0, .62, 0], 27)],
  low: [V(0, [-3.5, .36, -4.9], [0, .55, -.6], 34), V(75, [-3.5, .36, -4.9], [0, .55, -.3], 38), V(180, [-3.5, .36, -4.9], [0, .55, -.6], 34), V(255, [-3.5, .36, -4.9], [0, .55, -.3], 38)],
  detail: [V(0, [-1.9, .85, -4.2], [-.25, .58, -2.2], 24), V(180, [-1.9, .85, -4.2], [-.25, .58, -2.2], 24), V(70, [-2.6, 1.7, -3.4], [-.2, .85, -.2], 27), V(100, [-3.6, 1.05, -1.6], [-.6, .72, .15], 26)],
  belly: [V(0, [-2.2, .03, -3.4], [0, .26, -.9], 50), V(90, [-2.6, .02, -1.2], [0, .22, 0], 62), V(180, [-1.8, .05, -3.6], [0, .28, -.9], 46), V(60, [-1.9, .1, -1.7], [-.3, .2, -.9], 40)],
  doors: [.33, .66, 1, 1].map((d, i) => V([-8, -8, -8, 66][i], [-5.4, 1.5, -6.6], [-.3, .66, .1], 27, d)),
  sill: [V(0, [-2.7, 1.45, 1.1], [-.5, .5, -.25], 46, 1), V(0, [-3.1, .7, .2], [-.5, .5, -.2], 40, 1)],
  top: [V(0, [-.01, 9.5, -.6], [0, .5, 0], 32), V(90, [-9, .8, 0], [0, .62, 0], 32), V(90, [0, .8, -9], [0, .62, 0], 18), V(-90, [0, .8, -9], [0, .62, 0], 18)],
};
if (q.get('cam')) { const n = q.get('cam')!.split(',').map(Number); SETS.cam = [V(n[0], [n[1], n[2], n[3]], [n[4], n[5], n[6]], n[7], n[8])]; }
// the lamps' sheet: every level and switch, nose and tail
const LAMPS = ['off', 'parked', 'low', 'high', 'brake', 'left', 'right', 'reverse'];
SETS.lamps = LAMPS.flatMap((_l) => [V(0, [-2.4, .8, -5.6], [0, .56, -1.9], 26), V(180, [-2.4, .8, -5.6], [0, .56, -1.9], 26)]);
const lampCell = (i: number) => { if (set !== 'lamps' || !body) return; const l = LAMPS[i >> 1], h = body as Halo; h.lamps(l === 'brake', l === 'left' ? -1 : l === 'right' ? 1 : 0, l === 'reverse'); h.light(['off', 'parked', 'high'].includes(l) ? l as Level : 'low'); };
const cells = q.get('cam') ? SETS.cam : SETS[set] ?? SETS.turn, rows = Math.ceil(cells.length / cols), cam = new THREE.PerspectiveCamera(24, 1, .05, 200);
const lit = q.get('street') === '1', sunAt = light === 'sunset' ? new THREE.Vector3(-.86, .12, -.45) : new THREE.Vector3(-.55, .75, -.5);
stage.setRender(() => {
  if (lit) { LIQUID.value = light === 'night' ? 1 : 0; liquidDay({ daylight: light === 'night' ? 0 : 1, sunDir: sunAt, sun: { color: new THREE.Color(1, light === 'sunset' ? .6 : .95, light === 'sunset' ? .3 : .86), intensity: 3 } }); }
  const W = innerWidth, H = innerHeight, cw = Math.floor(W / Math.min(cols, cells.length)), ch = Math.floor(H / rows);
  r.setScissorTest(true);
  cells.forEach((c, i) => {
    const cx = (i % cols) * cw, cy = H - (Math.floor(i / cols) + 1) * ch; r.setViewport(cx, cy, cw, ch); r.setScissor(cx, cy, cw, ch);
    lampCell(i); table.rotation.y = c.yaw; if (body && c.doors !== undefined) body.doors(c.doors);
    cam.aspect = cw / ch; cam.position.set(...c.cam!); cam.lookAt(...c.at!); cam.fov = c.fov!; cam.updateProjectionMatrix(); r.render(scene, cam);
  });
  r.setScissorTest(false);
});
await stage.ready(2);

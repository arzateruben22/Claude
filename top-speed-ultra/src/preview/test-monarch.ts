// Turntable sheets for the OC Monarch beside the owner's picture (owner-refs/briefs/prize-cars-2026-12-21.md), as test-halo.ts:
// a grid of views of one car in one light.
//   ?car=monarch | halo | vela-e | ...   &q=high|phone   &light=day | sunset | night | room   &cols=4
//   &set=owner (the owner's picture's own corner) | sheet (front corner, side, rear corner) | turn | faces | detail | belly | cabin | doors
//   &cam=yaw,x,y,z,ax,ay,az,fov   &who=<character>   &parked=1   &drive=1   &doors=0..1   &lamps=...   &float=0..1
import * as THREE from 'three';
import { makeStage } from './stage';
import { buildReveal, WAKE_ONLY_SECONDS } from './reveal';
import { WAKE } from './car-wake';
import { buildMonarch, DONOR, RAISE, type Level } from '../ultra/monarch';
import { buildHalo } from '../ultra/halo';
import { buildCar } from './car';
import { shapeFor, type CarId } from './car-shape';
import { LIQUID, NEON } from './car-mats';
import { seatDriver as haloDriver } from '../ultra/halo-driver';
import { seatDriver as monarchDriver } from '../ultra/monarch-driver';
import { buildBlockyArms, armLookOf } from '../onfoot/blocky/arms';
import { lookFor } from '../game/drivers';

const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d;
const high = get('q', 'high') === 'high', quality = high ? 'high' as const : 'phone' as const, which = get('car', 'monarch'), set = get('set', 'turn'), light = get('light', 'day'), cols = Number(get('cols', '4'));
const own = which === 'monarch' || which === 'halo';
const stage = await makeStage({ stretch: false }), r = stage.renderer;
r.shadowMap.enabled = false;
let scene: THREE.Scene, table: THREE.Object3D, car: THREE.Group;
if (light === 'room') {
  const st = buildReveal(r, quality, (own ? DONOR : which) as CarId), p = st.pose(WAKE_ONLY_SECONDS, 'wake');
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
  if (!own) car.add(buildCar({ car: which as CarId, quality, cabin: 'full' }));
}
type Any = { group: THREE.Group; frame: THREE.Group; light(l: Level): void; float(a: number): void; lamps?(b: boolean, s: number, r: boolean, e?: number): void; doors?(a: number): void };
let body: Any | null = null; const lamps = get('lamps', '');
if (own) {
  if (light === 'room') for (const o of car.children) if (!(o as THREE.Light).isLight) o.visible = false;
  const t0 = performance.now(), flag = (k: string) => q.get(k) === '1'; body = (which === 'halo' ? buildHalo : buildMonarch)(high, flag('drive'), flag('parked')) as Any; console.warn('[monarch] built in ' + Math.round(performance.now() - t0) + ' ms');
  car.add(body.group); if (['off', 'parked', 'low', 'high'].includes(lamps)) body.light(lamps as Level); else if (light === 'night' && !flag('parked')) body.light('high'); if (q.get('float')) body.float(Number(q.get('float')));
  body.lamps?.(lamps === 'brake', lamps === 'left' ? -1 : lamps === 'right' ? 1 : 0, lamps === 'reverse', Infinity);
  const who = q.get('who');
  if (who) {
    const look = lookFor('closer', 'm', 1), id = who === 'none' ? null : who, sat = (which === 'monarch' ? monarchDriver : haloDriver)({ character: id, look, presentation: 'm', high }), arms = buildBlockyArms({ look: armLookOf(id, look), quality, room: shapeFor(DONOR).armRoom, rim: 'thin' });
    if (which === 'monarch') arms.group.position.y = RAISE; body.frame.add(sat.group, arms.group); arms.setWheelAngle(0, 0); console.warn('[monarch] driver ' + sat.tris + ' triangles, size ' + sat.size.toFixed(3));
  }
  if (q.get('doors')) body.doors?.(Number(q.get('doors')));
}
{
  const by: Record<string, number> = {}; let tris = 0, calls = 0;
  car.traverseVisible((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; tris += n; calls++; by[m.name || '?'] = (by[m.name || '?'] ?? 0) + Math.round(n); });
  console.warn('[monarch] ' + JSON.stringify({ car: which, quality, tris: Math.round(tris), calls, by }));
}
type Cell = { yaw: number; cam: number[]; at: number[]; fov: number; doors?: number };
const D = Math.PI / 180, V = (yaw: number, cam: number[], at: number[], fov: number, doors?: number): Cell => ({ yaw: yaw * D, cam, at, fov, doors });
const SETS: Record<string, Cell[]> = {
  owner: [V(0, [-3.9, 1.2, -5.9], [-.1, .8, -.2], 42)],
  sheet: [V(0, [-3.9, 1.2, -5.9], [-.1, .86, -.2], 38), V(0, [-10.5, 1.1, 0], [0, .9, 0], 28), V(0, [-3.9, 1.5, 5.9], [-.1, .86, .2], 38)],
  turn: [0, 45, 90, 135, 180, 225, 270, 315].map((a) => V(a, [-6.4, 1.6, -8.4], [0, .8, 0], 32)),
  faces: [V(0, [0, 1.1, -10], [0, .95, 0], 16), V(0, [0, 1.1, 10], [0, .95, 0], 16), V(0, [-.01, 11, .1], [0, .5, 0], 28), V(0, [-10, 3.6, -4], [0, .9, 0], 28)],
  detail: [V(0, [-1.7, 1.25, -4.4], [-.2, .8, -2.2], 24), V(0, [-2.9, 1.2, 3.8], [-.5, .9, 2.0], 26), V(0, [-4, 1.9, -1.6], [-.6, 1.3, .2], 28), V(0, [-3.4, 1.35, -2.2], [-.8, 1.1, -.8], 26)],
  belly: [V(0, [-2.6, .06, -4.2], [0, .4, -.9], 44), V(0, [-3.2, .05, 1.2], [0, .3, 0], 56)],
  doors: [.33, .66, 1, 1].map((d, i) => V([-8, -8, -8, 66][i], [-5.4, 1.7, -6.6], [-.3, .9, .1], 30, d)),
};
if (q.get('cam')) { const n = q.get('cam')!.split(',').map(Number); SETS.cam = [V(n[0], n.slice(1, 4), n.slice(4, 7), n[7], n[8])]; }
const cells = q.get('cam') ? SETS.cam : SETS[set] ?? SETS.sheet, rows = Math.ceil(cells.length / cols), cam = new THREE.PerspectiveCamera(24, 1, .05, 200);
stage.setRender(() => {
  NEON.value = light === 'night' ? .8 : 0; LIQUID.value = q.get('street') === '1' && light === 'night' ? 1 : 0;
  const W = innerWidth, H = innerHeight, cw = Math.floor(W / Math.min(cols, cells.length)), ch = Math.floor(H / rows); r.setScissorTest(true);
  cells.forEach((c, i) => {
    const cx = (i % cols) * cw, cy = H - (Math.floor(i / cols) + 1) * ch; r.setViewport(cx, cy, cw, ch); r.setScissor(cx, cy, cw, ch);
    table.rotation.y = c.yaw; if (body && c.doors !== undefined) body.doors?.(c.doors);
    cam.aspect = cw / ch; cam.position.fromArray(c.cam); cam.lookAt(c.at[0], c.at[1], c.at[2]); cam.fov = c.fov; cam.updateProjectionMatrix(); r.render(scene, cam);
  });
  r.setScissorTest(false);
});
await stage.ready(2);

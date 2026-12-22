// The cast's test page (dev server only: npx vite --config src/onfoot/vite.config.ts, then /test-cast.html).
//   ?who=<cast id>&lod=0|1&quality=high|phone   one character on a neutral grey studio, as the sheets are shot;
//        window.__cast.shot('front'|'side'|'back'|'three'|'head'|'headSide'|'headThree') frames it
//   &fh=beard|fullBeard|stubble, &hair=<style>     the same character with another beard or hair (comparisons)
//   ?who=preset-<name>&grey=0.5                 one of the builder's own presets (regression heads), with grey strands
//        shot('yaw45'|'game45'|'shoe90'|'bust0')  the head from 45 degrees, at game distance, the feet, the bust
//        shot('hair180'|'near135')  (cast r2) long hair's whole length; the head at about a metre through a wide lens
//   ?view=lineup&lod=1                          the six side by side (front)
//   ?view=crowd&n=18                            crowd members from the cast (crowdPerson), slots 0..n-1
//   ?view=eight&lod=2                           (bar-people graphics pass 2) the eight characters of the selection
//        side by side, as the crowd draws them (CROWD_CAST: the six and the pack's two, in their picker outfits)
//   &skin=<hex>&wear=<hex>&face=<json>&body=<json>  (pass 2) one character with another skin tone, suit colour, face or
//        body fields (the reference comparisons)
//   &retro=1                                    (pass 2) drawn in the bar's Low look: Lot 57's toon materials and Retro
//        pass with the bar's ink threshold (0.04); shot('phone<metres>') a phone's portrait camera (78 degrees) at eye
//        height that far in front (one character: the body; the eight: the row's middle)
//        shot('handR<deg>'|'handL<deg>')  (people pass 3) that hand close up, 0.55 m away
//   &avatar=1                                   (people pass 3) one character built as the bar builds your own on Low (seed
//        9900, 16 mm hands and clean lines at LOD 1: sportsbar/main.ts buildAvatar)
// window.__cast.ready turns true once built; stats() reports each person's triangles, calls and build time.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildPerson, buildRealistic, Person, preset, PresetName } from './people';
import { facesReady } from './blocky';
// (2026-12-06, the blocky cast) &people=real builds the cast with the realistic builder instead (before/after frames);
// shot('portrait') the picker's head-and-shoulders portrait, three-quarter on
const REAL = q0().get('people') === 'real';
function q0() { return new URLSearchParams(location.search); }
import { CAST, castPerson, staffPerson, crowdPerson, CastId, CROWD_CAST } from './cast';
import { Toon, RetroPass } from './lot57/retro';

declare global { interface Window { __cast?: Record<string, unknown> } }
const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'one';
const quality = (q.get('quality') ?? 'high') as 'high' | 'phone';
const lod = Number(q.get('lod') ?? 0) as 0 | 1 | 2;
const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
document.body.style.margin = '0';
document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Number(q.get('exp') ?? 1);   // (blocky cast: &exp= for the proof frames' exposure)
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(q.get('bg') ? parseInt(q.get('bg')!, 16) : 0x9fa1a6);   // the sheets' neutral grey (&bg=<hex>: the portraits' lighter grey)
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8680, 0.6); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff4e8, 2.0); key.position.set(2, 4, 5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -6, right: 6, top: 3, bottom: -1, near: 0.5, far: 20 });
scene.add(key);
const fill = new THREE.DirectionalLight(0xe8eeff, 0.7); fill.position.set(-4, 2, -3); scene.add(fill);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x9a9ca0, roughness: 0.95 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const camera = new THREE.PerspectiveCamera(22, innerWidth / innerHeight, 0.05, 100);
const people: Person[] = [];
const rows: Record<string, unknown>[] = [];

function add(o: ReturnType<typeof castPerson>, x: number, ry = 0) {
  const t0 = performance.now();
  const p = (REAL ? buildRealistic : buildPerson)({ ...o, quality, lod });
  const ms = Math.round(performance.now() - t0);
  p.group.position.set(x, 0, 0); p.group.rotation.y = ry;
  p.group.traverse((m) => { if ((m as THREE.Mesh).isMesh && !m.userData.noShadow) { m.castShadow = true; } });
  scene.add(p.group); people.push(p);
  p.update(0.016);
  rows.push({ name: o.name, ...p.stats(), ms });
  return p;
}

let target: Person | null = null;
function shot(a: string) {
  const p = target ?? people[0];
  const h = p.options.body.height;
  const head = new THREE.Vector3(); p.eyes(head);
  const ang: Record<string, number> = { front: 0, three: -0.75, side: -Math.PI / 2, back: Math.PI, head: 0, headSide: -Math.PI / 2, headThree: 0.6 };   // (the sheets' side view is the right side, nose to the right)
  // yaw<deg> (yaw0, yaw45, yaw90, yaw-45): the head close up from that many degrees round to the person's right;
  // game<deg>: the same angle at game distance (2.5 m, the venue camera's field of view), for what a beard or a
  // hairline does at the size it is played at; shoe<deg>: the feet close up
  if (a === 'portrait') {
    // (blocky cast) the picker's portrait: the head and shoulders, three-quarter on, a little above the eyes
    const r0 = 0.42;
    camera.fov = 24; camera.position.set(head.x + Math.sin(r0) * 2.15, head.y + 0.04, head.z + Math.cos(r0) * 2.15);
    camera.lookAt(head.x, head.y - 0.13, head.z);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    for (let i = 0; i < 3; i++) { for (const pp of people) pp.update(0); draw(); }
    return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
  }
  // (Chad's look, 2026-12-21) at<metres>y<deg>: a phone's third-person view (60 degrees, the eye 1.6 m up) that far
  // from the figure, from that many degrees round to its right; at 1 m (72 degrees) the head to the hips, at 4 m the whole figure
  const am = /^at(\d+(?:\.\d+)?)y(-?\d+)$/.exec(a);
  if (am) {
    const d = Number(am[1]), r = -Number(am[2]) * Math.PI / 180, x = p.group.position.x;
    camera.fov = d < 2 ? 72 : 60; camera.position.set(x + Math.sin(r) * d, d < 2 ? 1.75 : 1.6, Math.cos(r) * d);
    camera.lookAt(x, d < 2 ? h * 0.79 : h * 0.5, 0);
    if (q.get('lit') === 'view') {
      const c = Math.cos(r), s = Math.sin(r);
      key.position.set(2 * c + 5 * s, 4, -2 * s + 5 * c); fill.position.set(-4 * c - 3 * s, 2, 4 * s - 3 * c);
    }
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    for (let i = 0; i < 3; i++) { for (const pp of people) pp.update(0); draw(); }
    return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
  }
  // (Chad's watch, 2026-12-21) wristL<deg> / wristR<deg>: that wrist close up, a little above it, from that many degrees round
  // to the person's right (wristL-90: his left side on)
  const wm = /^wrist([LR])(-?\d+)$/.exec(a);
  if (wm) {
    p.update(0); p.group.updateMatrixWorld(true);
    const c = new THREE.Vector3().setFromMatrixPosition(p.group.getObjectByName(wm[1] === 'R' ? 'handR' : 'handL')!.matrixWorld), r = -Number(wm[2]) * Math.PI / 180;
    camera.fov = 22; camera.position.set(c.x + Math.sin(r) * 0.95, c.y + 0.22, c.z + Math.cos(r) * 0.95); camera.lookAt(c);
    if (q.get('lit') === 'view') { const k = Math.cos(r), s = Math.sin(r); key.position.set(2 * k + 5 * s, 4, -2 * s + 5 * k); fill.position.set(-4 * k - 3 * s, 2, 4 * s - 3 * k); }
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    for (let i = 0; i < 3; i++) { for (const pp of people) pp.update(0); draw(); }
    return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
  }
  // (Chad's fourth take) walk<step>y<deg>: walking at 1.4 m/s, caught <step> tenths of a second in, seen from that many degrees
  // round to the right, the hips to the head (how the arm's joints hold in a stride)
  const wk = /^walk(\d+)y(-?\d+)$/.exec(a);
  if (wk) {
    p.group.position.z = -Number(wk[1]) * 0.14 - 1.4;
    for (let i = 0; i < 60 + Number(wk[1]) * 6; i++) { p.group.position.z += 1.4 / 60; p.update(1 / 60); }
    const r = -Number(wk[2]) * Math.PI / 180, z = p.group.position.z, x = p.group.position.x;
    camera.fov = 24; camera.position.set(x + Math.sin(r) * 3.4, 1.35, z + Math.cos(r) * 3.4); camera.lookAt(x, h * 0.62, z);
    const c = Math.cos(r), s = Math.sin(r); key.position.set(2 * c + 5 * s, 4, -2 * s + 5 * c); fill.position.set(-4 * c - 3 * s, 2, 4 * s - 3 * c);
    renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); draw();
    return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
  }
  // (Kate's gym set, 2026-12-21) stand<deg> / sit<deg> / hold<deg>: the whole figure standing, seated, or with a phone's two-handed hold in front of the
  // face, from that many degrees round to the right (what long hair and bare arms do in them)
  const ps = /^(stand|sit|hold)(-?\d+)$/.exec(a);
  if (ps) {
    p.group.position.z = 0; p.play(ps[1] === 'sit' ? 'sit' : 'idle'); for (let i = 0; i < 150; i++) p.update(1 / 60);
    if (ps[1] === 'hold') { const j = (n: string) => p.group.getObjectByName(n)!; for (const [u, f, sd] of [['armL', 'foreL', 1], ['armR', 'foreR', -1]] as const) { j(u).rotateX(-1.25); j(f).rotateX(-1.1); j(u).rotateZ(-0.25 * sd); } j('head').rotateX(0.15); }
    const r = -Number(ps[2]) * Math.PI / 180, x = p.group.position.x, c = Math.cos(r), s = Math.sin(r);
    camera.fov = 26; camera.position.set(x + Math.sin(r) * 4.6, 1.3, Math.cos(r) * 4.6); camera.lookAt(x, h * (ps[1] === 'sit' ? 0.42 : 0.5), 0);
    key.position.set(2 * c + 5 * s, 4, -2 * s + 5 * c); fill.position.set(-4 * c - 3 * s, 2, 4 * s - 3 * c);
    renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); draw();
    return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
  }
  // (Chad's fourth take, 2026-12-21) target<0-7>: the owner's picture's eight views of a head, each 443 pixels square with the
  // head 355 of them tall, his figure at rest: front, three-quarters, his left, his right, the back, back three-quarter, from above
  const tm = /^target([0-7])$/.exec(a);
  if (tm) {
    const [deg, up, cx] = [[0, 0, 208], [35, 0, 197], [-35, 0, 229], [-90, 0, 252], [90, 0, 194], [180, 0, 228], [145, 0, 219], [0, 42, 223]][Number(tm[1])], u = (0.4 / 1.88) * h / 355, base = h - 0.21 * h, y = base + 158.5 * u;
    p.update(0); for (const n of ['hips', 'spine', 'chest', 'neck', 'head']) p.group.getObjectByName(n)?.quaternion.identity();
    const r = -deg * Math.PI / 180, e = up * Math.PI / 180, fov = 10, D = (443 * u) / 2 / Math.tan((fov / 2) * Math.PI / 180), dx = (221.5 - cx) * u, hp = new THREE.Vector3().setFromMatrixPosition((p.group.updateMatrixWorld(true), p.group.getObjectByName('head')!.matrixWorld)), x = hp.x + dx * Math.cos(r), z = -dx * Math.sin(r);
    camera.fov = fov; camera.position.set(x + Math.sin(r) * D * Math.cos(e), y + D * Math.sin(e), z + Math.cos(r) * D * Math.cos(e)); camera.lookAt(x, y, z);
    const c = Math.cos(r), s = Math.sin(r); key.position.set(2 * c + 5 * s, 4, -2 * s + 5 * c); fill.position.set(-4 * c - 3 * s, 2, 4 * s - 3 * c); floor.visible = false;
    key.intensity = 1.35; hemi.intensity = 1.9;   // (the picture's soft light: nearly even all round)
    renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); draw();
    return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
  }
  const pm2 = /^phone(\d+(?:\.\d+)?)$/.exec(a);
  if (pm2) {
    // (pass 2) a phone held upright in the bar: 78 degrees, the eye 1.6 m up, that many metres in front
    const d = Number(pm2[1]), cx = view === 'one' ? p.group.position.x : 0;
    camera.fov = 78; camera.position.set(cx, 1.6, d); camera.lookAt(cx, 1.0, 0);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    for (let i = 0; i < 3; i++) { for (const pp of people) pp.update(0); draw(); }
    return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
  }
  // (people pass 3) handR<deg> / handL<deg>: that hand close up (0.55 m, from that many degrees round to the person's right,
  // a little above), as the bar's close camera sees your own hand
  const hm = /^hand([LR])(-?\d+)$/.exec(a);
  if (hm) {
    const bone = p.group.getObjectByName(hm[1] === 'R' ? 'handR' : 'handL')!, fing = p.group.getObjectByName(hm[1] === 'R' ? 'fingR' : 'fingL')!;
    p.update(0); p.group.updateMatrixWorld(true);
    const c = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld).lerp(new THREE.Vector3().setFromMatrixPosition(fing.matrixWorld), 0.6);
    const r = -Number(hm[2]) * Math.PI / 180;
    camera.fov = 30; camera.position.set(c.x + Math.sin(r) * 0.55, c.y + 0.12, c.z + Math.cos(r) * 0.55); camera.lookAt(c);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    for (let i = 0; i < 3; i++) { for (const pp of people) pp.update(0); draw(); }
    return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
  }
  const ym = /^(yaw|game|shoe|bust|foot|collar|hair|near)(-?\d+)$/.exec(a);
  const r = ym ? -Number(ym[2]) * Math.PI / 180 : ang[a] ?? 0;
  if (ym && ym[1] === 'game') {
    camera.fov = 55; camera.position.set(head.x + Math.sin(r) * 2.5, head.y + 0.1, head.z + Math.cos(r) * 2.5);
    camera.lookAt(head.x, head.y - 0.02, head.z);
  } else if (ym && ym[1] === 'shoe') {
    camera.fov = 22; camera.position.set(p.group.position.x + Math.sin(r) * 1.9, 0.22, Math.cos(r) * 1.9);
    camera.lookAt(p.group.position.x, 0.1, 0.04);
  } else if (ym && ym[1] === 'foot') {
    // (2026-11-15) the feet from above, as a standing person's shoes are seen (the sheets' front views look down on them)
    camera.fov = 22; camera.position.set(p.group.position.x + Math.sin(r) * 1.25, 0.8, Math.cos(r) * 1.25);
    camera.lookAt(p.group.position.x, 0.04, 0.05);
  } else if (ym && ym[1] === 'collar') {
    // (2026-11-16) the collar and the chest close up, from a little above (the neckline, an open shirt's fronts)
    camera.fov = 22; camera.position.set(p.group.position.x + Math.sin(r) * 1.0, h * 0.88, Math.cos(r) * 1.0);
    camera.lookAt(p.group.position.x, h * 0.8, 0.03);
  } else if (ym && ym[1] === 'hair') {
    // (cast r2) the whole length of long hair, from above the crown to below the shoulder blades
    camera.fov = 26; camera.position.set(head.x + Math.sin(r) * 1.25, head.y - 0.12, head.z + Math.cos(r) * 1.25);
    camera.lookAt(head.x, head.y - 0.17, head.z - 0.03);
  } else if (ym && ym[1] === 'near') {
    // (cast r2) as the venue's third-person camera sees the head at about a metre (a wide lens): what a hard alpha edge does at that size
    camera.fov = 50; camera.position.set(head.x + Math.sin(r) * 1.0, head.y + 0.12, head.z + Math.cos(r) * 1.0);
    camera.lookAt(head.x, head.y - 0.05, head.z);
  } else if (ym && ym[1] === 'bust') {
    camera.fov = 22; camera.position.set(p.group.position.x + Math.sin(r) * 2.6, h * 0.8, Math.cos(r) * 2.6);
    camera.lookAt(p.group.position.x, h * 0.78, 0);
  } else if (ym) {
    camera.fov = 22; camera.position.set(head.x + Math.sin(r) * 0.8, head.y - 0.02, head.z + Math.cos(r) * 0.8);
    camera.lookAt(head.x, head.y - 0.035, head.z - 0.02);
  } else if (a.startsWith('head')) {
    const d = 1.0;
    camera.fov = 22; camera.position.set(head.x + Math.sin(r) * d, head.y - 0.02, head.z + Math.cos(r) * d);
    camera.lookAt(head.x, head.y - 0.03, head.z);
  } else {
    const d = h * 4.2;
    camera.fov = 22; camera.position.set(p.group.position.x + Math.sin(r) * d, h * 0.53, Math.cos(r) * d);
    camera.lookAt(p.group.position.x, h * 0.5, 0);
  }
  // (blocky cast) &lit=view: the key and fill turn with the camera, as each of the owner's sheet views is lit from the front
  if (q.get('lit') === 'view') {
    const c = Math.cos(r), s = Math.sin(r);
    key.position.set(2 * c + 5 * s, 4, -2 * s + 5 * c); fill.position.set(-4 * c - 3 * s, 2, 4 * s - 3 * c);
  }
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  for (let i = 0; i < 3; i++) { for (const pp of people) pp.update(0); draw(); }
  return { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
}
// (pass 2) &retro=1: the bar's Low look on the studio (the toon materials, then the Retro pass at the bar's ink)
const retro = q.get('retro') === '1';
let toon: Toon | null = null, pass: RetroPass | null = null;
function draw() {
  if (!retro) { renderer.render(scene, camera); return; }
  if (!toon) { renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(innerWidth, innerHeight, false); toon = new Toon(renderer); pass = new RetroPass(renderer); const u = (pass as unknown as { mat?: THREE.ShaderMaterial }).mat?.uniforms?.uInk; if (u) u.value = 0.04; scene.environment = null; }
  toon.style(scene);
  const sz = renderer.getDrawingBufferSize(new THREE.Vector2()); pass!.setSize(sz.x, sz.y);
  pass!.render(scene, camera);
}

async function main() {
  await new Promise((r) => setTimeout(r, 50));
  if (view === 'one') {
    const id = (q.get('who') ?? 'mateo-reyes') as CastId;
    // ?fh=<facial hair> and ?hair=<style> try another value on the same character (the beard and hair comparisons);
    // ?who=preset-<name> is one of the builder's own presets (the regression heads), &grey= its share of grey strands
    const o = id.startsWith('preset-') ? preset(id.slice(7) as PresetName) : q.get('staff') === '1' ? staffPerson(4100, CAST.findIndex((c) => c.id === id), { kind: 'polo', color: 0x2c2758, sleeve: 0.25, neck: 'collar', accent: 0xc3f23a, trousers: 0x1b1b20 }) : castPerson(id);   // (&staff=1: in Vega & Vinnie's uniform)
    if (q.get('grey')) o.look = { ...o.look, grey: Number(q.get('grey')) };
    if (q.get('fh')) o.look = { ...o.look, facialHair: q.get('fh') as typeof o.look.facialHair };
    if (q.get('hair')) o.look = { ...o.look, hair: q.get('hair') as typeof o.look.hair };
    // (bar-people graphics pass 2) &skin=<hex> another skin tone, &wear=<hex> another colour for every garment but the
    // top (a suit's jacket and trousers), &face=<json> face fields over the character's (the reference comparisons)
    if (q.get('skin')) o.look = { ...o.look, skin: parseInt(q.get('skin')!, 16) };
    if (q.get('wear')) { const c = parseInt(q.get('wear')!, 16); o.outfit = o.outfit.map((g, i) => (i > 0 && !/shoe|sneaker|boot|heel|loafer|flat|sandal|oxford|stiletto/i.test(g.kind) ? { ...g, color: c } : g)); }
    if (q.get('face')) o.face = { ...o.face, ...JSON.parse(q.get('face')!) };
    if (q.get('body')) o.body = { ...o.body, ...JSON.parse(q.get('body')!) };
    if (q.get('avatar') === '1') Object.assign(o, { seed: 9900, handStep: 0.016, cleanLines: true });
    target = add(o, 0);
    // (Chad's look, 2026-12-21) &still=1: the rest pose, no idle clip (the picker portraits' arms as they were rendered)
    if (q.get('still') !== '1') target.play('idle');
  } else if (view === 'lineup') {
    CAST.forEach((c, i) => add(castPerson(c.id), (i - 2.5) * 0.85));
    camera.position.set(0, 1.0, 9.5); camera.lookAt(0, 0.9, 0);
  } else if (view === 'eight') {
    CROWD_CAST.forEach((c, i) => add(castPerson(c.id), (i - 3.5) * 0.8));
    camera.position.set(0, 1.0, 10); camera.lookAt(0, 0.9, 0);
  } else if (view === 'crowd') {
    const n = Number(q.get('n') ?? 18);
    for (let i = 0; i < n; i++) add(crowdPerson(500 + i * 13, i), ((i % 9) - 4) * 0.8 + (i >= 9 ? 0.4 : 0), 0).group.position.z = i >= 9 ? -1.4 : 0;
    camera.position.set(0, 1.4, 11); camera.lookAt(0, 0.9, -0.5);
  }
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  draw();
  await facesReady();
  draw();
  // (Chad's look, 2026-12-21) project(points): rest-frame points on the head (the figure's own frame, as figure.ts
  // places them) to the canvas's pixels, through the head bone's skinning as drawn (tests/chad-look.mjs: the decal's eyes
  // under the sunglasses)
  const project = (pts: [number, number, number][]) => {
    const p = target ?? people[0], m = p.group.getObjectsByProperty('isSkinnedMesh', true).find((o) => o.visible && o.parent?.visible) as THREE.SkinnedMesh;
    const hb = m.skeleton.bones.findIndex((b) => b.name === 'head');
    const k = new THREE.Matrix4().multiplyMatrices(m.skeleton.bones[hb].matrixWorld, m.skeleton.boneInverses[hb]);
    return pts.map(([x, y, z]) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(k).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
  };
  window.__cast = { ready: true, shot, project, stats: () => rows, render: () => { draw(); return renderer.info.render; } };
}
window.__cast = { ready: false };
main().catch((e) => { window.__cast = { ready: false, error: String((e as Error)?.stack ?? e) }; });

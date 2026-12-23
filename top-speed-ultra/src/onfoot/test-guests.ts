// The guests' casting sheet (owner's brief, 2026-12-21, "Everybody is somebody"): the people a venue would cast, in
// rows, each beside the neighbours they were cast against, so a look at the sheet answers "do any two look related?".
//   node tools/preview-shoot.mjs src/onfoot/test-guests.ts out.png --size=1920x1300 --query="venue=bar&n=60"
//   ?venue=bar|lot   whose guests (the bar's names and mix, or Diamond Boulevard's 31 and then seeded ones)
//   &n=60&cols=15    how many, and how many a row
//   &view=body|head|back|sit|side   the whole figure, the head close, from behind, seated, side on
//   &lod=0|1|2       the level of detail (2: what the far figures are painted from)
//   &seed=1&from=0   another room; start at the nth guest
//   &staff=1         everyone in the bar's uniform (the staff are guests in uniform)
//   &hat=beanie     only guests in that hat (a hat's own sheet: turn it with view=head|back|side, lod=0|1|2)
//   &cast=1          the eight cast characters in the last row, for comparison (a guest is never one of them)
// window.__stage.info() lists who is on the sheet (name, age, casting, hair, top) for the log.
import * as THREE from 'three';
import { buildPerson, type Person } from './people';
import { CROWD_CAST, castPerson } from './cast';
import { FIRST_NAMES } from './engine/sim/names';
import { hash32, mulberry } from './engine/sim/rng';
import { castGuest, type GuestLook, type Near } from './guests/wardrobe';
import { guestPerson, lookOf, nameFor, type GuestId } from './guests/guest';
import { LOT_NAMES } from './guests/names';
import { facesReady } from './blocky';

declare global { interface Window { __previewReady?: boolean; __previewError?: string } }
const q = new URLSearchParams(location.search);
const venue = q.get('venue') === 'lot' ? 'lot' as const : 'bar' as const;
const N = Number(q.get('n') ?? 60), COLS = Number(q.get('cols') ?? 15), view = q.get('view') ?? 'body', lod = Number(q.get('lod') ?? 0) as 0 | 1 | 2;
const seed = Number(q.get('seed') ?? 1), from = Number(q.get('from') ?? 0), staff = q.get('staff') === '1', withCast = q.get('cast') === '1', onlyHat = q.get('hat');

async function main() {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
  document.body.style.cssText = 'margin:0;background:#b9bbc0;font:11px/1.15 system-ui,sans-serif;color:#15161a';
  document.body.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8680, 1.25));
  const key = new THREE.DirectionalLight(0xfff4e8, 1.9); key.position.set(1.5, 3, 5); scene.add(key);
  const fill = new THREE.DirectionalLight(0xe8eeff, 0.5); fill.position.set(-4, 2, -3); scene.add(fill);

  // ---- who: cast one after another, each against those already beside them on the sheet (a metre apart in a row)
  const r = mulberry(hash32('sheet', seed, venue));
  const ids: GuestId[] = [], looks: GuestLook[] = [], names: string[] = [];
  const at = (i: number) => ({ x: (i % COLS) * 1.0, z: Math.floor(i / COLS) * 1.3 });
  for (let i = 0; i < from + N; i++) {
    const name = venue === 'lot' ? (LOT_NAMES[i] ?? nameFor(7000 + i)) : FIRST_NAMES[Math.floor(r() * FIRST_NAMES.length)];
    const p = at(i), near: Near[] = looks.map((look, j) => ({ look, d: Math.hypot(at(j).x - p.x, at(j).z - p.z) }));
    const c = castGuest(name, hash32('sheet-guest', seed, i), near, venue);
    const id: GuestId = { name, take: c.take, venue };
    if (onlyHat) for (let k = 1; lookOf(id).hat?.id !== onlyHat && k < 40000; k++) { id.name = FIRST_NAMES[(i * 37 + k) % FIRST_NAMES.length]; id.take = hash32('sheet-hat', seed, i, k); }
    ids.push(id); looks.push(lookOf(id)); names.push(id.name);
  }
  const uniform = { kind: 'polo' as const, color: 0x2c2758, sleeve: 0.25, neck: 'collar' as const, accent: 0xc3f23a, trousers: 0x1b1b20 };
  const people: { p: Person; label: string }[] = [];
  for (let i = from; i < from + N; i++) {
    const g = looks[i], p = buildPerson({ ...guestPerson(ids[i], staff ? uniform : undefined), quality: 'high', lod });
    people.push({ p, label: `${names[i]} ${g.age}<br>${g.casting}` });
  }
  if (withCast) for (const c of CROWD_CAST) people.push({ p: buildPerson({ ...castPerson(c.id), quality: 'high', lod }), label: `<b>${c.id}</b>` });
  for (const { p } of people) { p.play(view === 'sit' ? 'sit' : 'idle'); for (let k = 0; k < 4; k++) p.update(0.25); p.group.visible = false; scene.add(p.group); }
  await facesReady();

  // ---- the sheet: each person in their own cell of the page
  const rows = Math.ceil(people.length / COLS), cw = Math.floor(innerWidth / COLS), ch = Math.floor(innerHeight / rows), labelH = 26;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
  const eye = new THREE.Vector3();
  const draw = () => {
    renderer.setScissorTest(true); renderer.setClearColor(0xb9bbc0, 1);
    people.forEach(({ p }, i) => {
      const cx = (i % COLS) * cw, cy = innerHeight - (Math.floor(i / COLS) + 1) * ch + labelH, h = ch - labelH;
      renderer.setViewport(cx, cy, cw, h); renderer.setScissor(cx, cy, cw, h);
      const aspect = cw / h;
      p.group.rotation.y = view === 'back' ? Math.PI : view === 'side' ? Math.PI / 2 : (i % 2 ? 0.22 : -0.22);
      p.group.updateMatrixWorld(true);
      let y0 = -0.06, y1 = 2.0;
      if (view === 'head') { p.eyes(eye); y0 = eye.y - 0.24; y1 = eye.y + 0.26; p.group.rotation.y = 0; p.group.updateMatrixWorld(true); }
      if (view === 'sit') { y0 = -0.06; y1 = 1.6; }
      const hh = (y1 - y0) / 2, hw = hh * aspect;
      cam.left = -hw; cam.right = hw; cam.top = hh; cam.bottom = -hh; cam.updateProjectionMatrix();
      cam.position.set(0, (y0 + y1) / 2, 8); cam.lookAt(0, (y0 + y1) / 2, 0);
      p.group.visible = true; renderer.render(scene, cam); p.group.visible = false;
    });
    renderer.setScissorTest(false);
  };
  people.forEach(({ label }, i) => {
    const d = document.createElement('div');
    d.style.cssText = `position:fixed;left:${(i % COLS) * cw}px;top:${(Math.floor(i / COLS) + 1) * ch - labelH}px;width:${cw}px;height:${labelH}px;text-align:center;overflow:hidden;white-space:nowrap`;
    d.innerHTML = label; document.body.appendChild(d);
  });
  renderer.setClearColor(0xb9bbc0, 1); renderer.clear();
  draw();
  // (the faces' sheet uploads with the first frame; once more so every cell has it)
  await new Promise((res) => setTimeout(res, 300));
  renderer.clear(); draw();
  const tris = people.map(({ p }) => p.stats().tris);
  (window as unknown as { __stage: { info(): unknown } }).__stage = {   // (typed locally: src/preview declares its own)
    info: () => ({
      venue, n: people.length, lod, meanTris: Math.round(tris.reduce((a, b) => a + b, 0) / Math.max(1, tris.length)), maxTris: Math.max(...tris),
      who: looks.slice(from, from + N).map((g, k) => `${names[from + k]} ${g.man ? 'm' : 'f'}${g.age} ${g.roots} ${g.casting} | ${g.hat ? g.hat.id + '+' : ''}${g.hair.id} #${g.hair.color.toString(16)} | ${g.over ? g.over.id + '/' : ''}${g.top.id} #${(g.over ? g.over.color : g.top.color).toString(16)} | ${g.legs.id} | face ${g.face.brow}.${g.face.eyes}.${g.face.mouth}.${g.face.under}.${g.face.over}`),
    }),
  };
  window.__previewReady = true;
}
main().catch((e) => { window.__previewError = String((e as Error)?.stack ?? e); });

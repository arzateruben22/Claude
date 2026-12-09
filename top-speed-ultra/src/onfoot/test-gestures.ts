// Test page for people's hands and gestures (owner, 2026-12-08: "natural hand movements"). One cast member at LOD 0,
// a strip of moments through each animation: rows are idle (the body), talk (the body), idle (the right hand close)
// and talk (the right hand close); columns are times through the clip, so a still sheet shows the motion.
//   node tools/preview-shoot.mjs src/onfoot/test-gestures.ts tests/out/onfoot/gestures.png --size=1500x1200
//   ?who=mateo-reyes|danny-tran|marcus-bell|leila-farahani|jas-cruz|kate-morgan  &quality=high|phone  &walk=1 (a walk row)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildPerson } from './people';
import type { Person } from './people';
import { castPerson, CastId } from './cast';

declare global { interface Window { __previewReady?: boolean; __previewError?: string; __gestures?: unknown } }
addEventListener('error', (e) => { window.__previewError = String(e.message || e); });

const q = new URLSearchParams(location.search);
const who = (q.get('who') ?? 'mateo-reyes') as CastId, quality = (q.get('quality') ?? 'high') as 'high' | 'phone';
const TIMES = [0.6, 1.4, 2.3, 3.1, 4.0, 5.2];
const canvas = document.createElement('canvas');
canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
document.body.style.margin = '0'; document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setScissorTest(true);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x30343a);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
const key = new THREE.DirectionalLight(0xfff1e0, 2.2); key.position.set(2, 4, 3); scene.add(key);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3128, 0.6));
const camera = new THREE.PerspectiveCamera(28, 1, 0.02, 50);

const rows: { anim: 'idle' | 'talk' | 'walk'; close: boolean }[] = [
  { anim: 'idle', close: false }, { anim: 'talk', close: false }, { anim: 'idle', close: true }, { anim: 'talk', close: true },
];
if (q.get('walk')) rows.push({ anim: 'walk', close: false });
const bone = (p: Person, name: string) => { let b: THREE.Object3D | null = null; p.group.traverse((o) => { if (!b && (o as THREE.Bone).isBone && o.name === name) b = o; }); return b as THREE.Object3D | null; };
const report: Record<string, unknown>[] = [];

(async () => {
  const W = innerWidth, H = innerHeight, cw = W / TIMES.length, rh = H / rows.length;
  renderer.setScissor(0, 0, W, H); renderer.setViewport(0, 0, W, H); renderer.clear();
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const p = buildPerson({ ...castPerson(who), quality, lod: 0 });
    scene.add(p.group); p.play(row.anim);
    if (row.anim === 'talk') p.say('So the game went to extra time and then', 60);
    const hand = bone(p, 'handR');
    let t = 0;
    for (let c = 0; c < TIMES.length; c++) {
      const dt = 1 / 30;
      while (t < TIMES[c]) {
        if (row.anim === 'walk') p.group.position.z += 1.25 * dt;
        p.update(dt); t += dt;
      }
      p.group.updateMatrixWorld(true);
      const base = p.group.position;
      if (row.close && hand) {
        const h = hand.getWorldPosition(new THREE.Vector3());
        camera.fov = 30; camera.position.set(h.x - 0.55, h.y + 0.15, h.z + 0.85); camera.lookAt(h);
        report.push({ row: r, t: TIMES[c], hand: [+h.x.toFixed(3), +h.y.toFixed(3), +h.z.toFixed(3)] });
      } else {
        camera.fov = 28; camera.position.set(base.x - 1.1, 1.3, base.z + 2.6); camera.lookAt(base.x, 1.05, base.z);
      }
      camera.aspect = cw / rh; camera.updateProjectionMatrix();
      const x = Math.round(c * cw), y = Math.round(H - (r + 1) * rh);
      renderer.setViewport(x, y, Math.round(cw), Math.round(rh)); renderer.setScissor(x + 1, y + 1, Math.round(cw) - 2, Math.round(rh) - 2);
      renderer.render(scene, camera);
      await new Promise((res) => setTimeout(res, 0));
    }
    scene.remove(p.group); p.dispose();
  }
  window.__gestures = report;
  window.__previewReady = true;
})().catch((e) => { window.__previewError = String(e?.stack ?? e); });

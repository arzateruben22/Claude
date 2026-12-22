// node tools/splasher-angles.mjs [out.png]
// The real Splasher (src/game/splasher.ts), alone, from eight sides plus its black outline from each: would anyone take it
// for a gun? One small page, no game. Writes control/ui/cops-robbers-2026-12-21/pov/splasher-8-angles.png.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = process.argv[2] ?? path.join(ROOT, 'control/ui/cops-robbers-2026-12-21/pov/splasher-8-angles.png');
const { outputFiles } = await build({
  stdin: { resolveDir: ROOT, loader: 'ts', contents: `
import * as THREE from 'three';
import { Splasher, NEST_R, PAINT } from './src/game/splasher';
const W = 250, H = 230, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.toneMapping = THREE.ACESFilmicToneMapping;
const V = [['From the seat', -.17, .2, .5], ['Left side', -1, .08, 0], ['Right side', 1, .08, 0], ['Front', 0, .12, -1], ['Above', 0, 1, .01], ['Below', 0, -1, .01], ['Front left, high', -.7, .6, -.8], ['Back right, low', .8, -.12, .7]];
const c = document.createElement('canvas'); c.width = W * 4; c.height = (H + 26) * 4; const x = c.getContext('2d'); x.fillStyle = '#141b2d'; x.fillRect(0, 0, c.width, c.height); x.font = '600 14px sans-serif';
const s = new Splasher();
for (let i = 0; i < 16; i++) {
  const v = V[i % 8], outline = i >= 8, scene = new THREE.Scene(); scene.background = new THREE.Color(outline ? 0xffffff : 0x232d45);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6a6a78, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2.4); sun.position.set(-1, 2, 1.4); scene.add(sun);
  s.frame(0, 1, i % 2 === 1, 3, 0, true); s.frame(1, 1, i % 2 === 1, 3, 0, true); scene.add(s.group);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(NEST_R, 16, 12), new THREE.MeshStandardMaterial({ color: i % 2 ? PAINT.robber : PAINT.cop, emissive: i % 2 ? PAINT.robber : PAINT.cop, emissiveIntensity: .4 })); ball.position.copy(s.nest.position); s.nest.parent.add(ball);
  if (outline) scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0 });
  const cam = new THREE.PerspectiveCamera(28, W / H, .01, 5); cam.position.set(v[1], v[2], v[3]).normalize().multiplyScalar(.72); cam.position.y += .035; if (v[0] === 'Above' || v[0] === 'Below') cam.up.set(0, 0, -1); cam.lookAt(0, .035, 0);
  r.render(scene, cam); ball.removeFromParent();
  const px = (i % 4) * W, py = Math.floor(i / 4) * (H + 26); x.drawImage(r.domElement, px + 3, py + 3, W - 6, H - 6); x.fillStyle = '#eef3ff'; x.fillText(v[0] + (outline ? ' (outline)' : ''), px + 10, py + H + 13);
}
document.body.style.margin = '0'; document.body.append(c); window.tris = s.tris; window.done = true;` },
  bundle: true, format: 'iife', platform: 'browser', write: false, define: { 'import.meta.env': '{}' } });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const b = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const p = await b.newPage({ viewport: { width: 1000, height: 1024 } });
p.on('pageerror', (e) => console.log('error', String(e))); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
await p.setContent('<body></body>'); await p.addScriptTag({ content: outputFiles[0].text });
await p.waitForFunction(() => window.done, null, { timeout: 300000 });
console.log('triangles', await p.evaluate(() => window.tris));
await p.screenshot({ path: OUT }); await b.close();

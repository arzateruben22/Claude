// Isolate the stock GT's actual brushed paddles. Keep the camera and environment
// fixed and sweep a directional light across the upper edges, with no sky map.
import { launch, close } from '../../freeway-pass4/scripts/lib.mjs';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import assert from 'node:assert/strict';

const out = process.env.PROOF_DIR || 'tests/out/second';
mkdirSync(out, { recursive: true });
const browser = await launch();
try {
  const runs = [['before', process.argv[2] || '3ed4b80']];
  if (process.argv[3]) runs.push(['square', process.argv[3]]);
  runs.push(['final', null]);
  for (const [tag, rev] of runs) {
    const source = rev ? execFileSync('git', ['show', rev + ':top-speed-ultra/src/preview/cockpit.ts'], { encoding: 'utf8' })
      : readFileSync('src/preview/cockpit.ts', 'utf8');
    const js = await build({ stdin: { contents: source + '\nexport { THREE, EYE, WHEEL_AT };',
      resolveDir: resolve('src/preview'), loader: 'ts' }, bundle: true, format: 'iife', globalName: 'Rig', write: false });
    const page = await browser.newPage();
    await page.addScriptTag({ content: js.outputFiles[0].text });
    const { frames, ...stats } = await page.evaluate(() => {
      const { THREE: T, EYE, WHEEL_AT, buildCockpit } = window.Rig;
      const cockpit = buildCockpit({ car: 'rossini-gt', quality: 'high' });
      const scene = new T.Scene(), renderer = new T.WebGLRenderer({ antialias: false });
      const width = 238, height = 162, camera = new T.PerspectiveCamera(86.9, 780 / 1688, 0.02, 4);
      camera.position.copy(EYE);
      camera.rotation.x = -Math.atan(0.38 * Math.tan(86.9 * Math.PI / 360));
      renderer.setSize(width, height);
      const sun = new T.DirectionalLight(0xffffff, 3.2);
      scene.add(new T.AmbientLight(0xffffff, 1.5), sun, sun.target);
      sun.target.position.copy(WHEEL_AT);
      cockpit.group.traverse(o => { if (o.material === cockpit.group.userData.materials.paddleW) scene.add(o.clone()); });
      const frames = [], bright = [], gl = renderer.getContext(), pixels = new Uint8Array(width * height * 4);
      for (const side of [1, -1]) {
        camera.setViewOffset(780, 1688, side === 1 ? 420 : 122, 870, width, height);
        for (const z of [-0.6, -0.25, 0, 0.25, 0.6]) {
          sun.position.copy(WHEEL_AT).add(new T.Vector3(-0.2 * side, 1, z).normalize());
          renderer.render(scene, camera);
          gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          if (gl.isContextLost()) throw Error('Context lost');
          let n = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            if (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2] > 127.5) n++;
          }
          bright.push(n);
          frames.push(renderer.domElement.toDataURL());
        }
      }
      return { frames, bright, draws: renderer.info.render.calls, tris: renderer.info.render.triangles };
    });
    console.log(tag, JSON.stringify(stats));
    assert.equal(stats.draws, 1);
    for (let i = 0; i < frames.length; i++) {
      writeFileSync(out + '/' + tag + '-paddle-' + i + '.png', Buffer.from(frames[i].split(',')[1], 'base64'));
    }
    await page.close();
  }
} finally { await close(); }

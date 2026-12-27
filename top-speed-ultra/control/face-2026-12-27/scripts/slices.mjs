// The longest holds of the page while the face sheets are painted, v116's code and today's, the same browser, six times each.
// v116's two files beside today's first, and taken away after:
//   for f in faces guest-faces; do git show 3b9ff0241:top-speed-ultra/src/onfoot/blocky/$f.ts > src/onfoot/blocky/$f-was.ts; done
//   npx vite --port 5301 --strictPort &   then   node control/face-2026-12-27/scripts/slices.mjs
import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const run = async (faces, guests) => { const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto('http://127.0.0.1:5301/src/onfoot/blocky/spec.ts');
  const r = await p.evaluate(async ([faces, guests]) => {
    const F = await import('/src/onfoot/blocky/' + faces), { LOOKS } = await import('/src/onfoot/blocky/spec.ts'), G = await import('/src/onfoot/blocky/' + guests), { layout } = await import('/src/onfoot/blocky/figure.ts');
    F.keepFaces(['chad']); const specs = Object.fromEntries(Object.keys(LOOKS).map((id) => [id, { skin: LOOKS[id].skin, aspect: 0.9 }]));
    const gaps = []; let last = performance.now(), on = true; const ch = new MessageChannel(); ch.port1.onmessage = () => { const t = performance.now(); gaps.push(t - last); last = t; if (on) ch.port2.postMessage(0); }; ch.port2.postMessage(0);
    await new Promise((ok) => setTimeout(ok, 300)); gaps.length = 0; const t0 = performance.now(); F.faceAtlas(specs); const first = performance.now() - t0; await F.facesReady(); await new Promise((ok) => setTimeout(ok, 50)); const all = performance.now() - t0; const worst = [...gaps].sort((a, b) => b - a).slice(0, 4).map((v) => +v.toFixed(1)); on = false;
    const g0 = performance.now(); G.guestSheet(); const guest = performance.now() - g0;
    return { first: +first.toFixed(1), worst, all: +all.toFixed(0), guest: +guest.toFixed(1) };
  }, [faces, guests]); await p.close(); return r; };
for (let k = 0; k < 6; k++) { console.log('v116 ', JSON.stringify(await run('faces-was.ts', 'guest-faces-was.ts'))); console.log('today', JSON.stringify(await run('faces.ts', 'guest-faces.ts'))); }
await b.close();

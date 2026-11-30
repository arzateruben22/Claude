// The GLB Chad's test-pose renders (control/chad/OC_Chad_Development/04_Output/05_Rig_Skinning_Runtime.md): the GLB
// character loaded by the game's own runtime path (src/onfoot/castGlb.ts behind its flag) on the cast's test page,
// held in each test pose and shot from the sheet's angles, into tests/out/chad-glb/.
//   node tests/chad-glb-shoot.mjs [--tier=ultra|hd|low] [--phone=0|1] [--poses=rest,T,A,idle,walk,walk2,sit,talk,drive,cheer,look]
//                                 [--views=front,three,side,back] [--code=1]  (code: the code-built Chad beside it)
//                                 [--suffix=-try] [--close=1]  (close: the review's joint close-ups, CLOSE below)
//                                 [--cams=name:x,y,z,tx,ty,tz,fov;name2:...]  (your own cameras, 900 x 900; a far camera with a
//                                 narrow field, e.g. front:0,1.7,8,0,1.7,0,3.2, is as good as orthographic: for measuring outlines)
// Prints the loader's report (file, triangles, texture sizes, GPU megabytes) for the tier.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'tests', 'out', 'chad-glb');
mkdirSync(OUT, { recursive: true });
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
const tier = arg('tier', 'ultra'), phone = arg('phone', '0'), code = arg('code', '0'), suffix = arg('suffix', ''), close = arg('close', '0') === '1';
const poses = arg('poses', 'rest,T,A,idle,walk,walk2,sit,talk,drive').split(','), views = arg('views', 'front,three,side,back').split(',');
const PORT = arg('port', '5767');
const CAMS = arg('cams', '').split(';').filter(Boolean).map((c) => { const [name, v] = c.split(':'); return { name, cam: v.split(',').map(Number) }; });
const server = spawn(path.join(ROOT, 'node_modules', '.bin', 'vite'), ['--config', 'src/onfoot/vite.config.ts', '--port', PORT, '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, VITE_GLB_CAST: '1', VITE_GLB_CAST_ULTRA: '1' } });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('vite did not start')), 120000); server.stdout.on('data', (d) => { if (/Local:/.test(String(d))) { clearTimeout(t); res(); } }); });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: ARGS }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: [...ARGS, '--headless', '--no-sandbox'] }));
// the review's close-ups: camera position and target in the person's frame (metres; +x his left, +z his front), and the
// poses each is worth shooting in. A seated pose lowers the body about 0.43 m: its cameras are set for that.
const CLOSE = {
  shoulderR: { cam: [-0.55, 1.62, 1.0, -0.2, 1.42, 0, 30], poses: ['rest', 'T', 'A', 'idle', 'walk', 'talk', 'cheer'] },
  shoulderBack: { cam: [0.0, 1.62, -1.2, 0, 1.4, 0, 34], poses: ['rest', 'T', 'A', 'cheer'] },
  elbowR: { cam: [-1.1, 1.25, 0.75, -0.3, 1.15, 0.12, 24], poses: ['rest', 'talk', 'walk'] },
  handsFront: { cam: [0.1, 1.3, 1.1, 0, 1.15, 0.3, 26], poses: ['talk'] },
  neck: { cam: [0.35, 1.68, 0.75, 0, 1.6, 0, 26], poses: ['rest', 'look', 'talk'] },
  hipSide: { cam: [-1.3, 0.95, 0.45, 0, 0.9, 0.05, 32], poses: ['rest', 'walk', 'walk2'] },
  kneesFront: { cam: [0.5, 0.75, 1.5, 0, 0.5, 0.05, 30], poses: ['walk', 'walk2'] },
  seatSide: { cam: [-1.5, 0.75, 0.55, 0, 0.6, 0.2, 34], poses: ['sit', 'drive'] },
  seatFront: { cam: [0.35, 0.95, 1.6, 0, 0.62, 0.2, 34], poses: ['sit', 'drive'] },
  seatHands: { cam: [-0.75, 1.15, 0.95, -0.1, 0.85, 0.35, 26], poses: ['sit', 'drive'] },
};
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: code === '1' ? 900 : 600, height: 900 } });
  page.setDefaultTimeout(900000);
  page.on('pageerror', (e) => { failed = true; console.log('pageerror', e.message); });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`console.${m.type()}`, m.text().slice(0, 600)); });
  await page.goto(`http://127.0.0.1:${PORT}/test-cast.html?who=chad&lod=0&quality=high&glb=1&tier=${tier}&phone=${phone}&pack=test${code === '1' ? '&code=1' : ''}`);
  await page.waitForFunction(() => window.__cast?.ready || window.__cast?.error, null, { timeout: 900000 });
  const err = await page.evaluate(() => window.__cast.error); if (err) throw new Error(err);
  const report = await page.evaluate(() => window.__cast.glb());
  console.log(JSON.stringify(report));
  writeFileSync(path.join(OUT, `report-${tier}${phone === '1' ? '-phone' : ''}${suffix}.json`), JSON.stringify(report, null, 1));
  if (!report.person) { failed = true; console.log('NOT A GLB PERSON: the page fell back to the code-built character'); }
  for (const ps of poses) {
    const r = await page.evaluate((n) => window.__cast.pose(n), ps);
    if (r.error) { console.log(r.error); continue; }
    for (const a of views) {
      await page.evaluate((a) => window.__cast.shot(a), a);
      await page.screenshot({ path: path.join(OUT, `${tier}-${ps}-${a}${suffix}.png`) });
    }
    for (const c of CAMS) {
      await page.setViewportSize({ width: 900, height: 900 });
      await page.evaluate((v) => window.__cast.cam(...v), c.cam);
      await page.screenshot({ path: path.join(OUT, `${tier}-${ps}-${c.name}${suffix}.png`) });
      await page.setViewportSize({ width: code === '1' ? 900 : 600, height: 900 });
    }
    if (close) for (const [name, c] of Object.entries(CLOSE)) {
      if (c.poses && !c.poses.includes(ps)) continue;
      await page.setViewportSize({ width: 700, height: 700 });
      await page.evaluate((v) => window.__cast.cam(...v), c.cam);
      await page.screenshot({ path: path.join(OUT, `${tier}-${ps}-${name}${suffix}.png`) });
      await page.setViewportSize({ width: code === '1' ? 900 : 600, height: 900 });
    }
  }
} finally { await browser.close(); try { process.kill(-server.pid); } catch { server.kill(); } }
process.exit(failed ? 1 : 0);

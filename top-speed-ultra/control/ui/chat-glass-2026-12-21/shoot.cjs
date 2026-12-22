// node shoot.cjs <take> [part of a name]    take: g1, g2 or base (base = the layout alone, no take file)
// Writes shots/<take>-<scene>-<state>-<p|l>.jpg for every scene and state that exists, upright 390 x 844 and
// sideways 844 x 390; shots/<take>-<scene>-talk-p-fallback.jpg for the two Diamond Boulevard scenes; and
// shots/<take>-<scene>-<state>-<p|l>-hud.jpg, with the game's own buttons laid in, for the ones in HUD below.
// With a second word it shoots only the pictures whose name has it (node shoot.cjs g1 drive).
// A true 2x screen, JPEG quality 90; waits for the fonts, the backdrop and the take before each picture.
// (Not Playwright's deviceScaleFactor: that emulated 2x fades every blur out along the glass's right and bottom edges,
// which no phone does. The scale is Chromium's own, one launch for each shape, and the size is checked.)
// Playwright from /opt/node-tools (a plain require from here finds a copy with no browser). One browser at a time, closed at the end.
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const { pathToFileURL } = require('url');
const fs = require('fs');
const path = require('path');
const take = process.argv[2] || 'base', only = process.argv[3] || '';
if (!/^(g1|g2|base)$/.test(take)) { console.error('usage: node shoot.cjs g1|g2|base [part of a name]'); process.exit(2); }
const HERE = __dirname, OUT = path.join(HERE, 'shots');
fs.mkdirSync(OUT, { recursive: true });
const SHELL = pathToFileURL(path.join(HERE, 'shell.html')).href;
const have = (f) => fs.existsSync(path.join(HERE, 'assets', f));
// a scene exists when both its backdrops do; the two drives show only their chat, the venues every other state
const SCENES = ['lot-night', 'lot-bright', 'vv-night', 'vv-bright', 'drive', 'drive-day'].filter((s) => have(`bg-${s}-p.jpg`) && have(`bg-${s}-l.jpg`));
const STATES = (scene) => (scene.startsWith('drive') ? ['drivechat'] : ['talk', 'typing', 'bubbles']);
const SHAPES = { p: { width: 390, height: 844 }, l: { width: 844, height: 390 } };
const HUD = ['lot-night', 'lot-bright', 'vv-night', 'vv-bright', 'drive', 'drive-day'].filter((s) => SCENES.includes(s) && have(`today-${s}-p.jpg`) && have(`today-${s}-l.jpg`));
let jobs = [];
for (const scene of SCENES) for (const state of STATES(scene)) for (const s of ['p', 'l']) jobs.push({ scene, state, s });
for (const scene of ['lot-night', 'lot-bright']) if (SCENES.includes(scene)) jobs.push({ scene, state: 'talk', s: 'p', fallback: true });
for (const scene of HUD) for (const s of ['p', 'l']) jobs.push({ scene, state: STATES(scene)[0], s, hud: true });
jobs.forEach((j) => { j.name = `${take}-${j.scene}-${j.state}-${j.s}${j.fallback ? '-fallback' : ''}${j.hud ? '-hud' : ''}.jpg`; });
jobs = jobs.filter((j) => j.name.includes(only));

(async () => {
  for (const s of ['p', 'l']) {
    const { width, height } = SHAPES[s], mine = jobs.filter((j) => j.s === s);
    if (!mine.length) continue;
    const browser = await chromium.launch({ args: ['--force-device-scale-factor=2', `--window-size=${width},${height}`, '--hide-scrollbars'] });
    try {
      const page = await (await browser.newContext({ viewport: null })).newPage();
      page.setDefaultTimeout(180000);
      page.on('pageerror', (e) => console.log('  pageerror', e.message));
      for (const j of mine) {
        const q = new URLSearchParams({ scene: j.scene, state: j.state, bare: '1' });
        if (take !== 'base') q.set('take', take);
        if (j.fallback) q.set('fallback', '1');
        if (j.hud) q.set('hud', '1');
        await page.goto(`${SHELL}?${q}`);
        const r = await page.evaluate(() => window.__ready());
        const v = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio].join(' x '));
        if (v !== `${width} x ${height} x 2`) throw new Error(`the screen is ${v}, not ${width} x ${height} x 2`);
        await page.screenshot({ path: path.join(OUT, j.name), type: 'jpeg', quality: 90 });
        console.log(`shots/${j.name}${r.bg ? '' : '  (NO BACKDROP: ' + r.src + ')'}`);
      }
    } finally { await browser.close(); }
  }
})().catch((e) => { console.error(e.message); process.exitCode = 1; });

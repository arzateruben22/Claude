// The face sheet can't go black (2026-12-27; the owner, with a photo of Chad on foot, face and suit black: "fix chads face as it
// looks blacked out"). Every point of a figure's body samples a white point on its face sheet, so a sheet that is lost takes the
// suit and the shirt with it. An iPhone does this to a page's 2D canvases:
//   emptied   every canvas is blank at once (the browser's graphics process ended), here every hundredth of a second while the place loads
//   refused   a new canvas keeps nothing that is drawn on it (the page's canvases are over their limit), here until a second after the
//             place is up; or has no context at all, here the first five of the face's own size once its picture is read
//   lost      the WebGL context goes too, and every texture is sent to the graphics card again from what the page still has
//   noisy     Safari with its protection against fingerprinting on: what is read back from a canvas is a few levels off, and in the
//             corners the alpha too, even on one flat colour (WebKit's CanvasNoiseInjection.cpp; here the worst it can be)
// Chad and Luna, Diamond Boulevard and Vega & Vinnie's, Retro (Low) and Ultra: emptied or refused while it loads, then lost. Read
// each time from the drawn picture: skin on the face, white on the shirt (Luna: her ivory dress). And no picture sent to the graphics
// card may be blank, which covers the guests' faces, everyone's clothes and every sign and wall there.
// Kate and Mateo, whose faces are printed ones: every eye and mouth there although each canvas is read back noisy.
// Then the whole game: a drive, a visit, everything lost during the next drive, and a second visit; and the OC Vespera's dash, its dials
// and small windows, after everything is lost.
//   node tests/face-sheet.mjs [dist folder] [--only=chad.lot57.low|noisy|game|vespera|drive,...] [--out=folder for the pictures]
// after npm run build, npx vite build --config src/onfoot/vite.config.ts and npx vite build --config src/onfoot/vite.sportsbar.config.ts
import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fresh } from '../src/ultra/rules.ts';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const DIST = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'dist')), OUT = path.resolve(arg('out') ?? path.join(ROOT, 'tests/out/face-sheet')), only = arg('only')?.split(',');
for (const f of ['top-speed-ultra.html', 'onfoot/index.html', 'sportsbar/sportsbar.html']) if (!existsSync(path.join(DIST, f))) throw Error(`no ${f} in ${DIST}: build the game and its two walking pages first`);
mkdirSync(OUT, { recursive: true });
let bad = 0; const check = (name, ok, note) => { if (!ok) bad++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}  ${note}`); };

/** the page's canvases as a phone's browser treats them, and what is sent to the graphics card */
function phone(fault) {
  const make = Document.prototype.createElement, context = HTMLCanvasElement.prototype.getContext, read = CanvasRenderingContext2D.prototype.getImageData, decode = HTMLImageElement.prototype.decode, all = [];
  const T = (window.__sheet = { blank: [], sent: 0, wipes: 0, refused: 0, full: fault === 'refused', face: false, none: 0 });
  Document.prototype.createElement = function (n, ...r) { const e = make.call(this, n, ...r); if (/^canvas$/i.test(n)) all.push(new WeakRef(e)); return e; };
  HTMLCanvasElement.prototype.getContext = function (kind, ...r) {
    if (kind === '2d' && this.__2d === undefined && T.full) { T.refused++; if (T.face && T.none < 5 && this.width === 256 && this.height === 256) { T.none++; return null; } this.__nothing = true; }
    const g = context.call(this, kind, ...r); if (kind === '2d') this.__2d = g; return g;
  };
  // (the bounds of a corner are 0 and 255, whatever is beside it; elsewhere a value moves only between its neighbours', so a flat place keeps its own)
  const noisy = ({ data: d, width: w, height: h }) => { const was = d.slice(); T.noisy = (T.noisy ?? 0) + 1;
    for (let i = 0; i < d.length; i += 4) { const x = (i / 4) % w, y = Math.floor(i / 4 / w), edge = x === 0 || x === w - 1; if (!was[i + 3]) continue;
      if (edge && (y === 0 || y === h - 1)) for (let k = 0; k < 4; k++) d[i + k] = Math.max(0, was[i + k] - 3);
      else if (!edge) for (let k = 0; k < 3; k++) { const a = was[i + k - 4], b = was[i + k + 4], v = was[i + k]; if ((a < v && v < b) || (b < v && v < a)) d[i + k] = v + ((i >> 2) * 7919 + v) % 3 - 1; } } };
  CanvasRenderingContext2D.prototype.getImageData = function (...r) { const d = read.apply(this, r); if (this.canvas.__nothing) d.data.fill(0); if (fault === 'noisy' && d.width === this.canvas.width && d.height === this.canvas.height && d.width > 2) noisy(d); return d; };
  T.wipe = () => { T.wipes++; for (const r of all) { const c = r.deref(), g = c?.__2d; if (!g || !c.width || !c.height) continue; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, c.width, c.height); g.restore(); } };
  if (fault === 'emptied') T.every = setInterval(T.wipe, 10);
  T.done = () => { clearInterval(T.every); setTimeout(() => { T.full = false; }, 1000); };
  // (the first picture decoded on a walking page is the player's own face, for the sheet)
  if (fault === 'refused') HTMLImageElement.prototype.decode = function () { T.face = true; return decode.call(this); };
  // (not 1 x 1, a stand-in for a picture still to come; nor the bar's televisions, 16 to 9, drawn again eight times a second)
  const blank = (s) => {
    if (s instanceof HTMLCanvasElement) { if (s.width < 3 || !s.__2d || s.width * 9 === s.height * 16) return ''; if (s.__nothing) return s.width + ' x ' + s.height; const d = read.call(s.__2d, 0, 0, s.width, s.height).data; return new Uint32Array(d.buffer).some((v) => v) ? '' : s.width + ' x ' + s.height; }
    if (s instanceof ImageData) return s.width < 3 || new Uint32Array(s.data.buffer).some((v) => v) ? '' : s.width + ' x ' + s.height;
    return '';
  };
  for (const f of ['texImage2D', 'texSubImage2D']) { const was = WebGL2RenderingContext.prototype[f]; WebGL2RenderingContext.prototype[f] = function (...a) { const s = a.at(-1); if (s && typeof s === 'object' && !ArrayBuffer.isView(s)) { T.sent++; const b = blank(s); if (b) T.blank.push(b); } return was.apply(this, a); }; }
  /** what a box of the drawn picture is: the shares of skin, of near white and of black in it */
  T.look = (canvas, box) => new Promise((done) => requestAnimationFrame(() => {
    const c = make.call(document, 'canvas'), g = context.call(c, '2d', { willReadFrequently: true }), W = canvas.width, H = canvas.height, w = c.width = 60, h = c.height = 60;
    g.drawImage(canvas, box[0] * W, box[1] * H, box[2] * W, box[3] * H, 0, 0, w, h);
    const d = read.call(g, 0, 0, w, h).data, light = []; let skin = 0, white = 0, black = 0;
    for (let i = 0; i < d.length; i += 4) light.push(d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1);
    const most = light.slice().sort((a, b) => a - b)[Math.floor(light.length * 0.6)];   // (the skin's; the printed eyes and mouth are far darker)
    for (let i = 0; i < d.length; i += 4) { const [r, gr, b] = [d[i], d[i + 1], d[i + 2]], top = Math.max(r, gr, b), low = Math.min(r, gr, b); if (top < 30) black++; else if (r > gr && gr >= b * 0.9 && r > 70 && r - b > 18) skin++; if (low > 120 && top - low < 62) white++; }
    done({ skin: +(skin / w / h).toFixed(2), white: +(white / w / h).toFixed(2), black: +(black / w / h).toFixed(2), print: +(light.filter((l) => l < most * 0.45).length / w / h).toFixed(3) });
  }));
}
const LOSE = async (canvas) => { const gl = canvas.getContext('webgl2'), x = gl.getExtension('WEBGL_lose_context'); await new Promise((ok) => { canvas.addEventListener('webglcontextlost', ok, { once: true }); x.loseContext(); }); await new Promise((ok) => setTimeout(ok, 60)); await new Promise((ok) => { canvas.addEventListener('webglcontextrestored', ok, { once: true }); x.restoreContext(); }); };

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const open = async (fault, dpr = 1) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true, deviceScaleFactor: dpr }), p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(240000); p.on('pageerror', (e) => errors.push(String(e.message).slice(0, 120))); await p.addInitScript(phone, fault);
  // (Luna is won in a case: hers in this browser)
  await p.addInitScript((ledger) => { localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'face-check', email: '', since: Date.now() })); for (const k of ['', '.face-check']) localStorage.setItem('oc.ultra.sandbox.v1' + k, JSON.stringify(ledger)); }, { ...fresh(Date.now() - 60000), owned: ['luna'] });
  return { ctx, p, errors };
};
/** the camera in front of you: the face, then the chest (the boxes read are shares of the picture) */
const FACE = [0.42, 0.44, 0.16, 0.1], CHEST = [0.44, 0.42, 0.12, 0.1], EYES = [0.34, 0.5, 0.32, 0.12];   // (the last under a cap's peak: eyes and mouth)
async function read(p, tag, who) {
  const eye = who === 'luna' ? 1.52 : 1.6, chest = who === 'luna' ? 1.18 : 1.36;
  const look = async (cam, box, pic) => { await p.evaluate((c) => window.__onfoot.camera(c), cam); await p.waitForTimeout(900); const r = await p.evaluate((b) => window.__sheet.look(document.querySelector('#onfoot-host canvas, canvas#view'), b), box); if (pic) await p.screenshot({ path: `${OUT}/${tag}-${pic}.jpg`, type: 'jpeg', quality: 82 }); return r; };
  const you = await p.evaluate(() => window.__onfoot.pos()), at = (d, y) => [you.x + Math.sin(you.heading) * d, y, you.z + Math.cos(you.heading) * d, you.x, y, you.z];
  const face = await look(at(0.95, you.y + eye), FACE, 'face'), print = (await p.evaluate((b) => window.__sheet.look(document.querySelector('#onfoot-host canvas, canvas#view'), b), EYES)).print, shirt = await look(at(0.95, you.y + chest), CHEST);
  await p.evaluate(() => window.__onfoot.camera(null));
  const ok = face.skin > 0.3 && face.black < 0.6 && shirt.white > 0.12;
  return { ok, face, print, note: `face ${face.skin} skin ${face.black} black, ${who === 'luna' ? 'dress' : 'shirt'} ${shirt.white} white ${shirt.black} black` };
}
const blanks = (list) => { const n = {}; for (const b of list) n[b] = (n[b] ?? 0) + 1; return Object.entries(n).map(([k, v]) => v > 1 ? `${v} of ${k}` : k).join(', ') || 'none'; };

const PAGES = { lot57: 'onfoot/index.html', bar: 'sportsbar/sportsbar.html' };
let turn = 0;
for (const who of ['chad', 'luna']) for (const place of ['lot57', 'bar']) for (const quality of ['low', 'ultra']) {
  const id = `${who}.${place}.${quality}`, fault = ['emptied', 'refused', 'refused', 'emptied'][turn++ % 4]; if (only && !only.some((o) => id.startsWith(o))) continue;
  const { ctx, p, errors } = await open(fault), t0 = Date.now(); console.log(`${id}: ${fault} while it loads`);
  try {
    await p.goto(pathToFileURL(path.join(DIST, PAGES[place])).href + `?char=${who}&pack=test&view=third&quality=${quality}&day=Sun&hour=12.5&hint=0`);
    await p.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 200 });
    const failed = await p.evaluate(() => window.__onfootError ? String(window.__onfootError) : ''); if (failed) throw Error('the place did not open: ' + failed.slice(0, 160));
    await p.evaluate(() => window.__sheet.done()); await p.waitForTimeout(11000);   // (past the refusal and the next try)
    const one = await read(p, id + '-' + fault, who), s = await p.evaluate(() => { const s = window.__sheet, r = { ...s, blank: s.blank.splice(0) }; return r; });
    check(`${id}, ${fault} while it loads`, one.ok, `${one.note} (${s.wipes ? s.wipes + ' times emptied' : s.refused + ' canvases refused, ' + s.none + ' of them without a context'}, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    await p.evaluate(() => window.__sheet.wipe()); await p.evaluate(`(${LOSE})(document.getElementById('view'))`); await p.waitForTimeout(2500);
    const two = await read(p, id + '-lost', who), b = await p.evaluate(() => window.__sheet.blank.splice(0));
    check(`${id}, all lost and the context restored`, two.ok, two.note);
    check(`${id}, no blank picture on the graphics card`, !s.blank.length && !b.length, `loading ${blanks(s.blank)}; restored ${blanks(b)} (${s.sent} sent)`);
    check(`${id}, no page errors`, !errors.length, errors.join(' | ') || 'none');
  } catch (e) { check(id, false, `${String(e.message).slice(0, 220)} ${errors.join(' | ')}`); }
  await ctx.close();
}
// the printed faces, each canvas read back noisy
if (!only || only.includes('noisy')) for (const who of ['kate-morgan', 'mateo-reyes']) {
  const { ctx, p, errors } = await open('noisy'); console.log(`${who}, every canvas read back noisy`);
  try {
    await p.goto(pathToFileURL(path.join(DIST, PAGES.lot57)).href + `?char=${who}&pack=test&view=third&quality=low&day=Sun&hour=12.5&hint=0`);
    await p.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 200 }); await p.waitForTimeout(3000);
    const r = await read(p, `noisy-${who}`, 'luna'), n = await p.evaluate(() => window.__sheet.noisy ?? 0);
    check(`${who}, noisy: the eyes and mouth are there`, r.print > 0.015 && r.face.skin > 0.15, `${r.print} of the face is print, ${r.face.skin} skin (${n} canvases read)`);
    check(`${who}, noisy: no page errors`, !errors.length, errors.join(' | ') || 'none');
  } catch (e) { check(who + ', noisy', false, `${String(e.message).slice(0, 220)} ${errors.join(' | ')}`); }
  await ctx.close();
}
if (!only || only.includes('game')) {
  const { ctx, p, errors } = await open(''); console.log('the whole game, Chad, Low, Retro');
  await p.addInitScript(() => { localStorage.setItem('lot57.seen', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', start: 'I-405 North', character: 'chad', packTest: true })); });
  try {
    await p.goto(pathToFileURL(DIST + '/top-speed-ultra.html').href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
    await p.evaluate(async () => { const g = window.__game; await g.start('free', 'Anaheim: ' + g.venues[0], null, { explicitStart: true }); }); await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
    for (const [n, name] of ['first visit', 'second visit, all lost in between'].entries()) {
      // (a lost context pauses the drive)
      if (!await p.evaluate(() => { const g = window.__game; g.setPaused(false); g.placeCar(g.city.graph.links[880].path(), 58, 1, 0); g.stream(300); return g.arriveVenue(); })) throw Error('no place to park');
      await p.evaluate(() => window.__game.getOut()); await p.waitForFunction(() => window.__onfoot?.ready, null, { polling: 300 }); await p.evaluate(() => { window.__onfoot.view('third'); window.__onfoot.setClock('Sun', 12.5); }); await p.waitForTimeout(2500);
      const r = await read(p, 'game-visit' + (n + 1), 'chad'), b = await p.evaluate(() => window.__sheet.blank.splice(0));
      check(`the whole game, ${name}`, r.ok && !b.length, `${r.note}; blank pictures: ${blanks(b)}`);
      await p.evaluate(() => window.__game.drive()); await p.waitForFunction(() => !document.getElementById('onfoot-host'), null, { polling: 200 });
      if (!n) { await p.evaluate(() => window.__sheet.wipe()); await p.evaluate(`(${LOSE})(window.__game.renderer.domElement)`); await p.evaluate(() => { window.__game.setPaused(false); }); await p.waitForTimeout(3000); await p.screenshot({ path: `${OUT}/game-drive-lost.jpg`, type: 'jpeg', quality: 82 }); const d = await p.evaluate(() => window.__sheet.blank.splice(0)); check('the drive in between: no blank picture on the graphics card', !d.length, blanks(d)); }
    }
    check('the whole game, no page errors', !errors.length, errors.join(' | ') || 'none');
  } catch (e) { check('the whole game', false, `${String(e.message).slice(0, 220)} ${errors.join(' | ')}`); }
  await ctx.close();
}
// the OC Vespera: her dials, the radio's scale, the switches' words and the small windows, all drawn in code, after everything is lost
if (!only || only.includes('vespera')) {
  const { ctx, p, errors } = await open('', 2); console.log("the OC Vespera's dash");
  await p.addInitScript((ledger) => {
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', start: 'I-405 North', character: 'chad' }));
    localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', 'rossini-corsa'], car: 'rossini-corsa' }));
    localStorage.removeItem('ocu.store.session'); localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify(ledger));
  }, { ...fresh(0), revision: 0, clock: 0, owned: ['oc_vespera'], equipped: { body: 'oc_vespera' } });
  try {
    await p.goto(pathToFileURL(DIST + '/top-speed-ultra.html').href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
    await p.evaluate(async () => { await window.__game.start('free', 'I-405 North', null, { explicitStart: true }); }); await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
    await p.waitForTimeout(3000); await p.screenshot({ path: `${OUT}/vespera-before.jpg`, type: 'jpeg', quality: 85 });
    const sheets = () => p.evaluate(() => { const r = {}; window.__game.car.root.traverse((o) => { for (const m of [o.material ?? []].flat()) if (/^vespera-(dials|windows|print)/.test(m.name) && m.map) r[m.name] = m.map.image instanceof HTMLCanvasElement ? 'canvas' : 'pixels'; }); return { r, blank: window.__sheet.blank.splice(0) }; });
    const a = await sheets(); await p.evaluate(() => window.__sheet.wipe()); await p.evaluate(`(${LOSE})(window.__game.renderer.domElement)`); await p.evaluate(() => window.__game.setPaused(false)); await p.waitForTimeout(3000);
    await p.screenshot({ path: `${OUT}/vespera-lost.jpg`, type: 'jpeg', quality: 85 }); const b = await sheets();
    check('the Vespera, all lost and the context restored: no blank picture on the graphics card', Object.keys(a.r).length > 1 && !b.blank.length, `${blanks(b.blank)}; ${JSON.stringify(a.r)}`);
    check('the Vespera, no page errors', !errors.length, errors.join(' | ') || 'none');
  } catch (e) { check('the Vespera', false, `${String(e.message).slice(0, 220)} ${errors.join(' | ')}`); }
  await ctx.close();
}
// and the drive built while every canvas is refused outright (no context at all): it opens, nothing stops with an error, and the pictures
// come once canvases work again, in Retro with the same choice of flat colour or picture as a drive that never missed one
if (!only || only.includes('drive')) {
  const looks = {}; console.log('the drive, every canvas refused while it is built');
  for (const none of [false, true]) {
    const { ctx, p, errors } = await open('');
    await p.addInitScript((none) => {
      localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', start: 'I-405 North', character: 'chad', packTest: true }));
      const get = HTMLCanvasElement.prototype.getContext; window.__none = none; window.__denied = 0;
      HTMLCanvasElement.prototype.getContext = function (k, ...r) { if (k === '2d' && window.__none) { window.__denied++; return null; } return get.call(this, k, ...r); };
    }, none);
    try {
      await p.goto(pathToFileURL(DIST + '/top-speed-ultra.html').href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
      await p.waitForTimeout(1500); await p.evaluate(() => { window.__none = false; }); await p.waitForTimeout(none ? 20000 : 1500);
      await p.evaluate(async () => { await window.__game.start('free', 'I-405 North', null, { explicitStart: true }); }); await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 }); await p.waitForTimeout(2500);
      looks[none] = await p.evaluate(() => { const out = {}; let tiny = 0; window.__game.scene.traverse((o) => { for (const m of [o.material ?? []].flat()) if (m.isMeshToonMaterial && m.name) { out[m.name] = Object.keys(m.defines ?? {}).filter((k) => /ROAD|LINES|POSTER/.test(k)).join('+') + (m.map ? ' map' : ''); if (m.map?.userData.drawn && m.map.image.width === 1) tiny++; } }); return { out, tiny, denied: window.__denied }; });
      await p.screenshot({ path: `${OUT}/drive-${none ? 'refused' : 'usual'}.jpg`, type: 'jpeg', quality: 82 });
      if (none) check('the drive, refused while it is built: no page errors', !errors.length, errors.join(' | ') || 'none');
    } catch (e) { check('the drive' + (none ? ', refused while it is built' : ''), false, `${String(e.message).slice(0, 220)} ${errors.join(' | ')}`); }
    await ctx.close();
  }
  if (looks[true] && looks[false]) { const [a, b] = [looks[false].out, looks[true].out], off = Object.keys(a).filter((k) => k in b && a[k] !== b[k]); check('the drive, the same look afterwards', !off.length && !looks[true].tiny && looks[true].denied > 0, `${Object.keys(a).filter((k) => k in b).length} materials compared, other look: ${off.map((k) => `${k} (${a[k]} / ${b[k]})`).join(', ') || 'none'}; still waiting ${looks[true].tiny}; ${looks[true].denied} refused`); }
}
await browser.close();
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);

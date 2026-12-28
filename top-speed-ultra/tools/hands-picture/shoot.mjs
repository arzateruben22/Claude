import { createRequire } from 'node:module'; const { chromium } = createRequire('/home/user/claude/.claude/worktrees/hands/top-speed-ultra/package.json')('playwright'); import { pathToFileURL } from 'node:url'; import fs from 'node:fs';
const P='/tmp/claude-0/s/555222964125/scratchpad/hands/pic/', game='/tmp/claude-0/s/555222964125/scratchpad/hands/grip/s7/game.html';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 });
await ctx.addInitScript(() => { localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'high', style: 'hd', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', time: 'day', weather: 'clear', owner: true, packTest: true, character: 'chad', pursuitMusic: 0 })); });
const p = await ctx.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 200)));
await p.goto(pathToFileURL(game).href + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { polling: 300 });
await p.evaluate(async () => { await window.__game.start('free', 'I-405 North'); }); await p.waitForTimeout(1500);
await p.waitForTimeout(3000); await p.evaluate(() => { const g = window.__game; g.fastForward(0.5, {}, 30); g.phys.vx = 28; }); await p.waitForTimeout(1500);

const [,, name, extra=''] = process.argv; fs.mkdirSync(P+name,{recursive:true});
await p.addStyleTag({ content: '.overlay,.hud,.touch,.toasts,.corner{visibility:hidden!important}' });
const mesh = JSON.parse(fs.readFileSync(P+'mesh.json')), tex = 'data:image/jpeg;base64,'+fs.readFileSync(P+'tex.jpg').toString('base64');
const put = () => p.evaluate(async ([mesh, tex]) => { const g = window.__game, a = g.car.arms, sk = a.group.children.find((m) => m.name === 'skin'), sl = a.group.children.find((m) => m.name === 'sleeves');
  let T = null; g.scene.traverse((o) => { for (const m of [].concat(o.material ?? [])) if (!T && m.map?.isTexture) T = m.map; }); let B = T; while (Object.getPrototypeOf(Object.getPrototypeOf(B.constructor.prototype)) !== Object.prototype && !(B.constructor.name === 'Texture')) break;
  const im = new Image(); im.src = tex; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; cv.getContext('2d').drawImage(im, 0, 0);
  let Tx = T.constructor; while (Object.getPrototypeOf(Tx)?.prototype?.isTexture) Tx = Object.getPrototypeOf(Tx); const t = new Tx(cv); t.colorSpace = 'srgb'; t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = 1008; t.needsUpdate = true;
  const G = sk.geometry, F = G.attributes.position.constructor, BA = F.name === 'BufferAttribute' ? F : Object.getPrototypeOf(F), nv = ['L', 'R'].reduce((s, k) => s + mesh[k].pos.length / 3, 0), geo = new (G.constructor)(), have = Object.keys(G.attributes);
  const pos = [], nrm = [], uv = [], idx = [], si = [], sw = []; let base = 0; for (const k of ['L', 'R']) { const m = mesh[k]; for (const v of m.pos) pos.push(v); for (const v of m.nrm) nrm.push(v); for (const v of m.uv) uv.push(v); for (const v of m.idx) idx.push(v + base); for (const w of m.w) { si.push(m.hand, m.fore, 0, 0); sw.push(1 - w, w, 0, 0); } base += m.pos.length / 3; }
  const A = (n, arr, s) => geo.setAttribute(n, new BA(arr, s)); A('position', new Float32Array(pos), 3); A('normal', new Float32Array(nrm), 3); A('uv', new Float32Array(uv), 2); A('skinIndex', new Uint16Array(si), 4); A('skinWeight', new Float32Array(sw), 4); A('color', new Float32Array(nv * 3).fill(1), 3); A('aHand', new Float32Array(nv * 4), 4); geo.setIndex(new BA(new Uint32Array(idx), 1));
  sk.geometry = geo; sk.material.map = t; sk.material.color.setHex(0xffffff); sk.material.needsUpdate = true; { const g2 = sl.geometry, S = mesh.sl, pa = g2.attributes.position, na = g2.attributes.normal; pa.array.set(S.pos); for (const v of S.wv) { const x = na.getX(v), y = na.getY(v), z = na.getZ(v), R = S.R; na.setXYZ(v, R[0]*x+R[1]*y+R[2]*z, R[3]*x+R[4]*y+R[5]*z, R[6]*x+R[7]*y+R[8]*z); } pa.needsUpdate = na.needsUpdate = true; g2.setIndex(new BA(new Uint32Array(S.idx), 1)); g2.setDrawRange(0, S.idx.length); } return [have, nv, sk.material.type, Object.keys(sk.material.userData)]; }, [mesh, tex]);
console.log(await put());
const F = (r) => p.evaluate((r) => { const c = window.__game.car; window.__F = r; if (!window.__fx) { window.__fx = 1; Object.defineProperty(c, 'wheelAngle', { get: () => window.__F, set() {} }); } }, r);
const shots = [['s', 0], ['l35', .62], ['r35', -.62], ['l60', 1.047], ['r60', -1.047]];
const go = async (tag, only) => { for (const [n, r] of shots) if (!only || only.includes(n)) { await F(r); await p.waitForTimeout(900); await p.screenshot({ path: `${P}${name}/${tag}-${n}.png` }); } };
if (!extra.includes('quick')) { await F(0); for (const [n, w, h] of [['up', 393, 739], ['side', 844, 390]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(1800); await p.screenshot({ path: `${P}${name}/day-phone-${n}.png` }); } await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(1500); }
await go('day', extra.includes('quick') ? ['s', 'l35', 'l60', 'r60'] : null);
if (!extra.includes('day')) { await p.evaluate(() => window.__updateSettings({ time: 'night' })); await p.waitForTimeout(14000); console.log(await p.evaluate(() => !!window.__game.car.arms.group.children.find((m) => m.name === 'skin').material.map)); await go('night', ['s', 'l60']); }
await b.close();

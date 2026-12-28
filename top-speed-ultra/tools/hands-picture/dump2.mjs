import { createRequire } from 'node:module'; const { chromium } = createRequire('/home/user/claude/.claude/worktrees/hands/top-speed-ultra/package.json')('playwright'); import { pathToFileURL } from 'node:url'; import fs from 'node:fs';
const P='/tmp/claude-0/s/555222964125/scratchpad/hands/pic/', game='/tmp/claude-0/s/555222964125/scratchpad/hands/grip/s7/game.html';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 });
await ctx.addInitScript(() => { localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'high', style: 'hd', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', time: 'day', weather: 'clear', owner: true, packTest: true, character: 'chad', pursuitMusic: 0 })); });
const p = await ctx.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 200)));
await p.goto(pathToFileURL(game).href + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { polling: 300 });
await p.evaluate(async () => { await window.__game.start('free', 'I-405 North'); }); await p.waitForTimeout(1500);
await p.waitForTimeout(3000); await p.evaluate(() => { const g = window.__game; g.fastForward(0.5, {}, 30); g.phys.vx = 28; }); await p.waitForTimeout(1500);
await p.addStyleTag({ content: '.overlay,.hud,.touch,.toasts,.corner{visibility:hidden!important}' });
const d = await p.evaluate(() => { const g = window.__game, c = g.car, a = c.arms, cam = g.camera ?? g.cam, out = { gk: Object.keys(g).filter(k=>/cam|render|scene/i.test(k)), ck: Object.keys(c).slice(0,80) };
  if (cam?.projectionMatrix) { cam.updateMatrixWorld(); a.group.updateMatrixWorld(true); out.proj = cam.projectionMatrix.elements; out.view = cam.matrixWorldInverse.elements; out.world = a.group.matrixWorld.elements; out.camType = cam.type; }
  const m = a.group.children.find(x=>x.isSkinnedMesh); out.meshes = a.group.children.map(x => [x.name, x.type]); const sk = m.skeleton; out.bones = sk.bones.map((b, i) => ({ name: b.name, m: b.matrixWorld.elements, inv: sk.boneInverses[i].elements })); out.wheel = c.wheelAngle; const sl = a.group.children.find((m) => m.name === 'sleeves').geometry; out.sl = { pos: [...sl.attributes.position.array], lod: [...sl.attributes.aLod.array], si: [...sl.attributes.skinIndex.array], idx: [...sl.index.array] }; return out; });
fs.writeFileSync(P+'dump.json', JSON.stringify(d)); console.log(d.gk, d.ck.join(' '), d.camType, d.meshes, d.wheel, d.bones?.length);
await p.screenshot({ path: P + 'base.png' }); await b.close();

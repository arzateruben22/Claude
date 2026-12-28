// The owner's comparison sheet of hands: each driver's hands on the shared wheel (Rossini GT, High, by day), as in
// owner-refs/images/chatgpt-refs-2026-12-28/ALL-HANDS-reference.png.  Cut (480,860)-(1440,1350) from each picture for the sheet.
//   npm run build, then: node tools/hands-sheet.mjs <dist/top-speed-ultra.html> <out dir> <id,id,...>   (2 or 3 ids a process, a few processes side by side)
//   ids: chad chadaline luna mateo-reyes danny-tran marcus-bell leila-farahani jas-cruz kate-morgan
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url';
const [game, out, ids] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 });
await ctx.addInitScript(() => { localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'high', style: 'hd', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', time: 'day', weather: 'clear', owner: true, packTest: true, character: 'chad', pursuitMusic: 0 }));
  localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, owned: ['luna'], equipped: {}, history: [], pinned: '', milestones: 0, projects: {}, cases: [], reveal: null, starter: false, goals: {}, clock: Date.now() - 1000 })); });
const p = await ctx.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 200)));
await p.goto(pathToFileURL(game).href + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { polling: 300 });
await p.evaluate(async () => { await window.__game.start('free', 'I-405 North'); }); await p.waitForTimeout(1500);
for (const id of ids.split(',')) {
  await p.evaluate((id) => { window.__game.setPaused?.(false); window.__updateSettings({ character: id }); }, id); await p.waitForTimeout(3000);
  await p.evaluate(() => { const g = window.__game; g.fastForward(0.5, {}, 30); g.phys.vx = 28; }); await p.waitForTimeout(1500);
  await p.addStyleTag({ content: '.overlay,.hud,.touch,.toasts,.corner{visibility:hidden!important}' }); await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/hands-${id}.png` }); console.log(id, await p.evaluate(() => window.__game.settings.character));
}
await b.close();

// What Luna costs a phone's graphics memory, beside Jordy (the default) and Chad (the other realistic one): Lot 57 on foot
// and the driver's seat, 390 x 844 at DPR 3, by tests/gpu-mem.mjs's model of the GPU memory. Measures only.
//   GAME_HTML=<page> node tests/luna-memory.mjs [--quality=ultra|low]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { venueBrowser } from './venue-browser.mjs';
import { gpuMemInit } from './gpu-mem.mjs';
import { fresh } from '../src/ultra/rules.ts';
const quality = process.argv.find((a) => a.startsWith('--quality='))?.slice(10) ?? 'ultra', GAME = resolve(process.env.GAME_HTML ?? 'dist/top-speed-ultra.html');
const browser = await venueBrowser(); let bad = 0;
try {
  for (const who of ['mateo-reyes', 'chad', 'luna']) for (const where of ['lot57', 'seat']) {
    const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }), pg = await cx.newPage(); pg.setDefaultTimeout(900000); pg.on('pageerror', (e) => { bad++; console.log('pageerror', String(e).slice(0, 200)); });
    await pg.addInitScript(gpuMemInit);
    await pg.addInitScript(([l, s]) => { localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'luna-check', email: '', since: Date.now() })); const k = 'oc.ultra.sandbox.v1';
      for (const x of [k, k + '.luna-check']) localStorage.setItem(x, JSON.stringify(l)); localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('lot57.seen', '1');
    }, [{ ...fresh(Date.now() - 60000), owned: ['luna'] }, { quality, style: quality === 'low' ? 'retro' : 'standard', qualityChosen: true, v: 9, adaptive: false, density: 'none', time: 'day', weather: 'clear', handling: 0.35, character: who, packTest: true, presentation: who === 'luna' ? 'f' : 'm' }]);
    const u = pathToFileURL(GAME); if (where === 'lot57') { u.searchParams.set('venue', 'lot57'); u.searchParams.set('stills', '1'); } await pg.goto(u.href);
    if (where === 'lot57') { await pg.waitForFunction(() => window.__game?.venue()?.phase === 'foot' && window.__onfoot?.ready, null, { polling: 500 }); await pg.evaluate(() => { const o = window.__onfoot; o.view('third'); o.sim(1); for (let i = 0; i < 3; i++) o.render(); }); }
    else { await pg.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { polling: 500 }); await pg.evaluate(() => window.__game.start('free', 'I-405 North', null, { explicitStart: true }).catch(() => {})); await pg.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 500 }); await pg.evaluate(() => { const g = window.__game; g.skipIntro?.(); g.setCam('cockpit'); }); await pg.waitForTimeout(6000); }
    const got = await pg.evaluate((w) => ({ who: w === 'lot57' ? window.__onfoot.cast().avatar : window.__game.settings.character, gpu: window.__gpuMem.snap(6) }), where); if (got.who !== who) bad++;
    console.log(`${quality} ${where} ${got.who}: ${got.gpu.total} MB (textures ${got.gpu.tex}, buffers ${got.gpu.buf}, targets ${got.gpu.rb}, screen ${got.gpu.fb}); peak ${got.gpu.peak}`); await cx.close();
  }
} finally { await browser.close(); }
console.log(bad ? `FAILED: ${bad}` : 'measured'); process.exit(bad ? 1 : 0);

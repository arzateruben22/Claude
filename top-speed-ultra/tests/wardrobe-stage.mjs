// Game build. GAME_HTML=<frozen>/top-speed-ultra.html node tests/wardrobe-stage.mjs [--before] [--retro | --switch-ultra | --live]
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const before = process.argv.includes('--before');
const live = process.argv.includes('--live'); // Retro and Ultra on one device, joined by the Settings switch
const switchUltra = process.argv.includes('--switch-ultra'); // retry Ultra via the live settings screen path
const html = pathToFileURL(resolve(process.env.GAME_HTML || 'dist/top-speed-ultra.html')).href;
// Standalone 8B uses the bridge stub. A combined tree uses the real ledger schema.
let fixture = { owned:['aurora_shift_set'] };
if (!before && existsSync('src/ultra/rules.ts')) {
  const { build } = await import('esbuild');
  const { outputFiles:[bundle] } = await build({entryPoints:['src/ultra/rules.ts'],format:'cjs',bundle:true,write:false});
  const mod = {};
  new Function('module',bundle.text)(mod);
  fixture = {...mod.exports.fresh(Date.now()), ...fixture};
}
const dir = process.env.R8_PROOF_DIR || 'control/gfx/r8-wardrobe';
mkdirSync(dir, { recursive: true });
mkdirSync('tests/out', { recursive: true });
writeFileSync('tests/out/wardrobe-warm.html','<!DOCTYPE html>');
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
try {
  let previous;
  for (const quality of switchUltra ? ['ultra'] : process.argv.includes('--retro') ? ['low'] : ['low','ultra']) {
    console.log(new Date().toISOString(),'Opening',quality, before?'before':'after');
    const id = quality === 'low' ? 'mateo-reyes' : 'jas-cruz';
    const page = previous ?? await browser.newPage({ viewport:{ width:375, height:812 }, reducedMotion: quality === 'low' ? 'reduce' : 'no-preference' });
    const errors = [];
    page.on('pageerror',e => { errors.push(e.message); console.error('Page error',e.message); });
    page.setDefaultTimeout(300000);
    if (previous) {
      await page.locator('.nx-t [data-tab="race"]').evaluate(b=>b.click());   // (2026-12-22: Escape in the Wardrobe goes to the character first)
      await page.waitForFunction(()=>!window.__castStage);
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.setViewportSize({width:375,height:812});
      await page.evaluate(()=>{
        const key='oc.ultra.sandbox.v1';
        localStorage.removeItem(key);
        window.dispatchEvent(new StorageEvent('storage',{key}));
      });
    } else {
      await page.goto(pathToFileURL(resolve('tests/out/wardrobe-warm.html')).href);
      await page.evaluate(({quality,id}) => {
        localStorage.setItem('tsu.settings',JSON.stringify({ character:id, quality, style:quality === 'low' ? 'retro' : 'standard', v:6, adaptive:false, qualityChosen:true }));
      },{quality:switchUltra?'low':quality,id});
      await page.goto(html,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(() => {
        if (!window.__game?.net || !document.querySelector('.overlay.menu')) return false;
        cancelAnimationFrame(window.__game.raf);
        return true;
      },null,{polling:50});
      console.log(new Date().toISOString(),'Rendered',quality);
      // Camera proof only. Stop the freeway attract loop behind the menu.
    }
    if (switchUltra || previous) {
      // The game has a documented driver for this exact Settings change.
      // Check the resulting live preset as well as the saved preference.
      await page.evaluate(character => window.__updateSettings({character,quality:'ultra',style:'standard',qualityChosen:true,adaptive:false}),id);
      await page.waitForFunction(()=>window.__game.settings.quality==='ultra' && JSON.parse(localStorage.getItem('tsu.settings')).quality==='ultra');
      console.log(new Date().toISOString(),'Live switch to Ultra');
    }
    assert.equal(await page.evaluate(() => window.__game.settings.quality),quality);
    await page.locator('.mp-who').evaluate(button=>button.click());
    console.log('Picker',await page.evaluate(()=>window.__game.settings.character));
    await page.waitForFunction(id => window.__castStage?.id === id && window.__castStage.lod === 0,id);
    if (!before) {
      await page.locator('#wardrobe-open').evaluate(button=>button.click());
      await page.locator('[data-look="aurora_shift_set"]').evaluate(button=>button.click());
      await page.waitForFunction(() => window.__castStage?.effect && window.__castStage.lod === 0);
      assert.equal(await page.evaluate(() => window.__castStage.effect), quality === 'low' ? 'classic' : 'muse');
      assert(await page.locator('#wardrobe-equip').isDisabled());
      // Case looks use their exact catalog tiers. Style Project rewards have
      // no odds or rarity. A non-colour label stays visible on the active fit.
      assert.deepEqual(await page.locator('.wr-sets [data-look]').evaluateAll(buttons =>
        buttons.map(button=>button.querySelector('[data-rank]')?.dataset.rank ?? null)
      ), ['common','common','rare','rare','epic','epic','ultra','ultra',null,null]);
      assert.equal(await page.locator('.wr-note [data-rank]').textContent(),'Ultra');
      await page.evaluate(state => {
        const key = 'oc.ultra.sandbox.v1';
        localStorage.setItem(key,JSON.stringify(state));
        window.dispatchEvent(new StorageEvent('storage',{key}));
      },fixture);
      // Restart preview after changing the isolated test inventory.
      await page.locator('[data-look="aurora_shift_set"]').evaluate(button=>button.click());
      await page.waitForFunction(() => window.__castStage?.effect && window.__castStage.lod === 0 && window.__castStage.settled);
      if(quality === 'low') assert.equal(await page.evaluate(() => window.__castStage.turn),0.45);
      assert(await page.locator('#wardrobe-equip').isEnabled());
    }
    await page.evaluate(() => { window.__castStage.hold = 0.21; });
    for (const width of [375,1440]) {
      await page.setViewportSize({ width, height:width===375?812:810 });
      await page.evaluate(async () => {
        document.querySelector('.panel.cast').scrollTop = 0;
        for(let i=0;i<4;i++) await new Promise(requestAnimationFrame);
      });
      const result = await page.evaluate(() => {
        const panel = document.querySelector('.panel.cast');
        return { ...window.__castStage, overflow:panel.scrollWidth-panel.clientWidth, width:innerWidth, minTarget: Math.min(...Array.from(panel.querySelectorAll('button'),b=>b.getBoundingClientRect().height).filter(Boolean)) };
      });
      console.log(quality,JSON.stringify(result));
      assert(result.overflow <= 1);
      if(!before) assert(result.minTarget >= 44);
      await page.screenshot({ path:dir+'/'+quality+'-'+width+'-'+(before?'before':'after')+'.jpg', quality:80, animations:'disabled' });
    }
    if(!before) {
      await page.locator('#wardrobe-equip').evaluate(button=>button.click());
      await page.locator('#wardrobe-open').waitFor();
      // Exercise mix, remove, cancel and reset through the same DOM handlers.
      const saved = () => page.evaluate(id => JSON.parse(localStorage.getItem('oc.wardrobe.v1'))?.[id],id);
      assert.equal((await saved()).fits.top, quality==='low'?'classic':'muse');
      await page.locator('#wardrobe-open').evaluate(button=>button.click());
      await page.locator('.wr-tabs button').filter({ hasText:'bottom' }).evaluate(button=>button.click());
      // Muse is offered on the women only: a man has no fit to choose
      assert.deepEqual(await page.locator('.wr-fit button').allTextContents(), quality==='low'?[]:['classic','muse']);
      if (quality!=='low') await page.locator('.wr-fit button').filter({ hasText:'classic' }).evaluate(button=>button.click());
      await page.locator('#wardrobe-equip').evaluate(button=>button.click());
      await page.locator('#wardrobe-open').waitFor();
      assert.equal((await saved()).fits.bottom, 'classic');
      assert.equal((await saved()).fits.top, quality==='low'?'classic':'muse');
      await page.locator('#wardrobe-open').evaluate(button=>button.click());
      await page.locator('.wr-tabs button').filter({ hasText:'shoes' }).evaluate(button=>button.click());
      await page.locator('.wr-sets button').filter({ hasText:'Remove' }).evaluate(button=>button.click());
      await page.locator('#wardrobe-equip').evaluate(button=>button.click());
      await page.locator('#wardrobe-open').waitFor();
      assert.equal((await saved()).slots.shoes,undefined);
      assert.equal((await saved()).slots.top,'aurora_shift_set');
      await page.locator('#wardrobe-open').evaluate(button=>button.click());
      await page.locator('#wardrobe-default').evaluate(button=>button.click());
      await page.locator('#wardrobe-cancel').evaluate(button=>button.click());
      assert.equal((await saved()).slots.top, 'aurora_shift_set');
      await page.locator('#wardrobe-open').evaluate(button=>button.click());
      await page.locator('#wardrobe-default').evaluate(button=>button.click());
      await page.locator('#wardrobe-equip').evaluate(button=>button.click());
      await page.locator('#wardrobe-open').waitFor();
      assert.deepEqual((await saved()).slots,{});
    }
    assert.deepEqual(errors,[]);
    if (live && quality==='low') previous=page;
    else await page.close();
    console.log('PASS', quality, id);
  }
} finally { await browser.close(); }

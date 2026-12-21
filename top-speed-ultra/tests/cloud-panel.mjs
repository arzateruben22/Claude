// Build the game with npm run build. Use --before with GAME_HTML set to the frozen original.
import {venueBrowser} from './venue-browser.mjs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const before=process.argv.includes('--before'),out=process.env.R8_PROOF_DIR || 'control/gfx/r8-cloud';
mkdirSync(out,{recursive:true});
const browser=await venueBrowser();
try{
  for(const [quality,style] of [['low','retro'],['ultra','standard']]){
    const page=await browser.newPage({viewport:{width:375,height:812}, reducedMotion:'reduce'});
    page.setDefaultTimeout(900000);
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(r.url().startsWith('https:'))requests.push(r.url().split('?')[0]);});
    await page.addInitScript(({quality,style})=>{
      localStorage.setItem('tsu.settings',JSON.stringify({v:6,quality,style,qualityChosen:true,adaptive:false,time:'day',weather:'clear',start:'I-405 North',density:'moderate',handling:.35}));
      localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality,scale:1,target:60,skipped:true,at:'2026-12-15',rounds:[]}));
    },{quality,style});
    await page.goto(pathToFileURL(resolve(process.env.GAME_HTML||'dist/top-speed-ultra.html')).href);
    await page.waitForFunction(()=>window.__game?.net&&document.querySelector('.overlay.menu'));
    // Hold only the moving road behind the static Profile sheet.
    await page.evaluate(()=>cancelAnimationFrame(window.__game.raf));
    await page.locator('button[aria-label=More]').first().evaluate(b=>b.click());
    await page.locator('.mp-more button').filter({hasText:'Profile'}).first().evaluate(b=>b.click());
    await page.waitForSelector('#pname');
    if(!before) await page.locator('[data-cloud-entry]').evaluate(b=>b.click());
    for(const width of [375,1440]){
      await page.setViewportSize({width,height:width===375?812:810});
      await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))));});
      await page.screenshot({path:out+'/'+(before?'before':'after')+'-'+quality+'-'+width+'.jpg',quality:80});
      if(!before)assert.ok(await page.locator('.oc-cloud').evaluate(n=>n.clientWidth>=280 && n.scrollWidth<=n.clientWidth+1));
      console.log(quality,width,'OK');
    }
    if(!before){
      assert.equal(await page.locator('[data-cloud-open]').count(),0);
      await page.locator('[data-cloud-close]').evaluate(b=>b.click());
      assert.equal(await page.locator('.oc-cloud').count(),0);
      assert.deepEqual(requests,[]);
    }
    assert.deepEqual(errors,[]);await page.close();
  }
}finally{await browser.close();}

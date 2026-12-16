// Run after npm run build. Pass --before with GAME_HTML pointed to the frozen base.
import {venueBrowser} from './venue-browser.mjs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const before=process.argv.includes('--before'), dir=process.env.R8_PROOF_DIR || 'control/gfx/r8-rewards';
const url=pathToFileURL(resolve(process.env.GAME_HTML||'dist/top-speed-ultra.html')).href;
mkdirSync(dir,{recursive:true});
const browser=await venueBrowser();
try {
 for (const [q,style] of [['low','retro'],['ultra','standard']]) {
   const p=await browser.newPage({viewport:{width:375,height:812}});
   p.setDefaultTimeout(1200000);
   const errors=[];
   p.on('pageerror',e=>{errors.push(e.message); console.log(e.message.slice(0,120))});
   await p.addInitScript(({q,style})=>{
     localStorage.setItem('tsu.settings',JSON.stringify({v:6,quality:q,style,adaptive:false,qualityChosen:true,start:'I-405 North',density:'moderate',time:'day',weather:'clear',handling:.35}));
     localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:q,scale:1,target:60,skipped:true,at:'2026-12-15',rounds:[]}));
   },{q,style});
   await p.goto(url);
   await p.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
   // The UI remains interactive. Only stop the road behind the sheet.
   await p.evaluate(()=>cancelAnimationFrame(window.__game.raf));
   if(!await p.locator('.store-open').count())await p.locator('button[aria-label=More]').first().evaluate(b=>b.click());
   await p.locator('.store-open').first().evaluate(b=>b.click());
   await p.waitForSelector('#store-title');
   console.log('Store ready',q);
   if(!before) await p.locator('.ur-enter').evaluate(b=>b.click());
   if(!before)await p.locator('.ur nav button').filter({hasText:'Cases'}).evaluate(b=>b.click());
   for (const width of [375,1440]) {
     await p.setViewportSize({width,height:width===375?812:810});
     await p.evaluate(()=>document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))));
     if(!before){
       await p.waitForFunction(()=>[...document.querySelectorAll('.ur-odds .oc-rank img')].filter(n=>n.naturalWidth>0).length===4);
       assert.deepEqual(await p.locator('.ur-odds .oc-rank').allTextContents(),['Common','Rare','Epic','Ultra']);
     }
     await p.screenshot({path:dir+'/'+(before?'before':'after')+'-'+q+'-'+width+'.jpg',quality:80});
     if (!before) assert.ok(await p.locator('.ur').evaluate(b=>b.scrollWidth<=b.clientWidth+1));
     console.log('Captured',q,width);
   }
   if(!before){
     const tab=t=>p.locator('.ur nav button').filter({hasText:t}).evaluate(b=>b.click());
     // Exercise both 8B and 8C only in a merged build. A standalone wallet
     // does not advertise an external preview without the feature installed.
     if(process.argv.includes('--integrated')){
       for (const [id,view,close] of [
         ['aurora_shift_set','Wardrobe','#wardrobe-cancel'],
         ['aurora_wrap','Garage','.oc-studio-bar button'],
       ]) {
         const tile=p.locator('[data-look='+id+']').first();
         await tile.evaluate(el=>el.scrollIntoView({block:'center'}));
         const y=()=>p.locator('.ur-scroll').evaluate(el=>el.scrollTop);
         const at=await y();assert.ok(at>0);
         await tile.evaluate(el=>el.click());
         const entry=p.getByRole('button',{name:'Preview in '+view,exact:true});
         await entry.evaluate(el=>el.click());
         await p.locator(close).first().evaluate(el=>el.click());
         await entry.waitFor();
         assert.equal(await p.locator('.ur-kicker .oc-rank').textContent(),'Ultra');
         await p.locator('[data-ultra-back]').evaluate(el=>el.click());
         await tile.waitFor();
         assert.equal(await y(),at);
         console.log('Restored',view,at);
       }
     }
     await tab('Pass');assert.equal(await p.locator('.ur-level').count(),31);
     await tab('Cases');assert.equal(await p.locator('.ur-odds>div').count(),4);
     await tab('Wallet');assert.equal(await p.locator('[data-offer]').count(),11);
     await tab('Projects');await p.locator('[data-look=midnight_chrome]').first().evaluate(b=>b.click());
     await p.waitForSelector('canvas[aria-label*="Midnight Chrome"]');
     await tab('Tonight');
   }
   assert.deepEqual(errors,[]);
   await p.close();
 }
} finally {await browser.close()}

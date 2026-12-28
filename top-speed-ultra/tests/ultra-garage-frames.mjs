// Requires the frozen full game, no separate on-foot build. Use --before against the parent.
import assert from 'node:assert/strict';
import {venueBrowser} from './venue-browser.mjs';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const before=process.argv.includes('--before'),out=process.env.R8_PROOF_DIR || 'control/gfx/r8-garage';
mkdirSync(out,{recursive:true});
const file=pathToFileURL(resolve(process.env.GAME_HTML||'dist/top-speed-ultra.html')).href;
const browser=await venueBrowser();
try{
  for(const [quality,style] of [['low','retro'],['ultra','standard']]){
    const pg=await browser.newPage({viewport:{width:375,height:812},reducedMotion:'reduce'});
    pg.setDefaultTimeout(900000);
    const errors=[];
    pg.on('pageerror',e=>errors.push(e.message));
    pg.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader Error'))errors.push(m.text().slice(0,700));});
    await pg.addInitScript(({quality,style})=>{
      localStorage.setItem('tsu.settings',JSON.stringify({v:6,quality,style,qualityChosen:true,adaptive:false,
        time:'day',weather:'clear',start:'I-405 North',density:'moderate',handling:.35}));
      localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality,scale:1,target:60,skipped:true,at:'2026-12-15',rounds:[]}));
    },{quality,style});
    await pg.goto(file);console.log(quality,'loaded');
    await pg.waitForFunction(()=>window.__game?.net&&document.querySelector('.overlay.menu'));
    console.log(quality,'menu');
    await pg.evaluate(()=>{
      // Changing between portrait and landscape can uncover the hidden
      // motorway during the resize. Keep the garage's covered flag set
      // throughout. The real stage still renders and compiles every model.
      const cover=()=>{window.__game.setCovered(true);requestAnimationFrame(cover);};
      cover();
      document.querySelector('.mp-carline').click();
    });
    await pg.locator('.seg[aria-label=Garage]').getByRole('button',{name:'Paint & Wheels',exact:true}).evaluate(b=>b.click());
    const checkStyles=await pg.evaluate(()=>[window.__game.settings.quality,window.__game.settings.style]);
    assert.deepEqual(checkStyles,[quality,style]);console.log(quality,'garage');
    if(!before){
      // (2026-12-27: no page of their own any more: Aurora is a colour under Paint & Wheels, the OC Vespera a card)
      assert.equal(await pg.locator('.gx-tray [data-colour=aurora_wrap]').count(),1);
      assert.equal(await pg.locator('.oc-studio-go, .oc-studio').count(),0);
    }
    for(const width of [375,1440]){
      await pg.setViewportSize({width,height:width===375?812:810});
      await pg.evaluate(async()=>{await document.fonts.ready;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))));
        // The standard covered-menu path still draws the showroom, without
        // making software WebGL render the motorway for each UI animation.
        window.__game.setCovered(true);
      });
      if(!before&&width===375)await pg.locator('.gx-tray [data-colour=aurora_wrap]').evaluate(b=>b.click());
      if(!before&&width===1440){
        await pg.locator('.seg[aria-label=Garage]').getByRole('button',{name:'Cars',exact:true}).evaluate(b=>b.click());
        await pg.locator('[data-tab-car=oc_vespera]').evaluate(b=>b.click());
        await pg.waitForFunction(()=>document.querySelector('.car-track > .centred')?.dataset.car==='oc_vespera');
      }
      console.log(quality,width,'waiting for stage');
      await pg.waitForFunction(before=>{
        const g=window.__game;
        return before?g.revealShow?.shown>0:g.revealState.compiled&&!g.revealState.playing&&g.revealState.frames>0;
      },before);
      if(!before){
        const shape=await pg.locator('#gx').evaluate(n=>[n.scrollWidth<=n.clientWidth+1,
          [...n.querySelectorAll('.centred button, .style-view button')].every(b=>b.getBoundingClientRect().height>=44),n.querySelector('.car-live').clientWidth]);
        assert.deepEqual(shape.slice(0,2),[true,true],shape.join(' / '));assert.ok(shape[2]>240);
      }
      await pg.screenshot({path:out+'/'+(before?'before':'after')+'-'+quality+'-'+width+'.jpg',quality:80});
      console.log(quality,width,await pg.evaluate(()=>{const s=window.__game.revealState;return [s.calls,s.tris]}));
    }
    assert.deepEqual(errors,[]);
    await pg.close();
  }
}finally{await browser.close();}

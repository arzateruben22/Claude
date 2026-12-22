// The main single-file game. GAME_HTML points to a frozen build, --before captures its existing Profile.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,statSync} from 'node:fs';
import {venueBrowser} from './venue-browser.mjs';

const before=process.argv.includes('--before'), dir=process.env.R8_PROOF_DIR || 'control/gfx/r8-showcase';
const url=pathToFileURL(resolve(process.env.GAME_HTML||'dist/top-speed-ultra.html')).href;
mkdirSync(dir,{recursive:true});
const browser=await venueBrowser();
try {
  for (const [quality,style] of [['low','retro'],['ultra','standard']]) {
    const p=await browser.newPage({viewport:{width:375,height:812}});
    p.setDefaultTimeout(Number(process.env.WAIT)||900000);
    const errors=[];
    p.on('pageerror',e=>{errors.push(e.message); console.log(e.message.slice(0,180));});
    await p.addInitScript(({quality,style})=>{
      localStorage.setItem('tsu.settings',JSON.stringify({v:6,quality,style,adaptive:false,qualityChosen:true,start:'I-405 North',density:'moderate',time:'day',weather:'clear',handling:.35}));
      localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality,scale:1,target:60,skipped:true,at:'2026-12-15',rounds:[]}));
    },{quality,style});
    await p.goto(url);
    await p.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
    await p.evaluate(()=>cancelAnimationFrame(window.__game.raf));
    await p.locator('.nx-t [data-tab="more"]').evaluate(b=>b.click());await p.locator('.mp-more [data-row="profile"] button').evaluate(b=>b.click());
    await p.waitForSelector('#pname');
    console.log('Profile ready',quality);
    if (!before) {
      await p.locator('.sc-launch').click();
      await p.waitForSelector('.oc-showcase');
      console.log('Showcase open',quality);
      await p.waitForFunction(()=>{
        const g=window.__game;
        g.renderReveal(0);
        const cv=document.querySelector('.oc-showcase canvas');
        if (!cv || !g.rv || g.rv.dirty) return false;
        const pixels=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;
        for(let k=0;k<pixels.length;k+=16) if(pixels[k]+pixels[k+1]+pixels[k+2]>340) return true;
        return false;
      },null,{polling:180});
    }
    for (const width of [375,1440]) {
      await p.setViewportSize({width,height:width===375?812:810});
      await p.evaluate(()=>document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))));
      await p.waitForTimeout(400);
      const path=dir+'/'+(before?'before':'after')+'-'+quality+'-'+width+'.jpg';
      await p.screenshot({path,quality:80});
      assert.ok(statSync(path).size<400000);
      console.log('Captured',path);
      if (!before) {
        assert.ok(await p.locator('.oc-showcase').evaluate(b=>b.scrollWidth<=b.clientWidth+1));
        assert.equal(await p.getByRole('button',{name:'Create public link'}).count(),0);
      }
    }
    if (!before) {
      const view=p.locator('.oc-showcase');
      const car=await p.evaluate(()=>window.__game.profile.p.car);
      await view.getByRole('button',{name:'Showroom'}).click();
      assert.ok(await view.getByRole('button',{name:'Replay reveal'}).isVisible());
      assert.equal(await p.evaluate(()=>window.__game.profile.p.car),car);
      await p.evaluate(()=>localStorage.setItem('tsu.runs.v1',JSON.stringify({survival:[
        {model:'rossini-gt',wrap:'starter_wrap',score:750,streak:5,when:1,top:88},
        {model:'vela-e',wrap:'',score:580,streak:3,when:2,top:70},
      ]})));
      await view.getByRole('button',{name:'Boards'}).click();
      assert.match(await view.textContent(),/Rossini GT · First Light wrap/);
      assert.match(await view.textContent(),/Vela E · No wrap/);
      assert.equal(await view.getByRole('button',{name:'Show recent shares'}).count(),0);
      await p.evaluate(()=>{ location.hash='showcase='+'3'.repeat(48); });
      await view.getByText(/This link is unavailable/).waitFor();
      assert.equal(await view.locator('canvas').count(),0);
      assert.doesNotMatch(await view.textContent(),/Rossini GT|First Light|Vela E/);
      await p.locator('.nx-t [data-tab="race"]').click();   // (the menu's tab bar is the way out to the game, 2026-12-22)
      await view.waitFor({state:'detached'});
      assert.ok(await p.getByRole('button',{name:/^Start (run|pursuit)$/}).isVisible());
      console.log('Passed showroom, device board, private defaults and unavailable public card', quality);
    }
    assert.deepEqual(errors,[]);
    await p.close();
  }
} finally { await browser.close(); }

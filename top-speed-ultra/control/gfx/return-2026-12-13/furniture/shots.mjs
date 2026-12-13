// From the game folder, pass the frozen studio and an output tag.
// Keep the same 60 Hz simulation, body, lights and camera relative to the stool.
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const studio = resolve(process.argv[2]), tag = process.argv[3];
const out = 'tests/out/return';
assert.ok(['before', 'after'].includes(tag));
mkdirSync(out, {recursive:true});
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport:{width:900, height:420} });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('http://studio.test/**', route => {
    const asset = new URL(route.request().url()).pathname;
    if (!/^\/(index\.html|assets\/[\w.-]+)$/.test(asset)) return route.abort();
    return route.fulfill({path:studio+asset});
  });
  await page.goto('http://studio.test/index.html');
  await page.waitForFunction(() => window.__studio?.ready);
  // Compare in the stool's frame. The shelf is perpendicular to the actor.
  // At the window the approach is offset because the wall runs diagonally.
  for (const [place, who, frames] of [
    ['window', 'chad', [54, 105, 118, 150]],
    ['window', 'jas-cruz', [54, 105, 118, 150]],
    ['patio', 'marcus-bell', [79, 118, 150]],
  ]) {
    await page.evaluate(({place,who,tag}) => {
      const S = window.__studio;
      S.reset({mode:'crowd',who});
      for (let i=0;i<12;i++) S.tick(1/60,false);
      const windowSeat = place === 'window';
      const x = windowSeat ? -0.233 : 0, z = windowSeat ? 0.60 : 0.55;
      const kind = windowSeat ? 'stool' : 'hightop';
      S.cmd({camAt:[x,z+0.18],sit:{id:1, kind, at:place,x,z,y:0.78,face:0,ax:0,az:0}});
      function prop(offset,top,width,depth,height,alt=false) {
        S.prop({x,z:z+offset,y:top,w:width,d:depth,h:height,alt});
      }
      prop(0,0.78,0.38,0.38,0.07);
      prop(0,0.71,0.05,0.05,0.71,true);
      prop(0,0.03,0.38,0.38,0.03,true);
      prop(0.13,0.465,0.40,0.30,0.025,true);
      if (windowSeat) {
        prop(0.45,1.10,2.10,0.30,0.04);
      } else {
        const centre = tag === 'before' ? 0.55 : 0.67;
        const top = tag === 'before' ? 1.01 : 1.06;
        prop(centre,top,0.80,0.80,0.06);
        prop(centre,top - 0.06,0.80,0.80,0.015);
        prop(centre,top - 0.06,0.10,0.10,top - 0.06,true);
      }
    },{place,who,tag});
    let from=0;
    for(const to of frames) {
      const sample = await page.evaluate(({from,to}) => {
        const S=window.__studio;
        for(let i=from;i<to;i++){
          if(i===120) S.cmd({stand:true});
          S.tick(1/60,false);
        }
        S.draw();
        return S.sample();
      },{from,to});
      console.log(place,who,to,JSON.stringify(sample));
      await page.screenshot({path:`${out}/${tag}-${place}-${who}-${to}.png`});
      from=to;
    }
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}

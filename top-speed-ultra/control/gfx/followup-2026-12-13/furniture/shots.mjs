// From the game folder, pass the frozen studio and an output tag.
// Keep the same 60 Hz simulation, body, lights, camera and furniture centres.
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const studio = resolve(process.argv[2]), tag = process.argv[3];
const out = 'tests/out/followup';
assert.ok(['before', 'after', 'stool', 'high-before', 'high-after', 'slat', 'slat-before', 'patio-before', 'patio-after'].includes(tag));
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
  const kinds = tag.startsWith('slat') ? ['bench'] : (tag.startsWith('high-') || tag.startsWith('patio-')) ? ['hightop'] : tag === 'stool' ? ['stool'] : ['stool','bench','lawn'];
  for (const kind of kinds) {
    await page.evaluate(({ kind, tag }) => {
      const S = window.__studio;
      S.reset({mode:'crowd',who:'jas-cruz'});
      for (let i=0;i<12;i++) S.tick(1/60,false);
      const patio = tag.startsWith('patio-'), table = kind === 'hightop', high = table || kind === 'stool', lawn = kind === 'lawn';
      const y = high ? 0.78 : lawn ? 0.38 : 0.47, z = lawn ? 0.90 : patio ? 0.55 : table ? 0.52 : 0.60;
      S.cmd({camAt:[0,z],sit:{id:1,kind,stepOver:kind==='bench',at:high?'bar':lawn?'lawn':'table 1',x:0,z,y,face:0,ax:0,az:0}});
      function prop(offset,top,width,depth,height,alt=false,x=0) {
        S.prop({x,z:z+offset,y:top,w:width,d:depth,h:height,alt});
      }
      if (high) {
        prop(0,y,table&&!patio?0.36:0.38,table&&!patio?0.36:0.38,table&&!patio?0.06:0.07);
        prop(0,y-0.07,0.05,0.05,y-0.07,true);
        prop(0,0.03,0.38,0.38,0.03,true);
        if (tag==='before') prop(0,0.312,0.024,0.32,0.024,true);
        else prop(0.13,0.465,0.40,0.30,0.025,true);
        if (patio) {
          // The patio floor is 15 cm above venue zero.
          prop(0.55,1.01,0.80,0.80,0.06);
          prop(0.55,0.95,0.80,0.80,0.015);
          prop(0.55,0.95,0.10,0.10,0.95,true);
        } else if (table) {
          // Approximate the 84 cm round top with thin strips for the studio.
          for (let n=0;n<24;n++) {
            const x = (n-11.5)*0.035;
            prop(0.68,1.09,0.035,2*Math.sqrt(0.42*0.42-x*x),0.05,false,x);
          }
          prop(0.68,1.04,0.08,0.08,1.04,true);
        } else {
          prop(0.81,1.07,1.3,0.72,0.06);
          prop(0.86,1.01,1.3,0.58,1.01,true);
        }
      } else if (lawn) {
        for (let k=0;k<5;k++) prop(0.25-k*0.12,0.395-k*0.025,0.56,0.09,0.03);
        for (let k=0;k<8;k++) prop(-0.32-k*0.04,0.44+k*0.08,0.54,0.075,0.08);
        for (const x of [-0.34,0.34]) {
          prop(0,0.635,0.12,0.75,0.03,false,x);
          for(const edge of [-0.30,0.30]) prop(edge,0.62,0.05,0.05,0.62,true,x);
        }
      } else {
        prop(0,y,1.5,0.30,0.04);
        prop(0.74,0.773,1.5,tag.endsWith('before')?0.885:0.78,0.045);
        for(const x of [-0.68,0.68]) prop(0,0.43,0.05,0.15,0.43,true,x);
        if (tag==='after'||tag==='slat') prop(0.26,0.18,1.5,0.34,0.18);
      }
    },{kind,tag});
    let from=0;
    for(const to of tag.startsWith('patio') ? [50,54,118] : tag.startsWith('slat') ? [32,44,54,70,118,150] : [32,54,118,150]) {
      const sample = await page.evaluate(({from,to}) => {
        const S=window.__studio;
        for(let i=from;i<to;i++){
          if(i===120) S.cmd({stand:true});
          S.tick(1/60,false);
        }
        S.draw();
        return S.sample();
      },{from,to});
      console.log(kind,to,JSON.stringify(sample));
      await page.screenshot({path:`${out}/${tag}-${kind}-${to}.png`});
      from=to;
    }
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}

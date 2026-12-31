// node tools/motion/phone.mjs tests/out/motion/site
// Check the downloadable viewer itself in phone-sized Chromium, without a
// web server. This does not establish performance on iOS hardware.
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const dir=resolve(process.argv[2]||'tests/out/motion/site');
const browser=await chromium.launch({executablePath:process.env.MOTION_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage({hasTouch:true,isMobile:true,deviceScaleFactor:1,viewport:{width:375,height:667}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('external request '+r.url())});
  page.setDefaultTimeout(240000);
  await page.goto(pathToFileURL(dir+'/index.html').href);
  await page.waitForFunction(()=>window.__studio?.ready);
  await page.locator('#play').tap();
  await page.locator('#who').selectOption('chad');
  await page.locator('#move').selectOption('jog');
  await page.locator('#rate').selectOption('30');
  await page.locator('#speed').selectOption('.25');
  const t=await page.evaluate(()=>window.__studio.sample().t);
  await page.locator('#step').tap();
  const end=await page.evaluate(()=>window.__studio.sample().t);
  assert(Math.abs((end-t)-1/30)<.0002,'Step must advance exactly one tick');
  for(const orientation of ['portrait','landscape']){
    if(orientation==='landscape'){
      await page.setViewportSize({width:667,height:375});
      await page.locator('#bones').tap();
      await page.locator('#marks').tap();
      await page.locator('#angle').selectOption('side');
    }
    await page.evaluate(()=>window.scrollTo(0,0));
    const info=await page.evaluate(()=>{
      const controls=[...document.querySelectorAll('button,select,input,figure')];
      const offscreen=controls.filter(e=>{const r=e.getBoundingClientRect();return r.x<0||r.right>innerWidth+.01}).map(e=>e.id||e.tagName);
      return {offscreen,width:innerWidth,pageWidth:document.documentElement.scrollWidth,people:document.querySelector('#who').length,moves:document.querySelector('#move').length};
    });
    console.log(orientation,info);
    assert.deepEqual(info.offscreen,[]);
    assert(info.people>100&&info.moves>=70&&info.pageWidth===info.width);
    await page.screenshot({path:dir+'/'+orientation+'.png',fullPage:true});
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}

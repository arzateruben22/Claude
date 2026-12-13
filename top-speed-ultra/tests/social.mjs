// node tests/social.mjs [path to frozen top-speed-ultra.html] [before|photo|after]
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const tag = process.argv[3] || 'after', out = 'tests/out/social';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const p = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const errors = [];
  p.setDefaultTimeout(300000);
  p.on('pageerror',e=>errors.push(String(e)));
  await p.addInitScript(()=>localStorage.setItem('tsu.settings',JSON.stringify({quality:'low',style:'standard',qualityChosen:true,v:6,adaptive:false,time:'day',weather:'clear',density:'light',start:'I-405 North'})));
  await p.goto(pathToFileURL(process.argv[2] || 'dist/top-speed-ultra.html').href, {waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
  console.log('Menu');
  const shot = name=>p.screenshot({path:out+'/'+tag+'-'+name+'.png',animations:'disabled'});
  const click = selector=>p.locator(selector).first().evaluate(b=>b.click());
  const download = async (selector, suffix) => {
    const wait = p.waitForEvent('download');
    await click(selector);
    const d = await wait;
    assert.equal(d.suggestedFilename().split('.').pop(),suffix);
    const path = out+'/'+tag+'-'+d.suggestedFilename();
    await d.saveAs(path);
    const data = readFileSync(path);
    if (suffix === 'png') {
      assert.ok(data.length>2000); assert.equal(data.toString('ascii',1,4),'PNG');
      console.log(path,data.readUInt32BE(16),data.readUInt32BE(20),data.length);
    }
    return data;
  };
  const ready = async()=>p.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.loadbar'));
  await p.evaluate(()=>{window.__game.hold(true); document.querySelector('button.go').click()});
  await ready();
  await p.evaluate(()=>{const g=window.__game;g.setPaused(true);g.fastForward(5,{},30);g.car.update(0,1,g.phys,false,g.time,g.path);g.updateCamera(.5);g.draw(1000,0)});
  await p.waitForSelector('.pause-ov'); await shot('pause');
  console.log('Pause',await p.evaluate(()=>[...document.querySelectorAll('.pause-ov button')].map(b=>b.ariaLabel||b.innerText)));
  if(tag!=='before'){
    const camera=()=>p.evaluate(()=>{const g=window.__game;return [g.phys.s,...g.camera.position.toArray(),...g.camera.quaternion.toArray(),g.camera.fov,g.renderer.domElement.style.filter]});
    const before=await camera();
    await click('.photo-launch');
    await p.waitForSelector('.photo-pad');
    await p.evaluate(()=>window.__game.photoFrame().width);
    assert.notDeepEqual(await camera(),before);
    await shot('frame');
    await p.locator('.photo-pad').press('ArrowLeft');
    await click('.photo-mode button:text("Noir")');
    await download('.shutter','png');
    await click('.photo-mode button:text("Back")');
    await p.waitForSelector('.photo-launch');
    assert.deepEqual(await camera(),before);
    assert.equal(await p.evaluate(()=>window.__game.isPaused),true);
  }
  await p.evaluate(()=>window.__game.endDrive());
  await p.waitForSelector('.panel.result'); await shot('result');
  await download('.panel.result button:text("Share run")','png');
  await click('.panel.result button:text("Main menu")');
  async function profile() {
    await p.waitForSelector('.overlay.menu');
    await click('button[aria-label="More"]');await click('.mp-more button:text("Profile")');
    await p.waitForSelector('.panel.profile');
  }
  await profile(); await shot('profile');
  console.log('Profile',await p.evaluate(()=>[...document.querySelectorAll('.panel.profile .seg button')].map(b=>b.textContent)));
  assert.deepEqual(errors,[]);
}finally{await browser.close()}

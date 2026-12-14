// node tests/social.mjs [path to frozen top-speed-ultra.html] [before|photo|after] [--retry]
// node tests/social.mjs [integrated build] --lot    Club shortcut and return only
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const lotOnly = process.argv.includes('--lot');
const args = process.argv.slice(2).filter(s=>!s.startsWith('--'));
const tag = lotOnly ? 'lot' : args[1] || 'after', out = 'tests/out/social';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function check() {
  const p = await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const errors = [];
  p.setDefaultTimeout(300000);
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('websocket',()=>errors.push('Unexpected WebSocket in offline Club'));
  await p.addInitScript(()=>localStorage.setItem('tsu.settings',JSON.stringify({quality:'low',style:'standard',qualityChosen:true,v:6,adaptive:false,time:'day',weather:'clear',density:'light',start:'I-405 North'})));
  await p.goto(pathToFileURL(args[0] || 'dist/top-speed-ultra.html').href, {waitUntil:'domcontentloaded'});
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
  if (lotOnly) {
    const saved = await p.evaluate(()=>{ const g=window.__game; g.hold(true); return [g.settings.start,g.settings.exit]; });
    await profile();
    await click('.club-tab');
    const button = p.locator('.club-lot button');
    await button.waitFor({timeout:15000});
    await button.scrollIntoViewIfNeeded();
    await shot('button');
    const r=await button.boundingBox();
    assert.ok(r && r.width>=44 && r.height>=44 && r.x>=0 && r.x+r.width<=375);
    await button.tap();
    await ready();
    const actual=await p.evaluate(()=>{
      const g=window.__game;
      g.fastForward(.25);
      g.car.update(0,1,g.phys,false,g.time,g.path); g.updateCamera(.5); g.draw(1000,0);
      return {mode:g.mode,x:g.phys.x,z:g.phys.z,city:!!g.city,venue:g.localVenue()?.venue.name,ghost:!!g.ghostRun};
    });
    console.log('Club start',actual);
    await shot('start');
    assert.equal(actual.mode,'free'); assert.ok(actual.city && !actual.ghost);
    assert.equal(actual.venue,'Diamond Boulevard');
    assert.ok(Math.hypot(actual.x+5143,actual.z+8340)<20);
    await p.evaluate(()=>window.__game.setPaused(true));
    await click('.panel.paused button:text("End drive")');
    await click('.panel.result button:text("Main menu")');
    await p.waitForFunction(()=>window.__game.inAttract && document.querySelector('.overlay.menu'));
    const back=await p.evaluate(()=>{ const g=window.__game; return {city:!!g.city, saved:[g.settings.start,g.settings.exit]}; });
    assert.equal(back.city,false); assert.deepEqual(back.saved,saved);
    await shot('menu'); assert.deepEqual(errors,[]);
    console.log('PASS: Club opens Diamond Boulevard, Main menu unloads the district and preserves the saved start',saved);
    return;
  }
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
  await p.evaluate(()=>{
    window.__game.profile.rename('PRIVATE NAME');
    window.__cardText=[];
    const proto=CanvasRenderingContext2D.prototype, draw=proto.fillText;
    proto.fillText=function(...args) {
      if(this.canvas.width===1080)window.__cardText.push(args[0]);
      return draw.apply(this,args);
    };
  });
  await download('.panel.result button:text("Share run")','png');
  if(tag==='after') {
    const words=await p.evaluate(()=>window.__cardText);
    assert.ok(words.includes('Slipstream')&&!words.includes('PRIVATE NAME'));
  }
  await click('.panel.result button:text("Main menu")');
  async function profile() {
    await p.waitForSelector('.overlay.menu');
    await click('button[aria-label="More"]');await click('.mp-more button:text("Profile")');
    await p.waitForSelector('.panel.profile');
  }
  await profile(); await shot('profile');
  console.log('Profile',await p.evaluate(()=>[...document.querySelectorAll('.panel.profile .seg button')].map(b=>b.textContent)));
  if(tag==='after'){
    await click('.club-tab'); await p.waitForSelector('.driver-card');
    await p.locator('.driver-card select').first().selectOption('1');
    await p.locator('.driver-card select').last().selectOption('2');
    await click('.club-colours button:nth-child(4)');
    await p.locator('.driver-card').scrollIntoViewIfNeeded();
    assert.equal(await p.locator('.driver-card h3').textContent(),'[APX] Sunflare');
    assert.equal(await p.locator('.club-roadmap h3').textContent(),'Coming soon');
    const sizing=await p.evaluate(()=>[...document.querySelectorAll('.club button,.club select,.club-tabs button')].map(b=>{
      const r=b.getBoundingClientRect();return [b.ariaLabel||b.innerText.slice(0,14),r.width,r.height,r.left,r.right];
    }));
    console.log('Controls',sizing);
    assert.ok(sizing.every(([,w,h,left,right])=>w>=44&&h>=44&&left>=0&&right<=375));
    await shot('driver');
    const data = await download('.driver-card button:text("Share driver card")','png');
    assert.equal(data.readUInt32BE(16),1080); assert.equal(data.readUInt32BE(20),720);
    const text=await p.evaluate(()=>window.__cardText);
    assert.ok(text.includes('[APX] Sunflare')&&!text.includes('PRIVATE NAME'));
  }
  if (tag==='mile'||tag==='after') {
    const club=async()=>{
      await click('.club-tab');
      await p.waitForSelector('.mile');
      await p.locator('.mile').scrollIntoViewIfNeeded();
    };
    await club(); await shot('mile');
    assert.equal(await p.locator('.mile .club-go').textContent(),'Run the mile');
    await click('.mile .club-go'); await ready();
    const run = await p.evaluate(()=>{
      const g=window.__game;
      const armed=!!g.ghostRun;
      g.traffic.reseed(77); g.traffic.fill(g.view());
      g.fastForward(65,{},38);
      return {armed, stored:localStorage.getItem('tsu.OC-405N-GT-1')?.length, route:g.path.label};
    });
    console.log('Mile',run); assert.ok(run.armed && run.stored>0);
    await p.evaluate(()=>window.__game.endDrive()); await p.waitForSelector('.panel.result');
    await click('.panel.result button:text("Main menu")'); await profile(); await club();
    const data=await download('.mile button:text("Share best")','json');
    const input=p.locator('.mile input[type="file"]');
    await input.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
    await p.waitForFunction(()=>document.querySelector('.mile [role="status"]').innerText.includes('32 KB'));
    await input.setInputFiles({name:'run.json',mimeType:'application/json',buffer:data});
    await p.waitForFunction(()=>document.querySelector('.mile .club-go').innerText.toLowerCase()==='race friend');
    await shot('friend');
    await click('.mile .club-go'); await ready();
    const replay=await p.evaluate(()=>{
      const g=window.__game;
      g.fastForward(8,{},24); g.ghostRun?.frame(g.phys.s,g.phys.d);
      const mesh=g.ghostRun?.car;
      const result={visible:mesh?.visible, triangles:mesh?.geometry.index.count/3};
      g.car.update(0,1,g.phys,false,g.time,g.path);g.updateCamera(.5);g.draw(1000,0);
      return result;
    });
    console.log('Race',replay);assert.ok(replay.visible && replay.triangles>0);await shot('race');
    assert.equal(await p.evaluate(()=>{const g=window.__game;g.resetCar();return g.ghostRun===null}),true);
    if (process.argv.includes('--retry')) {
      const rival=()=>p.evaluate(()=>window.__game.ghostRun?.ghost?.ms);
      const ms=JSON.parse(data.toString())[1];
      await p.evaluate(()=>window.__game.setPaused(true));
      await click('.panel.paused button:text("Restart")'); await ready();
      assert.equal(await rival(),ms);
      await p.evaluate(()=>window.__game.endDrive()); await p.waitForSelector('.panel.result');
      await click('.panel.result button:text("Drive again")'); await ready();
      assert.equal(await rival(),ms);
      await p.evaluate(()=>window.__game.endDrive()); await p.waitForSelector('.panel.result');
      await click('.panel.result button:text("Main menu")');
      await click('button.go'); await ready();
      assert.equal(await p.evaluate(()=>window.__game.ghostRun),null);
      console.log('PASS: restarts retain the selected ghost and Main menu clears the challenge');
    }
  }
  assert.deepEqual(errors,[]);
}
try { await check(); } finally { await browser.close(); }

// Capture the in-game transfer notice at phone size using the real Free Drive HUD.
import { open, close, start } from '../../freeway-pass4/scripts/lib.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
const [game, label='after'] = process.argv.slice(2);
const out='tests/out/followup';
mkdirSync(out,{recursive:true});
try {
  const {page,errors} = await open({game,dpr:1,settings:{quality:'low',style:'standard',density:'light'}});
  await page.setViewportSize({width:375,height:812});
  await page.evaluate(() => {
    localStorage.setItem('tsu.hint.retrotbar','1');
    localStorage.setItem('tsu.hint.radial','1');
  });
  await start(page);
  await page.evaluate(() => {
    const g = window.__game;
    g.hold(true);
    g.setPaused(false);
    g.setCam('cockpit');
    g.resize();
    g.env.set('day','clear',true);
    g.env.flushEnv();
  });
  await page.waitForSelector('.toasts .toast',{state:'detached'});
  // Hold the browser clock while SwiftShader draws so a slow frame doesn't
  // consume the message's entire 1.4 s lifetime before the screenshot.
  const time = Date.now();
  await page.clock.install({time});
  await page.clock.pauseAt(time+5000);
  const heights=[];
  for (const id of [339,1016,124]) {
    const data = await page.evaluate(id=>{
      const g=window.__game;
      g.leaveCity();
      const ramp=g.net.paths[id];
      g.placeCar(ramp,ramp.end-30,0,22);
      const p=g.phys, x=p.x,z=p.z;
      g.enterCity({x,z,h:p.psi},id);
      g.stream(25);
      g.car.update(0,1,p,false,0,g.path);
      g.traffic.render(1,0,g.car.root.position,false);
      g.city.group.updateMatrixWorld(true);
      g.updateCamera(1);
      g.camera.fov=89; g.camera.updateProjectionMatrix();
      g.draw(1000,0);
      g.sendHud();
      return {id,gap:Math.hypot(x-p.x,z-p.z),label:g.path.label,
        x:p.x,z:p.z,camera:g.camera.position.toArray(),fov:g.camera.fov};
    },id);
    await page.clock.runFor(350);
    const toast=page.locator('.toasts .toast.info');
    await toast.waitFor({state:'visible',timeout:10000});
    const box=await toast.boundingBox(), text=await toast.textContent();
    console.log(JSON.stringify({...data,text,box}));
    await page.screenshot({path:out+'/'+label+'-ramp-'+id+'.png',animations:'disabled'});
    assert.equal(await toast.count(),1);
    assert(box.x>=0 && box.x+box.width<=375 && box.y+box.height<812*0.32);
    heights.push(box.height);
    if (id===124) {
      assert.equal(data.gap,0);
      assert.equal(text,'Anaheim · '+data.label);
    } else {
      assert.equal(data.label,'The City Drive South');
      assert(data.gap>500);
      assert.equal(text,label==='before' ? 'Anaheim · '+data.label : 'Anaheim · Map gap skipped');
    }
    await page.clock.runFor(1400);
    assert.equal(await toast.count(),0);
  }
  assert.deepEqual(errors,[]);
  assert(heights.every(h=>h<=30),'Wrapped transfer message heights: '+heights);
} finally { await close(); }

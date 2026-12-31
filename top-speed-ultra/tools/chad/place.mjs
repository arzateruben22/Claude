// Standalone game venues, their own renderer, lights and time controls.
// node tools/chad/place.mjs dist/sportsbar/sportsbar.html [ultra|retro] [quality]
// node tools/chad/place.mjs dist/onfoot/index.html [ultra|retro] [quality]
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import assert from 'node:assert/strict';
const [file='dist/sportsbar/sportsbar.html',tier='ultra',quality=tier==='ultra'?'high':'low']=process.argv.slice(2);
const bar=basename(file)==='sportsbar.html';
assert(['retro','ultra'].includes(tier));
const out=resolve('tests/out/chad/place',bar?'vv':'lot57',tier);
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const began=Date.now();
const note=(...a)=>console.log(Math.round((Date.now()-began)/1000)+'s',...a);
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  page.setDefaultTimeout(900000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));note('Error',String(e).slice(0,140))});
  // Serve only the exact venue build and the original portrait files.
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin!=='http://127.0.0.1')return r.abort();
    if(url.pathname==='/')return r.fulfill({path:resolve(file),contentType:'text/html; charset=utf-8'});
    if(/^\/od-chad\/(portrait|surface|card)(-lite)?\.webp$/.test(url.pathname)){
      note('read',url.pathname);
      return r.fulfill({path:resolve('public'+url.pathname),contentType:'image/webp'});
    }
    return r.abort();
  });
  await page.addInitScript(tier=>{
    window.__realChad=tier;
    const scenes=[];
    const tools=new EventTarget();
    tools.addEventListener('observe',e=>{if(e.detail?.isScene)scenes.push(new WeakRef(e.detail))});
    window.__THREE_DEVTOOLS__=tools;
    window.__actor=()=>{
      const candidates=[],contacts=[];
      for(const ref of scenes)ref.deref()?.traverseVisible(o=>{
        if(o.isInstancedMesh&&o.userData.chadPatches){
          const n=o.userData.chadPatches;
          contacts.push({batch:o.name,crowd:o.count-n,patches:n});
        }
        if(!o.userData?.realChad)return;
        const mats=[];
        o.traverseVisible(m=>{if(m.isMesh)mats.push({name:m.name,tris:m.geometry.index.count/3,fill:!!m.material.userData.filled})});
        candidates.push(mats);
      });
      return {candidates,contacts,loader:window.__chadState,shown:window.__chadShown};
    };
  },tier);
  await page.goto('http://127.0.0.1/?char=chad&pack=test&view=third&day=Sat&hour=13&quality='+quality+'&hint=0');
  note('document ready');
  assert.deepEqual(errors,[]);
  await page.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError,null,{polling:1000});
  assert.equal(await page.evaluate(()=>window.__onfootError||null),null);
  await page.addStyleTag({content:'body > *:not(canvas):not(:has(canvas)) {visibility:hidden!important}'});
  const records=[];
  for(const [name,hour] of [['noon',12],['sunset',16.75],['night',22]]){
    const status=await page.evaluate(([bar,hour])=>{
      const o=window.__onfoot;
      o.camera(null);
      // The first indoor camera crossed the queue at the high tables. Use
      // the venue's open sidewalk pose and keep guests active and visible.
      if(bar&&hour===12)o.pose('storefront');
      o.setClock('Sat',hour);o.view('third');
      // Advance the actor as well as the street after placing the driver.
      if(bar)o.gaitSample({x:0,y:0},96,3);
      else o.sim(1.5);
      const p=o.pos(),a=(p.heading??p.yaw??0)+202*Math.PI/180,y=p.y??0;
      o.camera([p.x-Math.sin(a)*3.25,y+1.35,p.z-Math.cos(a)*3.25,p.x,y+.97,p.z]);
      o.render();
      const first=window.__actor().contacts;
      o.render();
      const light=o.light();
      const joints=bar?o.avatarLegs():null;
      const feet=joints?['footL','footR'].map(k=>joints.j[k][1]-joints.y):[];
      return {hour,chosen:o.cast().avatar,actor:window.__actor(),feet,first,
        light:{alt:light.alt,az:light.az,daylight:light.daylight,city:light.city}};
    },[bar,hour]);
    note(name,JSON.stringify(status));records.push(status);
    writeFileSync(out+'/frames.json',JSON.stringify({quality,tier,records,errors},null,2));
    await page.screenshot({path:out+'/'+name+'.png'});
    assert.equal(status.chosen,'chad');assert.equal(status.actor.loader,'ready');
    assert(status.actor.candidates.some(ms=>ms.length===(tier==='ultra'?4:2)),'The requested driver was absent');
    if(bar)assert(status.feet.every(y=>Math.abs(y-.091)<.012),'Standing foot height');
    if(quality==='low'){
      const contacts=status.actor.contacts;
      assert.deepEqual(contacts,status.first,'Repeated camera duplicated contact patches');
      assert.equal(contacts.length,1,'One active driver contact batch');
      assert.equal(contacts[0].patches,3,'Both shoes and body should be grounded');
    }else assert.deepEqual(status.actor.contacts,[],'Sun map also has a Low contact');
    if(name==='sunset')assert(Math.abs(status.light.alt)<6,'Sun should be near the horizon');
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close()}

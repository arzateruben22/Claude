// Standalone game venues, their own renderer, lights and time controls.
// node tools/chad/place.mjs dist/sportsbar/sportsbar.html [ultra|retro] [quality] [--warm] [--detail]
// node tools/chad/place.mjs dist/onfoot/index.html [ultra|retro] [quality] [--warm] [--detail]
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {resolve,basename} from 'node:path';
import assert from 'node:assert/strict';
const [file='dist/sportsbar/sportsbar.html',tier='ultra',quality=tier==='ultra'?'high':'low']=process.argv.slice(2);
const bar=basename(file)==='sportsbar.html',warm=process.argv.includes('--warm');
assert(['retro','ultra'].includes(tier));
const detail=process.argv.includes('--detail');
const out=resolve(detail?'tests/out/chad/place-detail':'tests/out/chad/place',bar?'vv':'lot57',tier+(warm?'-warm':''));
mkdirSync(out,{recursive:true});
// A loopback origin keeps multi-megabyte texture reads off the browser's
// test protocol. The driver's own preflight, timeout and fallback still run.
const assets=new Map([['/',readFileSync(resolve(file))],['/cache',Buffer.from('<!doctype html><title>Map cache</title>')]]);
for(const name of ['portrait','surface','portrait-lite','surface-lite','card']){
  const path='/od-chad/'+name+'.webp';
  assets.set(path,readFileSync(resolve('public'+path)));
}
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(!assets.has(path)){res.writeHead(404).end();return}
  const image=path.startsWith('/od-chad/');
  if(image)note('read',path);
  // No outside requests. Avoid protocol interception, which disables
  // the HTTP cache and adds a scheduling round trip to every image.
  res.writeHead(200,{'content-type':image?'image/webp':'text/html; charset=utf-8',
    'cache-control':image?'public,max-age=300':'no-store',
    'content-security-policy':"default-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data:"});
  res.end(assets.get(path));
});
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const began=Date.now();
const note=(...a)=>console.log(Math.round((Date.now()-began)/1000)+'s',...a);
try{
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  const page=await context.newPage();
  note(warm?'warm cache':'cold cache');
  page.setDefaultTimeout(900000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));note('Error',String(e).slice(0,140))});
  page.on('console',m=>{
    if(m.type()==='error'&&/shader|webglprogram|gl_invalid/i.test(m.text())){
      errors.push(m.text());note('Renderer error',m.text().slice(0,190));
    }
  });
  if(warm){
    const seed=await context.newPage();
    await seed.goto(origin+'/cache');
    await seed.evaluate(async tier=>{
      const names=['portrait','surface','portrait-lite','surface-lite'];
      window.maps=await Promise.all(names.slice(tier==='ultra'?0:2).map(async name=>{
        const img=new Image();img.crossOrigin='anonymous';img.src='/od-chad/'+name+'.webp';
        await img.decode();return img;
      }));
    },tier);
    note('maps cached');
  }
  await page.addInitScript(tier=>{
    window.__realChad=tier;
    const now=()=>Math.round(performance.now()),state=[],decode=[],long=[];
    let status;
    Object.defineProperty(window,'__chadState',{configurable:true,get:()=>status,
      set:v=>{status=v;state.push([v,now()])}});
    const run=HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode=function(){
      const answer=run.call(this);
      if(this.src.includes('/od-chad/')){
        const record=[this.src.split('/').pop(),now()];
        decode.push(record);
        answer.then(()=>record.push(now()),()=>record.push('failed'));
      }
      return answer;
    };
    if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
      new PerformanceObserver(list=>{for(const e of list.getEntries())if(e.duration>100)
        long.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask'});
    }
    window.__cost=()=>({state,decode,long:long.slice(0,12),images:performance.getEntriesByType('resource')
      .filter(e=>e.name.includes('/od-chad/')).map(e=>[e.name.split('/').pop(),Math.round(e.startTime),
        Math.round(e.responseEnd),e.transferSize])});
    const scenes=[];
    const tools=new EventTarget();
    tools.addEventListener('observe',e=>{if(e.detail?.isScene)scenes.push(new WeakRef(e.detail))});
    window.__THREE_DEVTOOLS__=tools;
    window.__actor=()=>{
      const candidates=[],contacts=[];
      let lampPass=false;
      for(const ref of scenes)ref.deref()?.traverseVisible(o=>{
        if(o.name==='lot-pools'&&o.material?.customProgramCacheKey?.().endsWith('|chad-soles'))lampPass=true;
        if(o.isInstancedMesh&&o.userData.chadPatches){
          const n=o.userData.chadPatches;
          contacts.push({batch:o.name,crowd:o.count-n,patches:n});
        }
        if(!o.userData?.realChad)return;
        const mats=[];
        o.traverseVisible(m=>{if(m.isMesh)mats.push({name:m.name,tris:m.geometry.index.count/3,fill:!!m.material.userData.filled})});
        candidates.push(mats);
      });
      return {candidates,contacts,lampPass,loader:window.__chadState,shown:window.__chadShown};
    };
  },tier);
  await page.goto(origin+'/?char=chad&pack=test&view=third&day=Sat&hour=13&quality='+quality+'&hint=0');
  note('document ready');
  assert.deepEqual(errors,[]);
  await page.waitForFunction(()=>['ready','failed'].includes(window.__chadState),null,{polling:500});
  const cost=await page.evaluate(()=>window.__cost());
  note('loader ms',JSON.stringify(cost));
  writeFileSync(out+'/loading.json',JSON.stringify({quality,tier,warm,cost,errors},null,2));
  assert.equal(await page.evaluate(()=>window.__chadState),'ready','Portrait preflight fell back');
  note('portrait preflight ready');
  await page.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError,null,{polling:1000});
  assert.equal(await page.evaluate(()=>window.__onfootError||null),null);
  await page.addStyleTag({content:'body > *:not(canvas):not(:has(canvas)) {visibility:hidden!important}'});
  const records=[];
  for(const [name,hour] of [['noon',12],['sunset',16.75],['night',22]]){
    const status=await page.evaluate(([bar,hour,detail])=>{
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
      if(detail)o.camera([p.x-Math.sin(a)*.62,y+1.751,p.z-Math.cos(a)*.62,p.x,y+1.731,p.z]);
      else o.camera([p.x-Math.sin(a)*3.25,y+1.35,p.z-Math.cos(a)*3.25,p.x,y+.97,p.z]);
      o.render();
      const first=window.__actor().contacts;
      o.render();
      const light=o.light();
      const joints=bar?o.avatarLegs():null;
      const feet=joints?['footL','footR'].map(k=>joints.j[k][1]-joints.y):[];
      return {hour,chosen:o.cast().avatar,actor:window.__actor(),feet,first,
        light:{alt:light.alt,az:light.az,daylight:light.daylight,city:light.city}};
    },[bar,hour,detail]);
    note(name,JSON.stringify(status));records.push(status);
    writeFileSync(out+'/frames.json',JSON.stringify({quality,tier,warm,cost,records,errors},null,2));
    await page.screenshot({path:out+'/'+name+'.png'});
    assert.equal(status.chosen,'chad');assert.equal(status.actor.loader,'ready');
    assert(status.actor.candidates.some(ms=>ms.length===(tier==='ultra'?4:2)),'The requested driver was absent');
    if(bar)assert(status.feet.every(y=>Math.abs(y-.091)<.012),'Standing foot height');
    if(quality==='low'){
      if(bar&&name==='night')assert(status.actor.lampPass,'Missing foot attenuation in the ground lights');
      const contacts=status.actor.contacts;
      assert.deepEqual(contacts,status.first,'Repeated camera duplicated contact patches');
      assert.equal(contacts.length,1,'One active driver contact batch');
      assert.equal(contacts[0].patches,3,'Both shoes and body should be grounded');
    }else assert.deepEqual(status.actor.contacts,[],'Sun map also has a Low contact');
    if(name==='sunset')assert(Math.abs(status.light.alt)<6,'Sun should be near the horizon');
    assert.deepEqual(errors,[]);
  }
}finally{await browser.close();server.close()}

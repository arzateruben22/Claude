// Uses only the frozen single-file driving game, including its embedded walking modules.
// node tests/venue-world.mjs <frozen-html> <tag> [--rain]
import {venueBrowser} from './venue-browser.mjs';
import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const rain=process.argv.includes('--rain');
const [html,tag]=process.argv.slice(2);
assert(html && existsSync(html) && tag && /^[\w-]+$/.test(tag));
const out=resolve('tests/out/world',tag);
mkdirSync(out,{recursive:true});
const browser=await venueBrowser(),errors=[],records=[];
try {
const page=await browser.newPage({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
page.setDefaultTimeout(1200000);
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
await page.addInitScript((rain)=>{
  let seed=699;
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  localStorage.setItem('tsu.settings',JSON.stringify({v:6,quality:'low',style:'retro',qualityChosen:true,adaptive:false,start:'Anaheim: Harbor Blvd',density:'moderate',time:'day',weather:rain?'rain':'clear'}));
  localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'low',scale:1,target:60,skipped:true,at:'2026-11-24',rounds:[]}));
},rain);
await page.goto(pathToFileURL(resolve(html)).href);
await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
await page.getByRole('radio',{name:/Free Drive/}).click();
await page.getByRole('button',{name:'Start run',exact:true}).click();
await page.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
for(const [id,link,s,lane,x,z,psi] of [
  ['lot57',880,58,1,-5102.95,-8322.8,Math.PI/2],
  ['stoppage',745,152,1,-6609.2,-9354.5,Math.PI+.16],
]){
  console.log(id,'Free Drive');
  const parked=await page.evaluate(async({link,s,lane,x,z,psi})=>{
    const g=window.__game;
    await g.warmIdle();
    g.setCam('hood');g.camBlend=1;g.input.clear();g.traffic.reseed(7);
    g.placeCar(g.city.graph.links[link].path(),s,lane,4);g.stream(300);g.fastForward(1);
    // Replay the same stopped car down the centre of the selected aisle.
    const p=g.phys;
    p.x=x;p.z=z;p.psi=psi;g.city.time=7;g.stream(300);
    if(!g.arriveVenue())throw Error('No parking prompt');
    return {weather:g.env.weather,wet:g.env.wet,x:p.x,z:p.z,face:p.psi+Math.PI,id:g.venue()?.id,traffic:g.traffic.cars.length};
  },{link,s,lane,x,z,psi});
  console.log('parked',parked);
  assert(parked.id===id&&parked.traffic>0);
  const sizes=[[375,812],[1440,810]],views=[];
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    const view=await page.evaluate(async()=>{
      const g=window.__game,c=g.camera,p=g.phys;
      g.resize();g.updateCamera(6);
      const n=g.frames;
      while(g.frames<n+2)await new Promise(requestAnimationFrame);
      const pos=c.position.clone().sub(g.car.root.position);
      const dir=c.getWorldDirection(pos.clone());
      const x=pos.x+p.x,z=pos.z+p.z,y=pos.y;
      return {cam:[x,y,z,x+dir.x*12,y+dir.y*12,z+dir.z*12],img:g.renderer.domElement.toDataURL('image/png'),world:g.city.walkers.handoff?.(g.venue().id)??null};
    });
    console.log(width,view.cam,view.img.length);views.push(view);
  }
  await page.setViewportSize({width:375,height:812});
  await page.locator('.venue-park .getout').click();
  await page.waitForFunction(()=>window.__onfootError || window.__game.venue()?.phase==='foot'&&window.__onfoot?.ready);
  const failure=await page.evaluate(()=>window.__onfootError);
  assert(!failure,failure);
  const foot=await page.evaluate(()=>{
    const o=window.__onfoot,g=window.__game;
    o.hint(false);
    o.freeze(true);
    return {car:o.yourCar(),player:o.pos(),world:o.lotWorld?.()??null,expected:g.city.walkers.handoff?.(g.venue().id)??null};
  });
  const cx=foot.car.stall.x,cz=foot.car.stall.z-.15;
  const error=Math.hypot(cx-parked.x,cz-parked.z);
  console.log(id,'car offset',error,'m','spawn',foot.player,'car',foot.car);
  records.push({parked,foot,error,world:views[0].world});
  for(const [i,[width,height]] of sizes.entries()){
    await page.setViewportSize({width,height});
    const jpg=await page.evaluate(async({img,cam})=>{
      const o=window.__onfoot;o.camera(cam);const n=o.frames;
      o.freeze(false);
      while(o.frames<n+2)await new Promise(requestAnimationFrame);
      o.freeze(true);
      const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
      const w=Math.min(innerWidth,980),h=Math.round(innerHeight*w/innerWidth);
      canvas.width=w*2;canvas.height=h;
      c.drawImage(document.getElementById('view'),w,0,w,h);
      const a=new Image();a.src=img;await a.decode();
      c.drawImage(a,0,0,w,h);
      return canvas.toDataURL('image/jpeg',.8).split(',')[1];
    },{img:views[i].img,cam:views[i].cam});
    const buf=Buffer.from(jpg,'base64');writeFileSync(out+'/'+id+'-'+width+'.jpg',buf);console.log('paired',width,buf.length);
  }
  records.at(-1).last=await page.evaluate(()=>window.__onfoot.lotWorld?.()??null);
  await page.evaluate(async()=>{window.__onfoot.freeze(false);if(!await window.__game.drive())throw Error('Drive failed')});
  await page.waitForFunction(()=>!window.__game.venue());
  records.at(-1).back=await page.evaluate(site=>window.__game.city.walkers.handoff?.(site)??null,id);
  records.at(-1).sky=await page.evaluate(()=>({weather:window.__game.env.weather,wet:window.__game.env.wet}));
  await page.setViewportSize({width:375,height:812});
}
writeFileSync(out+'/checks.json',JSON.stringify(records));
assert.deepEqual(errors,[]);
for(const {parked,foot,error,world,last,back,sky} of records) {
  const id=parked.id;
  const expected=rain?'rain':'clear';
  for(const view of [parked,foot.world,last,sky]){
    assert.equal(view?.weather,expected,id+' changed weather');
    assert(Math.abs(view.wet-parked.wet)<.01 && (rain?view.wet>.8:view.wet===0),id+' changed wetness');
  }
  assert.equal(foot.world.streaks,rain,id+" precipitation mismatch");
  assert(Math.abs(foot.world.hour-12.5)<.02,id+' lost the driving clock');
  assert(error<.002,id+' car displaced '+error);
  assert(world && foot.world && foot.expected && last && back,id+' missing lot handoff');
  const {driver,cars,people,time}=foot.world;
  assert(Math.hypot(driver.x-parked.x,driver.z-parked.z)<.002,id+' model displaced');
  assert(Math.abs(driver.face-parked.face)<1e-6,id+' car rotated');
  assert(Math.hypot(foot.player.x-foot.car.door.x,foot.player.z-foot.car.door.z)<.8,id+' far from door');
  assert.equal(cars.length,id==='lot57'?12:9);
  assert.equal(cars.length,world.cars.length);
  for(const car of world.cars){
    const actual=cars.find(c=>c.id===car.id);
    assert(actual && actual.kind===car.kind && actual.paint===car.paint,car.id+' missing or changed');
    assert(Math.hypot(actual.x-car.x,actual.z-car.z)<.001 && Math.abs(actual.face-car.face)<1e-6,car.id+' displaced');
  }
  const ids=world.people.map(p=>p.id);
  assert(ids.length>=2,id+' needs live visitors');
  for(const frame of [foot.world,last,back])assert.deepEqual(frame.people.map(p=>p.id),ids);
  assert(time>=world.time && last.time>time && back.time>=last.time,id+' clock lost');
  assert.equal(time,foot.expected.time);
  for(const person of people){
    const from=foot.expected.people.find(p=>p.id===person.id);
    assert(from.shirt===person.shirt && from.skin===person.skin,person.id+' appearance changed');
    assert(Math.hypot(from.x-person.x,from.z-person.z)<.001 && Math.abs(from.h-person.h)<1e-6,person.id+' displaced');
  }
  assert(last.people.some((p,i)=>Math.hypot(p.x-people[i].x,p.z-people[i].z)>.01),id+' frozen visitors');
  console.log('PASS',id,'offset',error,'m,',cars.length,'car identities,',people.length,'visitors,',last.time-time,'s tracked');
}
}finally{await browser.close()}

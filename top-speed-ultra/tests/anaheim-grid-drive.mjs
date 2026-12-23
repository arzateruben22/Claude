// Full game required for the ten rendered views. Run npm run build, then node tests/anaheim-grid-drive.mjs [game.html].
// --matrix captures the same roads in Retro Low and Ultra by day and night in one browser.
// --all-lanes adds one approach per through lane in each direction for each named street.
// --cpu runs only the directed graph and 120 Hz physics checks. The separate camera captures use real Free Drive traffic.
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { venueBrowser } from './venue-browser.mjs';

const cpu = process.argv.includes('--cpu');
const matrix = process.argv.includes('--matrix'), allLanes = process.argv.includes('--all-lanes');
assert(!cpu || !matrix,'Use --cpu alone or run the rendered views.');
const game = resolve(process.argv.slice(2).find(a=>!a.startsWith('--')) ?? process.env.GAME_HTML ?? 'dist/top-speed-ultra.html');
if (!cpu) assert.ok(existsSync(game),'Full game required. Run npm run build first.');
const result = await build({
  stdin: { resolveDir:process.cwd(), contents:`
    export {StreetGraph} from './src/game/anaheim/StreetGraph';
    export {Network} from './src/game/world/Network';
    export {CarPhysics} from './src/game/vehicle/Physics';` },
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/}, ({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {StreetGraph, Network, CarPhysics} = await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
const graph = new StreetGraph(undefined,undefined,await Network.load());
const source = JSON.parse(readFileSync('src/data/anaheim/streets-city.json','utf8'));
const names = ['La Palma Avenue','Lincoln Avenue','Ball Road','Katella Avenue','Orangewood Avenue',
  'Euclid Street','Brookhurst Street','Harbor Boulevard','Anaheim Boulevard','State College Boulevard'];
const street = s => (s||'').replace(/^(North|East|South|West) /,'');
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const m = n => +n.toFixed(1);
const failures=[], shots=[], completed=[];
let mappedLinks=0,coveredLinks=0;

// Check the union of both carriageways against the independent city extract.
// A fragment that can be traversed in isolation is not an end-to-end result.
function extents(name,axis,links) {
  const mapped=[], playable=[];
  for (const segment of source.seg) {
    if (street(source.dict.name[segment.n])!==name) continue;
    let coord=0;
    for (let i=axis;i<segment.p.length;i+=2) mapped.push(coord+=segment.p[i]);
  }
  for (const e of links) {
    for (let i=2+axis;i<e.data.length;i+=2) playable.push(e.data[i]);
    for (const reverse of e.twoWay?[false,true]:[false]) {
      const p=e.path(reverse);
      assert.ok(Math.abs(p.edgeR-p.edgeL-3.6*p.lanes)<1e-6,'Unexpected lane width on link '+e.id);
      for (let i=0;i<p.lanes;i++) {
        const d=p.laneCenter(i);
        assert.ok(Math.abs(d-p.edgeL-3.6*(i+.5))<1e-6 && p.laneOf(d)===i,'Bad lane centre on link '+e.id);
      }
    }
  }
  assert(mapped.length && playable.length,'Missing city extract or playable road');
  const from=Math.min(...mapped), to=Math.max(...mapped);
  const lo=Math.min(...playable), hi=Math.max(...playable);
  console.log(name, 'city/graph axis limits (m)',[from/10,to/10],[lo/10,hi/10]);
  if (lo>from+1 || hi<to-1) failures.push(name+' short of city extract by '+Math.max(0,lo-from)/10+' and '+Math.max(0,to-hi)/10+' m');
}

// Only real shared nodes. Include anonymous through segments between the
// divided roads of a junction, e.g. Anaheim Boulevard through Ball Road.
function route(links,axis,direction,viaNames=[]) {
  const viaRoads=graph.links.filter(e=>!e.arrival && !e.departure && viaNames.includes(street(e.label)));
  const nodes=new Set(links.flatMap(e=>[e.from,e.to]));
  const cross=graph.links.filter(e=>!e.label && e.path().len<40 && nodes.has(e.from) && nodes.has(e.to));
  const next=new Map(), forward=[];
  for (const e of [...links,...cross,...viaRoads]) {
    for (const reverse of e.twoWay?[false,true]:[false]) {
      const path=e.path(reverse);
      const src=reverse?e.to:e.from, dst=reverse?e.from:e.to;
      const c=axis===0?path.xs:path.zs, start=direction*c[0], end=direction*c[path.n-1];
      const edge={e,path,reverse,src,dst,start,end};
      if (links.includes(e) && end>start) forward.push(edge);
      if (!next.has(src)) next.set(src,[]);
      next.get(src).push(edge);
    }
  }
  assert(forward.length,'No legal forward links');
  const first=forward.reduce((a,b)=>a.start<b.start?a:b);
  const last=forward.reduce((a,b)=>a.end>b.end?a:b);
  const costs=new Map([[first.src,0]]), via=new Map(), pending=new Set([first.src]);
  while (pending.size) {
    const id=[...pending].reduce((a,b)=>costs.get(a)<costs.get(b)?a:b);
    if (id===last.dst) break;
    pending.delete(id);
    for (const leg of next.get(id)||[]) {
      const d=costs.get(id)+leg.path.len;
      if ((costs.get(leg.dst)??Infinity)<=d) continue;
      costs.set(leg.dst,d); via.set(leg.dst,leg); pending.add(leg.dst);
    }
  }
  assert(via.has(last.dst),'No directed connection '+first.e.id+' to '+last.e.id+' ('+costs.size+'/'+nodes.size+' reachable nodes)');
  const legs=[];
  for (let node=last.dst;node!==first.src;node=via.get(node).src) legs.unshift(via.get(node));
  return legs;
}

// Follow mapped lane centres with the actual car and curb model. Deliberately
// isolate road geometry here. Moving traffic is checked in the camera pass.
// After the initial spawn only throttle, braking and steering are inputs.
function drive(legs) {
  const car=new CarPhysics(), dt=1/120, track=[];
  let distance=0;
  // Keep to the inside of a narrow lane through tight 90° bends, and
  // taper gently as a single carriageway splits into two one-way streets.
  const offset=(path)=>path.lanes===2?1:path.laneCenter(Math.floor(path.lanes/2));
  for (const [j,{path}] of legs.entries()) {
    const start=legs[j-1]?.path.lanes===1, end=legs[j+1]?.path.lanes===1;
    for (let s=0;s<path.len;s++) {
      const lane=offset(path)*Math.min(1,start?s/20:1,end?(path.len-s)/20:1);
      track.push({...path.at(s,lane),station:distance+s,id:path.id,lanes:path.lanes});
    }
    distance+=path.len;
  }
  let path=legs[0].path;
  const last=legs.at(-1).path;
  track.push({...last.at(last.len,offset(last)),station:distance,id:last.id,lanes:last.lanes});
  car.placeAt(path,0,offset(path),11);
  const finish=track.at(-1), fx=Math.sin(finish.h), fz=Math.cos(finish.h);
  let index=0, minSpeed=car.vx, travelled=0;
  for (let tick=0;tick<distance*120/3;tick++) {
    const end=Math.min(track.length-1,index+8);
    for (let i=index+1;i<=end;i++) if (gap(track[i],car)<gap(track[index],car)) index=i;
    const here=track[index];
    const fail=why=>{throw Error(why+' at '+m(here.station)+' m, expected path '+here.id+', got '+path.id+' ('+m(car.x)+', '+m(car.z)+')');};
    if (gap(here,car)>5) fail('Left the lane corridor');
    // Reach the last node within one physics tick. Even a 0.9 m stub at
    // the city line must be driven, not counted as a nearby intersection.
    const left=(finish.x-car.x)*fx+(finish.z-car.z)*fz;
    if (index>=track.length-2 && gap(car,finish)<1 && Math.abs(left)<=car.vx*dt+.01) {
      if (travelled<distance*.98) fail('Short traversal');
      return {route:distance,driven:travelled,ticks:tick,minSpeed};
    }
    // Brake before a right-angle junction, then look closer so we do
    // not cut the corner onto the far sidewalk.
    const turn=Math.cos(track[Math.min(track.length-1,index+23)].h-car.psi)<.77;
    const speed=turn?5:11;
    const wide=Math.max(here.lanes,track[Math.min(track.length-1,index+8)].lanes)>2;
    let aim=index;
    while (aim<track.length-1 && gap(track[aim],car)<(turn?(wide?6:4):11)) aim++;
    const dx=track[aim].x-car.x, dz=track[aim].z-car.z;
    const k=2*(dx*Math.cos(car.psi)-dz*Math.sin(car.psi))/Math.max(1,dx*dx+dz*dz);
    const steer=-Math.atan(2.7*k)/car.maxDelta();
    const controls={steer:Math.max(-1,Math.min(1,steer)),throttle:Math.max(0,Math.min(.65,(speed-car.vx)*.4)),
      brake:Math.max(0,Math.min(.7,(car.vx-speed)*.35)),handbrake:false};
    const x=car.x,z=car.z;
    car.step(dt,controls,path,graph);
    const q=graph.guideReturn(car,path,dt)??graph.locate(car.x,car.z,car.psi,path);
    path=q.path; car.s=q.s; car.d=q.d;
    if (car.grinding || car.impacts.length) fail('Wall contact');
    if (path.source) fail('Unexpected turnaround');
    // A tyre can briefly be on a flared ramp mouth. Fail on actually
    // crossing the ramp seam, with Game.updateDeparture's geometric test.
    const exit=graph.links[(-path.id-1)>>1]?.departure;
    if (exit) {
      const {ramp,station,start,rampStation,rise}=exit, r=ramp.project(car.x,car.z,start+car.s);
      const u=Math.max(0,Math.min(1,(r.s-start)/station));
      car.y=path.height(car.s)+rise*u*u*(3-2*u);
      if (r.s>=rampStation && Math.abs(r.d)<=ramp.edgeR+.6 && car.vx>.5 && Math.cos(car.psi-ramp.heading(rampStation))>=.5)
        fail('Left the street for a freeway');
    }
    const move=Math.hypot(car.x-x,car.z-z);
    if (!(car.vx>3 && move>2*dt && move<16*dt)) fail('Stop or discontinuity');
    minSpeed=Math.min(minSpeed,car.vx);
    travelled+=move;
  }
  throw Error('Never reached last node');
}

// Two Anaheim boundary cuts require detours. Sweep every metre of each
// separate street section and also drive the signed public-road detour.
// Anaheim Boulevard itself is offset one block at La Palma Avenue.
const split=new Map([
  ['Ball Road',{cut:-12500,via:['Magnolia Avenue','Lincoln Avenue','Brookhurst Street']}],
  ['Orangewood Avenue',{cut:-9400,via:['Waverly Drive','Wakefield Avenue','9th Street','Katella Avenue','Harbor Boulevard']}],
]);
for (const [i,name] of names.entries()) {
  const axis=i<5?0:1, links=graph.links.filter(e=>!e.departure && !e.arrival && street(e.label)===name);
  try { extents(name,axis,links); }
  catch (e) { failures.push(name+': '+e.message); continue; }
  mappedLinks+=links.length;
  // The ten arterials have fixed through counts, independent of the
  // carriageway separation. Short one-lane connectors are not through lanes.
  const count=name==='Orangewood Avenue' || name==='Anaheim Boulevard' ? 2 : 3;
  const approaches=links.filter(e=>e.path().len>115 && Math.abs(e.data[1])===count);
  const divided=name==='Harbor Boulevard' || name==='Katella Avenue';
  const spots=approaches.flatMap(e=>(allLanes && e.twoWay ? [false,true] : [false]).map(reverse=>{
    const path=e.path(reverse),lane=Math.floor(path.lanes/2);
    const s=path.len-87, pose=path.at(s,path.laneCenter(lane));
    const end=reverse?e.from:e.to;
    const junction=graph.nodes.get(end)??[];
    const crossing=junction.find(o=>o.label && street(o.label)!==name)?.label;
    const through=junction.some(o=>o!==e && street(o.label)===name && o.path().len>100 && (o.from===end||o.twoWay));
    const direction=axis===0?(Math.sin(pose.h)>0?'E':'W'):(Math.cos(pose.h)>0?'S':'N');
    return {id:e.id,label:e.label,s,lane,pose,crossing,through,lanes:e.lanes,twoWay:e.twoWay,reverse,direction};
  })).filter(o=>!divided || !o.twoWay);
  spots.sort((a,b)=>Number(!!b.crossing)-Number(!!a.crossing) || Number(b.through)-Number(a.through) || b.id-a.id);
  if (!allLanes) shots.push({name,spots});
  else for (const direction of axis===0?['E','W']:['N','S']) {
    for (let i=0;i<count;i++) {
      const laneViews=spots.filter(o=>o.direction===direction).map(o=>{
        const path=graph.links[o.id].path(o.reverse), lane=(o.twoWay?count:0)+i;
        return {...o,lane,pose:path.at(o.s,path.laneCenter(lane))};
      });
      shots.push({name:name+' '+direction+' '+(i+1),spots:laneViews});
    }
  }
  const covered=new Set();
  for (const direction of [1,-1]) {
    const heading=axis===0?(direction===1?'E':'W'):(direction===1?'S':'N');
    const bridge=split.get(name);
    const sections=bridge ? [
      ['west section',links.filter(e=>e.data[2]/10<bridge.cut),[]],
      ['east section',links.filter(e=>e.data[2]/10>bridge.cut),[]],
      ['boundary detour',links,bridge.via],
    ] : [['through',links,name==='Anaheim Boulevard'?['La Palma Avenue']:[]]];
    for (const [part,roads,via] of sections) {
      try {
        const legs=route(roads,axis,direction,via);
        const detour=legs.filter(l=>via.includes(street(l.e.label)));
        const run=drive(legs); completed.push(run);
        for (const leg of legs) covered.add(leg.e);
        const {route:metres,driven,ticks,minSpeed}=run;
        console.log(name,heading,part,legs.length,'links',{route:m(metres),driven:m(driven),ticks,minSpeed:m(minSpeed)},
          'on other streets',m(detour.reduce((sum,l)=>sum+l.path.len,0)),'m');
      } catch (e) { failures.push(name+' '+heading+' '+part+': '+e.message); }
    }
  }
  const missed=links.filter(e=>!covered.has(e));
  coveredLinks+=links.length-missed.length;
  console.log(name,links.length-missed.length,'of',links.length,'named links covered');
  if (missed.length) failures.push(name+' missed links '+missed.map(e=>e.id).join(', '));
}
console.log(coveredLinks,'of',mappedLinks,'named links covered at 3.60 m lane width');
console.log(completed.length, 'completed runs,', completed.reduce((n,r)=>n+r.ticks,0), 'ticks,',
  m(completed.reduce((n,r)=>n+r.driven,0)), 'm travelled,', m(Math.min(...completed.map(r=>r.minSpeed))), 'm/s minimum');

assert.equal(shots.length,allLanes?56:10);
for (const shot of shots) assert(shot.spots.length,'No candidate approach on '+shot.name);
console.log(shots.length,'camera approaches verified');
if (!cpu) await capture();
for(const failure of failures) console.error('FAIL',failure);
assert(!failures.length,failures.length+' incomplete grid checks');
assert.equal(completed.length,28,'Missing grid routes');

// These are independent camera landings after the uninterrupted physics runs.
// Use normal city traffic. Pick an approach with a moving vehicle in the lens,
// without planting, moving or editing vehicles to make the frame.
async function capture() {
  const cases=matrix ? [['low','day'],['low','night'],['ultra','day'],['ultra','night']] : [['low','day']];
  console.log('Capturing',shots.length*cases.length,'390×844 Free Drive views');
  const browser=await venueBrowser(), errors=[];
  const root=resolve(process.env.GRID_OUT || 'tests/out/grid-drive');
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
    page.setDefaultTimeout(900000);
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.on('console',m=>{if (m.type()==='error' && /WebGL|shader/i.test(m.text())) errors.push(m.text());});
    await page.addInitScript(()=>{
      localStorage.setItem('tsu.settings',JSON.stringify({v:9,quality:'low',style:'retro',adaptive:false,qualityChosen:true,
        start:'Anaheim: Harbor Blvd',density:'moderate',time:'day',weather:'clear'}));
      localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'low',scale:1,target:60,skipped:true,rounds:[]}));
    });
    await page.goto(pathToFileURL(game).href);
    await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
    await page.evaluate(async()=>{ const g=window.__game; g.hold(true); await g.warmIdle(); });
    console.log('Starting Free Drive at Harbor Boulevard');
    await page.getByRole('radio',{name:/Free Drive/}).click();
    await page.getByRole('button',{name:'Start run',exact:true}).click();
    await page.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
    await page.evaluate(async()=>{
      const g=window.__game;
      await g.warmIdle();
      g.hold(true); g.setCam('cockpit'); g.camBlend=1;
    });
    console.log('Free Drive ready');
    // Keep the two most expensive operations (launch and switching presets)
    // outside the per-street loop. Change the sky once per time of day.
    const first=new Map();
    for (const [quality,time] of cases) {
      const style=quality==='low'?'retro':'standard';
      const dir=matrix?resolve(root,quality+'-'+time):root;
      mkdirSync(dir,{recursive:true});
      await page.evaluate(async ({quality,time,style})=>{
        const g=window.__game;
        g.updateSettings({...g.settings,quality,style,time,weather:'clear',adaptive:false,qualityChosen:true,density:'moderate'});
        await g.warmIdle();
        g.env.set(time,'clear',true); g.weatherTick(0); g.env.flushEnv();
        g.setCam('cockpit'); g.camBlend=1;
      },{quality,time,style});
      let saved=0;
      for (const {name,spots} of shots) {
        console.log('Looking for traffic on',name,quality,time);
        // Once we have a live car in view, return to that same approach.
        const candidates=first.has(name)?[first.get(name)]:spots;
        const view=await page.evaluate(({spots,quality,time,style})=>{
          const g=window.__game,p=g.phys, eye=g.camera;
          for (const spot of spots) {
            const {id,label,s,lane,pose}=spot;
            g.leaveCity(); g.enterCity(pose);
            const link=g.city.graph.links[id], path=link?.path(spot.reverse);
            if (path?.label!==label || Math.abs(path.len-87-s)>.01 || path.lanes!==spot.lanes ||
                link.twoWay!==spot.twoWay || Math.abs(path.edgeR-path.edgeL-3.6*path.lanes)>1e-6)
              throw Error('Wrong build at '+label);
            g.traffic.reseed(7);
            g.placeCar(path,s,lane,7);
            g.input.clear(); g.input.takeActions();
            g.time=0; g.steps=0; g.acc=0; g.camBlend=1;
            Object.assign(g.input.c,{steer:0,throttle:.15,brake:0,handbrake:false,lookBack:false,lookYaw:0,lookPitch:0});
            g.stream(300);
            for(let i=0;i<144;i++) { g.simulate(1/120); g.time+=1/120; }
            g.stream(300); g.car.update(0,1,p,false,g.time,g.path); g.updateCamera(5); eye.updateProjectionMatrix();
            const t=performance.now();
            g.last=g.lastDrawn=t-100;
            const x=p.x,z=p.z;
            g.frame(t);cancelAnimationFrame(g.raf);g.raf=0;
            const gl=g.renderer.getContext(), order=g.traffic.renderOrder;
            if (gl.isContextLost() || g.cam!=='cockpit' || g.mode!=='free' || !g.inAnaheim || g.isPaused || g.isCovered ||
                g.warming || g.attract || g.settings.quality!==quality || g.settings.style!==style ||
                g.settings.time!==time || (time==='day'?g.env.daylight<.9:g.env.daylight>.1) ||
                g.density!=='moderate' || !g.dev.phone || g.settings.adaptive) throw Error('Inactive or wrong view');
            if (p.grinding || g.path!==path || path.laneOf(p.d)!==lane || p.vx<=1 || Math.hypot(x-p.x,z-p.z)<.1) continue;
            const visible=order.filter(c=>{
              const d=Math.hypot(c.x-p.x,c.z-p.z);
              if (c.v<1 || d<4 || d>95) return false;
              const pos=g.car.root.position.clone();
              pos.x+=c.x-p.x;pos.z+=c.z-p.z;pos.y+=c.y-p.y+1;pos.project(eye);
              return Math.abs(pos.x)<.93 && Math.abs(pos.y)<.85 && Math.abs(pos.z)<1;
            });
            if (!visible.length) continue;
            const canvas=gl.canvas;
            if (canvas.width!==390 || canvas.height!==844) throw Error('Unexpected render size '+canvas.width+'×'+canvas.height);
            return {label,id,lane,reverse:spot.reverse,quality,style,time,light:g.env.daylight,crossing:spot.crossing,travelLanes:link.twoWay?path.lanes/2:path.lanes,
              s:p.s,speed:p.vx,traffic:g.traffic.cars.length,movingInView:visible.length,photo:canvas.toDataURL('image/jpeg',.8)};
          }
        },{spots:candidates,quality,time,style});
        if (!view) { failures.push(quality+' '+time+' '+name+' has no unobstructed traffic view'); continue; }
        if (!first.has(name)) first.set(name,spots.find(o=>o.id===view.id && o.reverse===view.reverse));
        assert(view.traffic>0 && view.movingInView>0);
        const {photo,...details}=view, bytes=Buffer.from(photo.split(',')[1],'base64');
        assert(bytes.length>1000 && bytes.length<400000,'Unexpected JPEG size at '+name);
        const file=name.toLowerCase().replaceAll(' ','-')+'.jpg';
        writeFileSync(resolve(dir,file),bytes);
        console.log('390×844',file,details);
        saved++;
      }
      assert.deepEqual(errors,[]);
      assert.equal(saved,shots.length,quality+' '+time+' missing views: '+failures.join(', '));
    }
  } finally { await browser.close(); }
}

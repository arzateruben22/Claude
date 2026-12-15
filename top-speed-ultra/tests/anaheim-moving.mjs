// node tests/anaheim-moving.mjs <frozen-html> <run> [before-run] [--approach|--hood]
// Drive in actual Free Drive, live moderate traffic. The normal Game.frame runs on a deterministic 100ms clock.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {join, resolve} from 'node:path';
import assert from 'node:assert/strict';
import {gpuMemInit} from './gpu-mem.mjs';
const here=fileURLToPath(new URL('.',import.meta.url));
import { chromium } from 'playwright';
const args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
const [game,tag,base]=process.argv.slice(2).filter(arg => arg !== '--approach' && arg !== '--hood');
const approach=process.argv.includes('--approach'), hood=process.argv.includes('--hood');
assert(!(approach && hood));
const camera=hood?'hood':'cockpit';
const valid = s => /^[-A-Za-z0-9_]+$/.test(s);
assert(game && tag && valid(tag) && (!base || (valid(base) && base!==tag)), 'Expected frozen HTML and distinct run names');
const folder=join(here,'out','r5','lotdrive');
const out=join(folder,tag), errors=[], rows=[];
mkdirSync(out,{recursive:true});
const file=pathToFileURL(resolve(game)).href;
const hash=createHash('sha256').update(readFileSync(game)).digest('hex');
const log=(...args)=>console.log(new Date().toISOString(),...args);
const poses=[375,1440].flatMap(width=>{
  const height=width===375?812:810;
  // Extra matched pair for the frontage, clear of the interior mirror.
  if (hood) return [{name:'awning',id:629,s:5,lane:3,width,height,yaw:-.655}];
  if (approach) return [{name:'dupont',id:630,s:3,lane:1,width,height,yaw:.90},{name:'orangewood',id:629,s:5,lane:3,width,height,yaw:-.85}];
  return [{name:'harbor',id:27,s:227,lane:1,width,height,yaw:0},{name:'diamond',id:880,s:25.45,lane:2,width,height,yaw:-.42},{name:'vinnie',id:745,s:147.45,lane:1,width,height,yaw:-.59}];
});
const browser=await chromium.launch({args}).catch(()=>chromium.launch({args,executablePath:'/opt/pw-browsers/chromium'}));
try{
  log(tag,hash);
  const ctx=await browser.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript(()=>{
    // Make procedural preview/traffic asset selection identical across builds.
    let state=0x6a31;
    Math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    localStorage.setItem('tsu.settings',JSON.stringify({quality:'low',style:'retro',v:6,adaptive:false,qualityChosen:true,start:'Anaheim: Harbor Blvd',density:'moderate',time:'day',weather:'clear',handling:.35}));
    localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'low',scale:1,target:60,skipped:true,at:'2026-11-24',rounds:[]}));
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(900000);
  page.on('pageerror',e=>{errors.push(String(e)); log('pageerror',String(e).slice(0,300))});
  page.on('console',m=>{if(m.type()==='error' && /THREE.WebGLProgram|shader error|GL_INVALID|context lost/i.test(m.text()))errors.push(m.text())});
  await page.goto(file);
  await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
  await page.evaluate(async()=>{ const g=window.__game; g.hold(true); await g.warmIdle(); });
  page.on('load',()=>errors.push('Unexpected reload'));
  await page.getByRole('radio',{name:/Free Drive/}).click();
  await page.getByRole('button',{name:'Start run',exact:true}).click();
  await page.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  log('ready',await page.evaluate(async camera=>{
    const g=window.__game;
    await g.warmIdle();g.hold(true);
    if(!g.inAnaheim||g.mode!=='free'||g.attract)throw Error('Not in Free Drive');
    g.setCam(camera);g.camBlend=1;
    return [g.driving,g.settings.quality,g.settings.density,g.isCovered,g.isPaused];
  },camera));
  for(const quality of hood ? ['high'] : ['low','high','ultra']){
      await page.setViewportSize({width:375,height:812});
      const warm=await page.evaluate(async quality=>{
        const g=window.__game;g.resize();
        g.updateSettings({...g.settings,time:'day',quality,style:quality==='low'?'retro':'standard',adaptive:false,qualityChosen:true,density:'moderate'});
        await g.warmIdle();
        return [g.settings.quality,g.dev.phone,g.warmLog?.views,window.__gpuMem.snap().peak];
      },quality);
      log('preset',...warm);
      for(const spot of poses) {
        const {width,height}=spot;
        if(page.viewportSize().width!==width)await page.setViewportSize({width,height});
        for (const time of ['day','night']){
          const key=[quality,spot.name,width,time].join('-');
          const {image,...row}=await page.evaluate(({id,s,lane,yaw,time,camera})=>{
            const g=window.__game,p=g.phys,r=g.renderer,gl=r.getContext(),c=g.camera;
            g.resize();g.leaveCity();g.enterCity(id===27?{x:-7914,z:-9380,h:0}:[880,629,630].includes(id)?{x:-5137,z:-8322,h:3.066}:{x:-6598,z:-9389,h:.008});
            const city=g.city,path=city.graph.links[id].path();
            g.traffic.reseed(7);
            g.placeCar(path,s,lane,5);
            g.input.clear();g.input.takeActions();
            g.time=0;g.steps=0;g.acc=0;g.camBlend=1;
            g.settings.time=time;g.env.set(time,'clear',true);g.weatherTick(0);g.env.flushEnv();
            g.stream(300);
            // One real second to populate the district and move traffic, then two normal rendered frames.
            for(let step=1;step<=120;step++){g.simulate(1/120);g.time=step/120}
            g.stream(300);
            g.car.update(0,1,p,false,g.time,g.path);
            g.input.lookTarget.yaw=g.input.c.lookYaw=yaw;g.input.idleLook=0;
            c.fov=60;
            g.updateCamera(5);c.updateProjectionMatrix();
            g.last=g.lastDrawn=1000;
            if(g.isCovered||g.isPaused||g.attract||g.cam!==camera||g.warming)throw Error('Inactive game');
            const frames=[],pixel=new Uint8Array(4);
            window.__gpuMem.resetPeak();
            for(let step=1;step<=2;step++){
              const begin=performance.now();
              g.frame(1000+100*step);
              cancelAnimationFrame(g.raf);g.raf=0;
              gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
              const ms=Math.round(performance.now()-begin),info=r.info,order=g.traffic.renderOrder;
              if(gl.isContextLost()||!order.length||!g.traffic.cars.length)throw Error('Context or live traffic missing');
              const gpu=window.__gpuMem.snap();
              // Return world space, independent of floating-origin shifts.
              const cam=[c.position.x-g.car.root.position.x+p.x,c.position.y,c.position.z-g.car.root.position.z+p.z,...c.quaternion.toArray(),c.fov,c.aspect];
              const cars=g.traffic.cars;
              const trafficDigest=cars.reduce((v,a,i)=>v+(i+1)*(a.x+a.z*.7+a.v*.09),0);
              frames.push({pose:[p.s,p.x,p.z,p.psi,p.vx,...cam].map(n=>+n.toFixed(7)),clock:+city.time.toFixed(5),tiles:city.active.size,traffic:cars.length,drawn:order.length,trafficDigest:+trafficDigest.toFixed(5),moving:cars.filter(a=>a.v>1).length,
                calls:info.render.calls,tris:info.render.triangles,perfCalls:g.perfCalls,perfTris:g.perfTris,probeCalls:g.probe.frameCalls,probeTris:g.probe.frameTris,
                geo:info.memory.geometries,tex:info.memory.textures,gpu:gpu.bytes,peak:gpu.peakBytes,buf:gpu.bufferBytes,lost:gpu.lost,ms});
            }
            return {id,s,yaw,lane,path:path.label,time,light:g.env.daylight,quality:g.settings.quality,style:g.settings.style,adaptive:g.settings.adaptive,phone:g.dev.phone,mode:g.mode,cam:g.cam,density:g.density,car:g.driving,width:gl.canvas.width,height:gl.canvas.height,frames,image:gl.canvas.toDataURL('image/jpeg',.8)};
          },{...spot,time,camera});
          const jpg=Buffer.from(image.split(',')[1],'base64');writeFileSync(join(out,key+'.jpg'),jpg);
          rows.push({key,...row});
          writeFileSync(join(out,'metrics.json'),JSON.stringify({hash,rows,errors})+'\n');
          log(key,JSON.stringify(row),jpg.length);
          assert(jpg.length>3000 && jpg.length<400000);
          assert.deepEqual([row.width,row.height,row.quality,row.style,row.adaptive,row.phone,row.mode,row.cam,row.density],[width,height,quality,quality==='low'?'retro':'standard',false,true,'free',camera,'moderate']);
          for(const [i,r] of row.frames.entries()){
            assert(r.traffic>0&&r.drawn>0&&r.moving>0&&r.calls>0&&r.tris>0&&r.gpu>0&&!r.lost&&r.pose[4]>2&&r.tiles===25);
            assert.equal(r.perfCalls,r.calls+r.probeCalls);assert.equal(r.perfTris,r.tris+r.probeTris);
            if(i>0){
              const prev=row.frames[i-1];
              assert(r.clock>prev.clock && r.pose[0]>prev.pose[0]+.2 && Math.hypot(r.pose[5]-prev.pose[5],r.pose[7]-prev.pose[7])>.2);
              assert.notEqual(r.trafficDigest,prev.trafficDigest);
            }
          }
          assert.deepEqual(errors,[]);
        }
      }
  }
  assert.equal(rows.length,hood ? 4 : approach ? 24 : 36);
} finally { await browser.close(); }

if (base) {
  const before=JSON.parse(readFileSync(join(folder,base,'metrics.json'),'utf8'));
  assert.deepEqual(before.errors,[]);
  assert.equal(before.rows.length,rows.length);
  const input=({frames,...r})=>[r,frames.map(({pose,clock,tiles,traffic,drawn,trafficDigest,moving})=>
    [pose,clock,tiles,traffic,drawn,trafficDigest,moving])];
  for(const [i,row] of rows.entries()){
    const prev=before.rows[i];
    assert.deepEqual(input(row),input(prev),'Unmatched camera, traffic or time at '+row.key);
    if(row.quality==='high') for(const [j,f] of row.frames.entries()){
      assert(f.calls<=prev.frames[j].calls && f.perfCalls<=prev.frames[j].perfCalls, 'High draws rose at '+row.key);
    }
  }
  const peak375 = set => Math.max(...set.filter(r=>r.width===375).flatMap(r=>r.frames.map(f=>f.peak)));
  assert(peak375(rows)<=peak375(before.rows),'375 px GPU peak rose');
}
log('PASS',tag,rows.length);

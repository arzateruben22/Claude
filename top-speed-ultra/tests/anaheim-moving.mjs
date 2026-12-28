// node tests/anaheim-moving.mjs <frozen-html> <run> [before-run] [--approach|--hood|--wide]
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
const [game,tag,base]=process.argv.slice(2).filter(arg => arg !== '--approach' && arg !== '--hood' && arg !== '--wide');
const approach=process.argv.includes('--approach'), hood=process.argv.includes('--hood');
const wide=process.argv.includes('--wide');
assert([wide,hood,approach].filter(Boolean).length<=1);
const camera=hood?'hood':'cockpit';
const valid = s => /^[-A-Za-z0-9_]+$/.test(s);
assert(game && tag && valid(tag) && (!base || (valid(base) && base!==tag)), 'Expected frozen HTML and distinct run names');
const folder=join(here,'out','r5','lotdrive');
const out=join(folder,tag), errors=[], rows=[];
mkdirSync(out,{recursive:true});
const file=pathToFileURL(resolve(game)).href;
const hash=createHash('sha256').update(readFileSync(game)).digest('hex');
const log=(...args)=>console.log(new Date().toISOString(),...args);
const poses=wide ? [1440,1920,2560].map(width=>({
  name:'harbor',id:27,s:227,lane:1,width,height:width*9/16,yaw:0
})) : [375,1440].flatMap(width=>{
  const height=width===375?812:810;
  // Extra matched pair for the frontage, clear of the interior mirror.
  if (hood) return [{name:'awning',id:629,s:5,lane:3,width,height,yaw:-.655}];
  if (approach) return [{name:'dupont',id:630,s:3,lane:1,width,height,yaw:.90},{name:'orangewood',id:629,s:5,lane:3,width,height,yaw:-.85}];
  return [{name:'harbor',id:27,s:227,lane:1,width,height,yaw:0},{name:'diamond',id:880,s:25.45,lane:2,width,height,yaw:-.42},{name:'vinnie',id:745,s:147.45,lane:1,width,height,yaw:-.59}];
});
const browser=await chromium.launch({args}).catch(()=>chromium.launch({args,executablePath:'/opt/pw-browsers/chromium'}));
try{
  log(tag,hash);
  const ctx=await browser.newContext({viewport:{width:375,height:812},isMobile:!wide,hasTouch:!wide,deviceScaleFactor:1});
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript(()=>{
    // Make procedural preview/traffic asset selection identical across builds.
    let state=0x6a31;
    Math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    localStorage.setItem('tsu.settings',JSON.stringify({quality:'low',style:'retro',v:6,adaptive:false,qualityChosen:true,start:'Anaheim: Harbor Blvd',density:'moderate',time:'day',weather:'clear',handling:.35}));
    localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'low',scale:1,target:60,skipped:true,at:'2026-11-24',rounds:[]}));
  });
  if (wide) {
    // SwiftShader is CPU work. Include GPU process + workers, exclude competing
    // jobs on the same host. Wall time alone changes with unrelated load.
    const cdp=await browser.newBrowserCDPSession();
    await ctx.exposeFunction('processCPU',async()=>{
      const {processInfo}=await cdp.send('SystemInfo.getProcessInfo');
      return processInfo.reduce((ms,p)=>ms+1000*p.cpuTime,0);
    });
  }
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
  for(const quality of wide ? ['ultra'] : hood ? ['high'] : ['low','high','ultra']){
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
          const {image,...row}=await page.evaluate(async({id,s,lane,yaw,time,camera,wide,first})=>{
            const g=window.__game,p=g.phys,r=g.renderer,gl=r.getContext(),c=g.camera;
            g.resize();g.leaveCity();g.enterCity(id===27?{x:-7914,z:-9380,h:0}:[880,629,630].includes(id)?{x:-5137,z:-8322,h:3.066}:{x:-6598,z:-9389,h:.008});
            const city=g.city,path=city.graph.links[id].path();
            g.traffic.reseed(7);
            g.placeCar(path,s,lane,5);
            g.input.clear();g.input.takeActions();
            // clear() releases buttons but the menu autopilot's most recent
            // steering command survives until the next real input tick. Seed
            // the first simulated second, then coast in every following pose.
            if(first)Object.assign(g.input.c,{throttle:.85,steer:0,brake:0,handbrake:false,analog:false});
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
            g.last=g.lastDrawn=wide ? 900 : 1000;
            if(g.isCovered||g.isPaused||g.attract||g.cam!==camera||g.warming)throw Error('Inactive game');
            if(wide){
              const a=g.govState;
              if(!a.ao || !a.bloom || !g.grade || a.msaa!==0 || !g.temporal || a.shadows!==4096 || a.drawDistance!==2400 || a.scale!==1 || a.on)
                throw Error('Ultra effects reduced '+JSON.stringify(a));
            }
            const frames=[],pixel=new Uint8Array(4);
            window.__gpuMem.resetPeak();
            // Seven measured frames across the two lighting setups, plus a
            // real warm-up in each. Leave reflection scheduling to the game.
            let image;
            const steps=wide ? time==='day'?3:4 : 2;
            for(let step=wide?0:1;step<=steps;step++){
              const cpu=wide ? await window.processCPU() : 0;
              const begin=performance.now();
              g.frame(1000+100*step);
              cancelAnimationFrame(g.raf);g.raf=0;
              gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
              const ms=Math.round(performance.now()-begin),info=r.info,order=g.traffic.renderOrder;
              if(gl.isContextLost()||!order.length||!g.traffic.cars.length)throw Error('Context or live traffic missing');
              // Start the CDP sample, then read the drawing buffer in this task,
              // before Chromium clears the non-preserving WebGL canvas.
              const end=wide && window.processCPU();
              if(step===steps){
                const canvas=gl.canvas;
                let proof=canvas;
                if(wide && canvas.width>1440){
                  // Only the JPEG uses this smaller canvas. All measurements above are native.
                  proof=document.createElement('canvas');proof.width=1440;proof.height=810;
                  proof.getContext('2d').drawImage(canvas,0,0,1440,810);
                }
                image=proof.toDataURL('image/jpeg',.8);
              }
              const cpuMs=wide ? Math.round((await end)-cpu) : undefined;
              if(step===0)continue;
              const gpu=window.__gpuMem.snap();
              // Return world space, independent of floating-origin shifts.
              const cam=[c.position.x-g.car.root.position.x+p.x,c.position.y,c.position.z-g.car.root.position.z+p.z,...c.quaternion.toArray(),c.fov,c.aspect];
              const cars=g.traffic.cars;
              const trafficDigest=cars.reduce((v,a,i)=>v+(i+1)*(a.x+a.z*.7+a.v*.09),0);
              frames.push({pose:[p.s,p.x,p.z,p.psi,p.vx,...cam].map(n=>+n.toFixed(7)),clock:+city.time.toFixed(5),tiles:city.active.size,traffic:cars.length,drawn:order.length,trafficDigest:+trafficDigest.toFixed(5),moving:cars.filter(a=>a.v>1).length,
                calls:info.render.calls,tris:info.render.triangles,perfCalls:g.perfCalls,perfTris:g.perfTris,probeCalls:g.probe.frameCalls,probeTris:g.probe.frameTris,
                geo:info.memory.geometries,tex:info.memory.textures,gpu:gpu.bytes,peak:gpu.peakBytes,buf:gpu.bufferBytes,lost:gpu.lost,ms,cpuMs});
            }
            return {id,s,yaw,lane,path:path.label,time,light:g.env.daylight,quality:g.settings.quality,style:g.settings.style,adaptive:g.settings.adaptive,phone:g.dev.phone,mode:g.mode,cam:g.cam,density:g.density,car:g.driving,width:gl.canvas.width,height:gl.canvas.height,frames,image};
          },{...spot,time,camera,wide,first:rows.length===0});
          const jpg=Buffer.from(image.split(',')[1],'base64');writeFileSync(join(out,key+'.jpg'),jpg);
          if(wide && base){
            const prev=readFileSync(join(folder,base,key+'.jpg')).toString('base64');
            const error=await page.evaluate(async imgs=>{
              const [a,b]=await Promise.all(imgs.map(async url=>{
                const im=new Image();im.src=url;await im.decode();
                const canvas=document.createElement('canvas');canvas.width=im.width;canvas.height=im.height;
                const ctx=canvas.getContext('2d');ctx.drawImage(im,0,0);
                return ctx.getImageData(0,0,canvas.width,canvas.height).data;
              }));
              if(a.length!==b.length)throw Error('Proof sizes differ');
              let sum=0;
              for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);
              return sum/(a.length*.75);
            },['data:image/jpeg;base64,'+prev,image]);
            log(key,'mean absolute RGB error / 255',error);
            assert(error<2,'Changed Ultra appearance at '+key);
          }
          rows.push({key,...row});
          writeFileSync(join(out,'metrics.json'),JSON.stringify({hash,rows,errors})+'\n');
          log(key,JSON.stringify(row),jpg.length);
          assert(jpg.length>3000 && jpg.length<400000);
          assert.deepEqual([row.width,row.height,row.quality,row.style,row.adaptive,row.phone,row.mode,row.cam,row.density],[width,height,quality,quality==='low'?'retro':'standard',false,!wide,'free',camera,'moderate']);
          for(const [i,r] of row.frames.entries()){
            if(wide)assert(r.cpuMs>0 && r.ms>0 && r.probeCalls>0);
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
  assert.equal(rows.length,wide ? 6 : hood ? 4 : approach ? 24 : 36);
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
  if(wide) {
    for(const width of [1440,1920,2560]){
      const metrics=set=>{
        const frames=set.filter(r=>r.width===width).flatMap(r=>r.frames);
        const avg=k=>Math.round(frames.reduce((v,r)=>v+r[k],0)/frames.length);
        return {wall:avg('ms'),cpu:avg('cpuMs'),calls:avg('perfCalls'),tris:avg('perfTris'),peak:Math.max(...frames.map(f=>f.peak))};
      };
      const a=metrics(before.rows),b=metrics(rows);
      log('wide',width,a,b);
      assert(b.peak<a.peak && b.calls<a.calls && b.tris<a.tris,'Expected cheaper rendering at '+width);
    }
  } else assert(peak375(rows)<=peak375(before.rows),'375 px GPU peak rose');
}
log('PASS',tag,rows.length);

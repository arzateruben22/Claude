// Run from top-speed-ultra after npm run build. node tools/city-v2/camera.mjs --set=before
// Optional --game=<file> --match='^harbor-0[1-4]' --frames=3 --redo. Does not open the shipping build.
import {probeHealth} from './probe-health.mjs';
import {openBrowser,launch} from './boot.mjs';
import {mkdirSync,writeFileSync,existsSync,readFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {stations,lights,sizes} from './points.mjs';
const option=(key,def)=>process.argv.find(a=>a.startsWith('--'+key+'='))?.slice(key.length+3)??def;
const set=option('set','trial'), match=new RegExp(option('match','.*')), frames=Number(option('frames','2'));
const selected=option('list',''),auditProbe=process.argv.includes('--probe-log');
if(auditProbe && ['before','after','parked','aligned'].includes(set))throw Error('Use a diagnostic folder for probe reads');
const requested=selected?new Set(JSON.parse(readFileSync(selected,'utf8'))):null;
const out=resolve('tests/out/city-v2',set), game=resolve(option('game','dist/top-speed-ultra.html'));
const file=readFileSync(game), gameBytes=file.length, gzipBytes=gzipSync(file).length, hash=createHash('sha256').update(file).digest('hex');
mkdirSync(out,{recursive:true});
const log=(...a)=>console.log(new Date().toISOString(),...a);
const browser=await openBrowser();
const errors=[];
function pose({v,time,weather,quality,frames}){
  const g=window.__game,p=g.phys,gl=g.renderer.getContext(),link=g.city.graph.links[v.id],path=link.path(v.reverse);
  if(link.closed||(!link.twoWay&&v.reverse)||v.s>path.len)throw Error('Invalid station '+v.point);
  const lane=v.lane??(path.lanes-1);
  if(lane>=path.lanes||lane<(link.twoWay?path.lanes/2:0))throw Error('Wrong lane '+v.point);
  g.hold(true);g.traffic.reseed(7);g.placeCar(path,v.s,lane,0);
  // clear() releases the keys. The menu autopilot can leave the eased
  // pedal pressed for the first three samples of a new browser context.
  // Let the real input integrator settle before simulating the parked car.
  g.input.clear();g.input.takeActions();
  g.input.town=true;
  for(let k=0;k<24;k++)g.input.update(1/60,0);
  if (g.input.c.throttle || g.input.c.brake || g.input.c.steer) throw Error('Input still active at '+v.point);
  const reference=path.at(v.s,path.laneCenter(lane)), bx=reference.x,bz=reference.z,bh=reference.h;
  g.time=0;g.steps=0;g.acc=0;
  if(g.settings.time!==time||g.settings.weather!==weather){
    g.settings.time=time;g.settings.weather=weather;g.env.set(time,weather,true);
    g.weatherTick(0);if(weather==='rain')for(let i=0;i<40;i++)g.weatherTick(.5);
    g.env.flushEnv();
  }
  g.stream(400);
  for(let k=1;k<=60;k++){g.simulate(1/120);g.time=k/120}
  g.stream(400);
  g.setCam(v.cam,true);g.camBlend=1;g.camCut=true;
  g.car.update(0,1,p,false,g.time,g.path);
  g.input.lookTarget.yaw=g.input.c.lookYaw=-v.right;g.input.idleLook=0;
  g.chaseFwd.set(Math.sin(p.psi),0,Math.cos(p.psi));
  g.updateCamera(5);
  g.camera.updateProjectionMatrix();
  // Rendering takes three 60 Hz frames per stop by default. Without the
  // game's own navigation refresh the 10 Hz HUD can show the last road.
  g.navNow();
  const ms=[],px=new Uint8Array(4);
  g.last=g.lastDrawn=performance.now();
  window.__gpuMem.resetPeak();
  for(let i=0;i<=frames;i++){
    const t=performance.now();
    g.frame(g.last+1000/60);cancelAnimationFrame(g.raf);g.raf=0;
    // Complete the GPU work before taking this frame's time.
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
    if(i)ms.push(performance.now()-t);
  }
  const r=g.renderer,info=r.info,gpu=window.__gpuMem.snap();
  if(!g.inAnaheim||g.cam!==v.cam||g.path!==path||g.settings.quality!==(quality==='ultra'?'ultra':'low')||
    g.mode!=='free'||g.isPaused||g.isCovered||g.warming||g.attract||!g.dev.phone||g.settings.adaptive||
    !g.perfCalls||gl.isContextLost()||gpu.lost||devicePixelRatio!==3)throw Error('Invalid frame '+v.point+JSON.stringify([g.inAnaheim,g.cam,g.path?.id,path.id,g.settings.quality,g.mode,g.isPaused,g.isCovered,g.warming,g.attract,g.dev.phone,g.perfCalls,g.settings.adaptive,gpu.lost]));
  if (Math.abs(p.x-bx)>.01 || Math.abs(p.z-bz)>.01 || Math.abs(p.psi-bh)>.001)
    throw Error('Moved off station '+v.point+' '+JSON.stringify([p.x-bx,p.z-bz,p.psi-bh,p.vx]));
  const name=path.label==='Lot 57'?'Diamond Boulevard':path.label;
  const road=path.main?name:name?'To '+name:'Ramp';
  const hudRoad=document.querySelector('.hud-roadname')?.getAttribute('aria-label');
  if(hudRoad && hudRoad!==road) throw Error('Stale road at '+v.point+': '+hudRoad+' vs '+road);
  return {hudRoad,speed:p.vx,x:p.x,z:p.z,heading:p.psi,path:path.label,lane,cam:g.cam,lookYaw:g.input.c.lookYaw,
    quality,actualQuality:g.settings.quality,style:g.settings.style,time,weather,wet:g.env.wet,daylight:g.env.daylight,
    calls:g.perfCalls,tris:g.perfTris,textures:info.memory.textures,programs:info.programs.length,
    geometries:info.memory.geometries,tiles:g.city.tiles.size,heapBytes:performance.memory.usedJSHeapSize,gpu,
    frameMs:ms.reduce((a,b)=>a+b)/ms.length,ms,canvas:[r.domElement.width,r.domElement.height],dpr:devicePixelRatio};
}
try {
  for(const [shape,[width,height]] of Object.entries(sizes))for(const quality of ['ultra','retro']){
    const todo=[];
    for(const [lighting,[time,weather]] of Object.entries(lights))for(const v of stations){
      const name=[v.point,lighting,quality,shape].join('-');
      if(!match.test(name)||(requested&&!requested.has(name)))continue;
      if(!process.argv.includes('--redo')&&existsSync(out+'/'+name+'.json')&&existsSync(out+'/'+name+'.png')){
        const prior=JSON.parse(readFileSync(out+'/'+name+'.json','utf8'));
        if(hash!==prior.hash)throw Error('Different game at '+name+'; select new set');
        continue;
      }
      todo.push({name,v,time,weather,lighting,quality,frames});
    }
    if(!todo.length)continue;
    log(set,shape,quality,todo.length);
    const {page,ctx}=await launch(browser,game,{width,height},quality,errors,log);
    for(const job of todo){
      const {name,v,lighting}=job;
      const row=await page.evaluate(pose,job);
      const png=await page.screenshot({type:'png',timeout:240000});
      if(png.readUInt32BE(16)!==width*3||png.readUInt32BE(20)!==height*3||errors.length)throw Error('Bad capture '+name);
      writeFileSync(out+'/'+name+'.png',png);
      if(auditProbe){
        row.probe=await page.evaluate(probeHealth);
        log(name,'probe',JSON.stringify(row.probe));
      }
      writeFileSync(out+'/'+name+'.tmp',JSON.stringify({name,...v,...row,shape,lighting,gameBytes,gzipBytes,hash},null,1)+'\n');
      renameSync(out+'/'+name+'.tmp',out+'/'+name+'.json');
      log(name,row.calls,row.tris,row.gpu.total,row.frameMs.toFixed(1),row.style);
    }
    await ctx.close();
  }
}finally{await browser.close()}

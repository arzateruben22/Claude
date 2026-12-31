// Run from top-speed-ultra after npm run build. node tools/city-v2/camera.mjs --set=before
// Optional --game=<file> --match='^harbor-0[1-4]' --frames=3 --redo. Does not open the shipping build.
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,existsSync,readFileSync,renameSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {gpuMemInit} from '../../tests/gpu-mem.mjs';
import {stations,lights,sizes} from './points.mjs';
const option=(key,def)=>process.argv.find(a=>a.startsWith('--'+key+'='))?.slice(key.length+3)??def;
const set=option('set','trial'), match=new RegExp(option('match','.*')), frames=Number(option('frames','2'));
const out=resolve('tests/out/city-v2',set), game=resolve(option('game','dist/top-speed-ultra.html'));
const file=readFileSync(game), gameBytes=file.length, gzipBytes=gzipSync(file).length, hash=createHash('sha256').update(file).digest('hex');
mkdirSync(out,{recursive:true});
const log=(...a)=>console.log(new Date().toISOString(),...a);
const browser=await chromium.launch({executablePath:process.env.CITY_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-precise-memory-info','--disable-gpu-watchdog']});
const errors=[];
async function launch(viewport,quality) {
  const ctx=await browser.newContext({viewport,deviceScaleFactor:3,hasTouch:true,isMobile:true});
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript(()=>{
    globalThis.__allStreets=true;
    let seed=0x6a31;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    localStorage.setItem('tsu.settings',JSON.stringify({v:9,quality:'low',style:'retro',adaptive:false,qualityChosen:true,
      start:'Anaheim: Harbor Blvd',density:'moderate',time:'day',weather:'clear'}));
    localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'low',scale:1,target:60,skipped:true,rounds:[]}));
  });
  const page=await ctx.newPage();page.setDefaultTimeout(600000);
  function error(e){errors.push(String(e));log('ERROR',String(e).slice(0,500))}
  page.on('pageerror',error);page.on('console',m=>{if(m.type()==='error'&&/WebGL|shader|context lost/i.test(m.text()))error(m.text())});
  await page.goto(pathToFileURL(game).href+'?device=phone');
  await page.waitForFunction(()=>window.__game?.net&&document.querySelector('.overlay.menu')&&!document.querySelector('.overlay.loading-screen'));
  await page.evaluate(async()=>{const g=window.__game;g.hold(true);await g.warmIdle()});
  log('menu',quality);
  log('starting Free Drive',viewport);
  await page.getByRole('radio',{name:/Free Drive/}).click();
  await page.getByRole('button',{name:'Start run',exact:true}).click();
  await page.waitForFunction(()=>!window.__game.inAttract&&!document.querySelector('.overlay.menu,.loadbar'));
  log('warming',quality);
  log('drive',await page.evaluate(async q=>{
    const g=window.__game;await g.warmIdle();g.hold(true);
    const ultra=q==='ultra';
    g.updateSettings({...g.settings,quality:ultra?'ultra':'low',style:ultra?'standard':'retro',
      look:ultra?'hd':'retro',adaptive:false,qualityChosen:true,density:'moderate'});
    await g.warmIdle();g.hold(true);
    if(!g.city)g.enterCity({x:-7871,z:-8380,h:Math.PI});
    const gl=g.renderer.getContext(), ext=gl.getExtension('WEBGL_debug_renderer_info');
    return [g.settings.quality,g.settings.style,g.dev.phone,g.city.graph.links[13].closed,ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)];
  },quality));
  return {ctx,page};
}
function pose({v,time,weather,quality,frames}){
  const g=window.__game,p=g.phys,gl=g.renderer.getContext(),link=g.city.graph.links[v.id],path=link.path(v.reverse);
  if(link.closed||(!link.twoWay&&v.reverse)||v.s>path.len)throw Error('Invalid station '+v.point);
  const lane=v.lane??(path.lanes-1);
  if(lane>=path.lanes||lane<(link.twoWay?path.lanes/2:0))throw Error('Wrong lane '+v.point);
  g.hold(true);g.traffic.reseed(7);g.placeCar(path,v.s,lane,0);
  g.input.clear();g.input.takeActions();g.time=0;g.steps=0;g.acc=0;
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
  return {x:p.x,z:p.z,heading:p.psi,path:path.label,lane,cam:g.cam,lookYaw:g.input.c.lookYaw,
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
      if(!match.test(name))continue;
      if(!process.argv.includes('--redo')&&existsSync(out+'/'+name+'.json')&&existsSync(out+'/'+name+'.png')){
        const prior=JSON.parse(readFileSync(out+'/'+name+'.json','utf8'));
        if(hash!==prior.hash)throw Error('Different game at '+name+'; select new set');
        continue;
      }
      todo.push({name,v,time,weather,lighting,quality,frames});
    }
    if(!todo.length)continue;
    log(set,shape,quality,todo.length);
    const {page,ctx}=await launch({width,height},quality);
    for(const job of todo){
      const {name,v,lighting}=job;
      const row=await page.evaluate(pose,job);
      const png=await page.screenshot({type:'png',timeout:240000});
      if(png.readUInt32BE(16)!==width*3||png.readUInt32BE(20)!==height*3||errors.length)throw Error('Bad capture '+name);
      writeFileSync(out+'/'+name+'.png',png);
      writeFileSync(out+'/'+name+'.tmp',JSON.stringify({name,...v,...row,shape,lighting,gameBytes,gzipBytes,hash},null,1)+'\n');
      renameSync(out+'/'+name+'.tmp',out+'/'+name+'.json');
      log(name,row.calls,row.tris,row.gpu.total,row.frameMs.toFixed(1),row.style);
    }
    await ctx.close();
  }
}finally{await browser.close()}

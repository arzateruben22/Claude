// npm run build, then node tests/wide-streets-views.mjs dist/top-speed-ultra.html tests/out/wide [pilot]
// Live Free Drive with seeded moderate traffic, as in anaheim-grid-drive. Save the actual moving frame.
import { venueBrowser } from './venue-browser.mjs';
import { gpuMemInit } from './gpu-mem.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const [, ,file,dir,run='full']=process.argv;
const pilot=run==='pilot';
const spots=pilot ? [['dupont',630,18,true]] : [
  ['dupont',630,18,true],['orangewood',623,150,true],['college',641,32,false],
  ['claudina',744,108,false],['katella',736,40,false],['anaheim',728,124,true],
];
const browser=await venueBrowser(), errors=[];
try {
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
  page.setDefaultTimeout(900000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.addInitScript(gpuMemInit);
  await page.addInitScript(()=>{
    localStorage.setItem('tsu.settings',JSON.stringify({v:9,quality:'low',style:'retro',adaptive:false,qualityChosen:true,
      start:'Anaheim: Harbor Blvd',density:'moderate',time:'day',weather:'clear'}));
    localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'low',scale:1,target:60,skipped:true,rounds:[]}));
  });
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
  await page.evaluate(async()=>{const g=window.__game;g.hold(true);await g.warmIdle();});
  await page.getByRole('radio',{name:/Free Drive/}).click();
  await page.getByRole('button',{name:'Start run',exact:true}).click();
  await page.waitForFunction(()=>!window.__game.inAttract&&!document.querySelector('.overlay.menu,.loadbar'));
  await page.evaluate(async()=>{const g=window.__game;await g.warmIdle();g.hold(true);});
  mkdirSync(dir,{recursive:true});
  for(const quality of pilot?['low']:['low','ultra']) for(const time of pilot?['day']:['day','night']) {
    const style=quality==='low'?'retro':'standard';
    await page.evaluate(async({quality,time,style})=>{
      const g=window.__game;
      g.updateSettings({...g.settings,quality,style,time,weather:'clear',adaptive:false,qualityChosen:true,density:'moderate'});
      await g.warmIdle();g.env.set(time,'clear',true);g.weatherTick(0);g.env.flushEnv();
    },{quality,style,time});
    for(const [name,id,s,reverse] of spots) for(const mode of pilot?['cockpit','above']:['cockpit','chase']){
      const {photo,...metrics}=await page.evaluate(({id,s,reverse,mode,quality,style,time})=>{
        const g=window.__game,p=g.phys,eye=g.camera,cam=mode==='above'?'chase':mode;
        const prior=g.city.graph.links[id], rev=reverse && prior.twoWay;
        const path0=prior.path(rev),lane=prior.twoWay?path0.lanes/2:1;
        const pose=path0.at(s,path0.laneCenter(lane));
        g.leaveCity();g.enterCity(pose);
        const path=g.city.graph.links[id].path(rev);
        g.traffic.reseed(7);g.placeCar(path,s,lane,8);g.setCam(cam,true);g.camBlend=1;g.glideFrom=null;
        g.input.clear();g.input.takeActions();g.time=0;g.steps=0;g.acc=0;
        Object.assign(g.input.c,{steer:0,throttle:.15,brake:0,handbrake:false,lookBack:false,lookYaw:0,lookPitch:0});
        g.stream(300);
        for(let i=0;i<60;i++){g.simulate(1/120);g.time+=1/120;}
        g.stream(300);g.car.update(0,1,p,false,g.time,g.path);
        const update=g.updateCamera;
        if(mode==='above')g.updateCamera=()=>{
          const root=g.car.root.position,dx=Math.sin(p.psi),dz=Math.cos(p.psi);
          eye.up.set(dx,0,dz);eye.position.set(root.x+12*dx,root.y+62,root.z+12*dz);
          eye.lookAt(eye.position.x,root.y,eye.position.z);eye.updateMatrixWorld();
        };
        g.updateCamera(5);eye.updateProjectionMatrix();
        const t=performance.now();g.last=g.lastDrawn=t-100;const x=p.x,z=p.z;
        g.frame(t);cancelAnimationFrame(g.raf);g.raf=0;g.updateCamera=update;eye.up.set(0,1,0);
        const gl=g.renderer.getContext(),m=window.__gpuMem.snap(),r=g.renderer.info.render;
        if(gl.isContextLost()||g.cam!==cam||g.mode!=='free'||!g.inAnaheim||g.isPaused||g.isCovered||
          g.warming||g.attract||g.settings.quality!==quality||g.settings.style!==style||
          g.settings.time!==time||(time==='day'?g.env.daylight<.9:g.env.daylight>.1)||
          g.density!=='moderate'||!g.dev.phone||g.settings.adaptive||p.grinding||Math.hypot(x-p.x,z-p.z)<.1||
          !g.traffic.cars.length||gl.canvas.width!==390||gl.canvas.height!==844)throw Error('Inactive view on '+id+' '+mode);
        return {id,s,mode,quality,time,lanes:path.lanes,traffic:g.traffic.cars.length,calls:r.calls,tris:r.triangles,
          tex:m.tex,peak:m.peak,x:p.x,z:p.z,photo:gl.canvas.toDataURL('image/jpeg',.8)};
      },{id,s,reverse,mode,quality,style,time});
      const key=[name,quality,time,mode].join('-');
      const bytes=Buffer.from(photo.split(',')[1],'base64');
      assert(bytes.length>1000);
      writeFileSync(resolve(dir,key+'.jpg'),bytes);
      console.log(key,JSON.stringify(metrics));
    }
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}

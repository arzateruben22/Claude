// Free Drive at fixed speed. Each leg has a single initial placement. Steering
// follows the actual directed spline. No pose writes while a run is in motion.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {launch,openBrowser} from './boot.mjs';

export const routes=[
  {name:'harbor-north',id:13,back:false},
  {name:'harbor-south',id:11,back:false},
  {name:'diamond-north',id:630,back:true},
  {name:'diamond-south',id:630,back:false},
];
export const option=(key,def)=>process.argv.find(a=>a.startsWith('--'+key+'='))?.slice(key.length+3)??def;
export function save(name,result) {
  const folder=resolve('tests/out/city-v2',option('out','runs'));
  mkdirSync(folder,{recursive:true});
  writeFileSync(folder+'/'+name+'.json',JSON.stringify(result,null,2)+'\n');
}
export async function run(fn) {
  const game=resolve(option('game','dist/top-speed-ultra.html')),quality=option('tier','ultra');
  assert(['retro','ultra'].includes(quality));
  const errors=[],browser=await openBrowser();
  try {
    const {page}=await launch(browser,game,{width:852,height:393},quality,errors);
    page.on('crash',()=>errors.push('Browser crash'));
    await fn(page,errors,quality);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}

// Standalone function transferred into the game context.
export function traverse({route,mph,quality}) {
  const g=window.__game,p=g.phys,r=g.renderer,gl=r.getContext();
  const link=g.city.graph.links[route.id],road=link.path(route.back);
  if(link.closed||route.back&&!link.twoWay)throw Error('Bad route: '+route.name);
  const speed=mph*.44704, lane=road.lanes-1, offset=road.laneCenter(lane);
  const failures=new Set(), fail=reason=>failures.add(reason);
  const px=new Uint8Array(4),frameMs=[],dt=1/120,step=4;
  const checkTile=(x,z)=>{
    const id=Math.floor(x/160)+1000*Math.floor(z/160);
    const m=g.city.tiles.get(id);
    if(!m||!m.parent||!m.geometry.index?.count)fail('missing tile '+id);
  };
  g.hold(true);g.traffic.reseed(7);g.placeCar(road,5,lane,speed);
  g.input.clear();g.input.takeActions();
  g.setCam('cockpit',true);g.camBlend=1;g.camCut=true;
  g.stream(400);g.car.update(0,1,p,false,g.time,g.path);g.updateCamera(5);
  g.camera.updateProjectionMatrix();
  const collide=g.traffic.collide;
  let collisions=0,wall=0,driven=0,peakLateral=0,peakTriangles=0,peakCalls=0;
  g.traffic.collide=function(...args){
    const n=collide.apply(this,args); if(n>0)collisions++;return n;
  };
  const startPrograms=r.info.programs.length;
  const start=performance.now();
  window.__gpuMem.resetPeak();
  let ticks=0;
  try {
    for(let i=0;i<Math.ceil(road.len/speed*120)+120;i+=step){
      const t0=performance.now();
      for(let sub=0;sub<step;sub++){
        const x=p.x,z=p.z,s=p.s;
        const u=Math.min(road.len,s+Math.max(9,speed*.34)), aim=road.at(u,offset);
        const dx=aim.x-p.x,dz=aim.z-p.z;
        const k=2*(dx*Math.cos(p.psi)-dz*Math.sin(p.psi))/Math.max(1,dx*dx+dz*dz);
        p.vx=speed;
        const steer=-(Math.atan(2.7*k)+.55*(k*speed-p.r)*2.7/speed)/p.maxDelta();
        Object.assign(g.input.c,{steer:Math.max(-1,Math.min(1,steer)),throttle:0,brake:0,handbrake:false});
        g.time+=dt;g.simulate(dt);ticks++;
        driven+=Math.hypot(x-p.x,z-p.z);
        if(p.grinding)wall++;
        if(!Number.isFinite(p.x+p.y+p.z+p.vx+p.psi)||p.vx<speed*.88)fail('speed or pose');
        if(g.path!==road||!g.inAnaheim)fail('left route');
        peakLateral=Math.max(peakLateral,Math.abs(p.d-offset));
      }
      const sec=step*dt;
      g.stream(1);
      checkTile(p.x,p.z);
      for(let a=20;a<=100&&p.s+a<road.len;a+=20){
        const q=road.at(p.s+a,offset);checkTile(q.x,q.z);
      }
      g.car.update(sec,1,p,false,g.time,g.path);g.updateCamera(sec);g.camera.updateMatrixWorld(true);
      g.traffic.render(1,g.time,g.car.root,g.aoTrafficNear,g.trafficCamera);
      g.weatherTick(sec);g.env.follow(g.car.root,g.camera,g.time,sec,g.carVel.set(p.vx*Math.sin(p.psi),0,p.vx*Math.cos(p.psi)));
      g.draw(start+ticks*1000/120,sec);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
      frameMs.push(performance.now()-t0);
      if(gl.isContextLost()||window.__gpuMem.snap().lost)fail('lost context');
      if(g.warming||g.isPaused||g.isCovered||g.mode!=='free'||g.attract)fail('interrupted');
      peakTriangles=Math.max(peakTriangles,g.perfTris);
      peakCalls=Math.max(peakCalls,g.perfCalls);
      if(failures.size||p.s>=road.len-7)break;
    }
  }finally{g.traffic.collide=collide}
  if(g.settings.quality!==(quality==='ultra'?'ultra':'low')||!g.dev.phone)fail('wrong device or tier');
  const gpu=window.__gpuMem.snap();
  return {name:route.name,mph,quality,driven,metres:road.len,ticks,peakLateral,collisions,wall,
    peakTriangles,peakCalls,frameMs,startPrograms,programs:r.info.programs.length,failures:[...failures],
    textures:r.info.memory.textures,geometries:r.info.memory.geometries,gpu,heap:performance.memory.usedJSHeapSize};
}
export function audit(row) {
  const failures=[...row.failures];
  if(!(row.driven>=row.metres-14)||!row.ticks||!Number.isFinite(row.peakLateral)||row.peakLateral>2)failures.push('incomplete or outside lane');
  if(!row.peakCalls||!row.peakTriangles||!row.frameMs.length)failures.push('no render');
  if(row.collisions||row.wall)failures.push('contact');
  if(row.programs!==row.startPrograms)failures.push('new program');
  if(row.frameMs.some(ms=>!(ms>0&&ms<=50)))failures.push('hitch');
  return failures;
}

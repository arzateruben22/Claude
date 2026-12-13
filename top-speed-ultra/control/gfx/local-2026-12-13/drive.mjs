// node control/gfx/local-2026-12-13/drive.mjs game.html pass retro|ultra|high [filter] [comparison.html]
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {open,close} from '../freeway-pass4/scripts/lib.mjs';
const [game,tag,mode='retro',filter='.',compare]=process.argv.slice(2);
const out='tests/out/local/'+tag;
mkdirSync(out,{recursive:true});
// Road id, distance as a fraction of the mapped link length, time, optional
// look target in world metres for looking out a side window. Height above the road.
const shots=[
 ['harbor',33,.61,'day'],['harbor',33,.61,'night'],['resort',35,.68,'day'],['resort',35,.68,'night'],
 ['platinum',643,.77,'day'],['state',642,.32,'night'],['lincoln',257,.62,'day'],
 ['claudina',745,.82,'day'],['cantina',745,.99,'day',[-6623,-9346]],['cantina',745,.99,'night',[-6623,-9346]],
 ['ballpark',628,.025,'day',[-4867,-8875]],['ballpark',628,.025,'night',[-4867,-8875]],
 ['lot',880,.40,'day'],['lot',880,.40,'night'],['orangewood',624,.27,'day'],
 ['harbor-phone',33,.86,'day',null,375],['harbor-phone',33,.86,'night',null,375],
 ['katella',81,.07,'day',null,1440],['katella',81,.07,'night',null,1440]
];
if(filter==='gallery') {
  shots.length=0;
  for (const time of ['day','night']) {
    shots.push(['gallery-yard',629,0.48,time,[-5101,-8385]]);
    shots.push(['gallery-stadium',623,0.36,time,[-4867,-8875]]);
    shots.push(['gallery-katella',81,0.40,time]);
  }
}
async function load(game) {
 const {page,errors}=await open({game,landscape:true,dpr:1,settings:{quality:mode==='retro'?'low':mode,style:mode==='retro'?'retro':'standard'}});
 page.on('console',m=>{if(m.type()==='error' && /THREE.WebGLProgram|shader error|GL_INVALID|context lost/i.test(m.text())) errors.push(m.text());});
 await page.evaluate(()=>{const g=window.__game;g.hold(true);g.attract=false;g.mode='free';g.setPaused(true);g.setCam('chase');g.leaveCity();g.enterCity({x:-7891,z:-9390,h:Math.PI});});
 return {page,errors};
}
async function timePair(builds){
 const samples=[[],[]];
 for(let i=0;i<10;i++) for(const j of [i%2,1-i%2]){
   const ms=await builds[j].page.evaluate(()=>{
     const g=window.__game,gl=g.renderer.getContext(),pixel=new Uint8Array(4);
     const t=performance.now();
     g.draw(1000,0);
     gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
     if(gl.isContextLost()) throw Error('Context lost');
     return Math.round(performance.now()-t);
   });
   if(i>=2) samples[j].push(ms);
 }
 return samples;
}
try {
 const builds=[await load(game)];
 if(compare) builds.push(await load(compare));
 let last=844;
 for (const [name,id,t,time,look,width=844] of shots){
   if(!new RegExp(filter).test(name+'-'+time)) continue;
   const file=[mode,name,time].join('-');
   const positions=[];
   for(const {page} of builds){
     if(width!==last) await page.setViewportSize({width,height:width===375 ? 812 : width===844 ? 390 : 810});
     const {image,...row}=await page.evaluate(({id,t,time,look})=>{
       const g=window.__game,p=g.phys,city=g.city;
       g.resize();g.env.set(time,'clear',true);g.traffic.reseed(7);g.traffic.cars.length=0;
       const link=city.graph.links[id],path=link.path();
       g.placeCar(path,path.len*t,Math.floor(path.lanes/2),10);
       g.stream(300);
       city.traffic.step(0,city.time,g.traffic.cars,p.x,p.z,g.traffic.level.perKmLane);
       g.env.set(time,'clear',true);g.weatherTick(0);g.env.flushEnv();
       g.car.update(0,1,p,false,0,g.path);
       const c=g.camera,pos=g.car.root.position,sn=Math.sin(p.psi),cs=Math.cos(p.psi);
       // Look from just ahead of the bonnet. Keep the body and its shadow in the scene.
       c.position.set(pos.x+2.6*sn,p.y+1.65,pos.z+2.6*cs);
       c.up.set(0,1,0);
       if(look) c.lookAt(pos.x+look[0]-p.x,p.y+3.1,pos.z+look[1]-p.z);
       else c.lookAt(pos.x+sn*30,p.y+1.1,pos.z+cs*30);
       c.fov=48;c.updateProjectionMatrix();
       g.traffic.render(1,0,pos,g.aoTrafficNear,g.trafficCamera);
       g.env.follow(pos,c,0,0,g.carVel.set(0,0,0));
       const gl=g.renderer.getContext();g.draw(1000,0);
       if(gl.isContextLost()) throw Error('Context lost');
       return {id,x:p.x,z:p.z,h:p.psi,path:path.label,venue:g.localVenue()?.venue.name,style:!!g.style,
         quality:g.settings.quality,tiles:city.active.size,traffic:g.traffic.cars.length,calls:g.perfCalls,tris:g.perfTris,image:gl.canvas.toDataURL('image/png')};
     },{id,t,time,look});
     positions.push([row.x,row.z,row.h,row.traffic]);
     console.log(file,JSON.stringify(row));
     assert.equal(row.style,mode==='retro');assert.equal(row.tiles,25);
     writeFileSync(out+'/'+(page===builds[0].page?'':'candidate-')+file+'.png',Buffer.from(image.split(',')[1],'base64'));
   }
   last=width;
   if(compare){
     assert.deepEqual(positions[0],positions[1]);
     console.log(file,JSON.stringify(await timePair(builds)));
   }
 }
 for (const {errors} of builds) assert.deepEqual(errors,[]);
}finally{await close();}

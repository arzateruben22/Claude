import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {open,close} from '../freeway-pass4/scripts/lib.mjs';
const [game,tag,quality='low']=process.argv.slice(2);
const out='tests/out/finish';
mkdirSync(out,{recursive:true});
try {
 const {page,errors}=await open({game,landscape:true,dpr:1,settings:{quality,style:'standard'}});
 await page.evaluate(()=>{const g=window.__game; g.hold(true);g.attract=false;g.mode='free';g.setPaused(true);});
 for (const [id,s,time] of [[472,0,'day'],[472,32,'day'],[472,69.98,'day'],[472,70.02,'day'],[321,15,'day'],[472,32,'night']]){
   const {image,...result}=await page.evaluate(({id,s,time})=>{
     const g=window.__game,p=g.phys,r=g.net.paths[id],a=r.at(0,0);
     g.leaveCity();g.setCam('chase');g.env.set(time,'clear',true);g.traffic.reseed(7);
     g.enterCity(a);const city=g.city;
     function place(t) {
       const b=r.at(t,0),q=city.graph.locate(b.x,b.z,b.h);
       g.placeCar(q.path,q.s,0,10);
       p.x=p.px=b.x;p.z=p.pz=b.z;p.psi=p.ppsi=b.h;p.d=q.d;
       p.y=city.graph.base+0.00276*b.x-0.00234*b.z;
       g.updateDeparture?.();g.car.snapshot(p);
     }
     for(let t=0;t<s;t+=3) {place(t);g.stream(4);}
     place(s);g.stream(300);
     if(g.city)city.traffic.step(0,city.time,g.traffic.cars,p.x,p.z,g.traffic.level.perKmLane);
     g.env.set(time,'clear',true);g.weatherTick(0);g.env.flushEnv();
     g.car.update(0,1,p,false,0,g.path);g.traffic.render(1,0,g.car.root.position,false);
     const c=g.camera,pos=g.car.root.position,sn=Math.sin(p.psi),cs=Math.cos(p.psi);
     c.position.set(pos.x-6*sn,p.y+2.8,pos.z-6*cs);
     c.up.set(0,1,0);c.lookAt(pos.x+sn*32,p.y+0.6,pos.z+cs*32);
     c.fov=58;c.updateProjectionMatrix();g.env.follow(pos,c,0,0,g.carVel.set(0,0,0));
     const gl=g.renderer.getContext();g.draw(1000,0);
     if(gl.isContextLost())throw Error('Lost WebGL context');
     return {id,s,time,x:p.x,y:p.y,z:p.z,path:g.path.label,city:!!g.city,traffic:g.traffic.cars.length,preview:g.departure?.cars.length,
       calls:g.perfCalls,tri:g.perfTris,image:gl.canvas.toDataURL('image/png')};
   },{id,s,time});
   console.log(JSON.stringify(result));
   writeFileSync(out+'/'+[tag,quality,id,s,time].join('-')+'.png',Buffer.from(image.split(',')[1],'base64'));
 }
 assert.deepEqual(errors,[]);
} finally { await close(); }

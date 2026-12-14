import { open, close } from '../freeway-pass5/scripts/lib.mjs';
import { writeFileSync } from 'node:fs';
const [tag, game, ...looks] = process.argv.slice(2);
const out = 'tests/out/local';
const spots = {"retro": [{"name": "i5s", "id": 1, "s": 9234, "lane": 4}], "ultra": [{"name": "ca133n", "id": 14, "s": 5371, "lane": 1}]};
for (const look of looks) {
 const settings = look==='retro' ? {quality:'low',style:'retro'} : {quality:look,style:'standard'};
 const {ctx,page,errors}=await open({landscape:true,settings,dpr:1,game});console.log(new Date(), 'loaded',tag,look)
 try {
  for(const spot of spots[look]){
   const res=await page.evaluate(({id,s,lane,time='day'})=>{
   const g=window.__game, p=g.phys;
   g.hold(true);g.setCovered(false);g.attract=false;g.mode='free';g.setPaused(true);g.traffic.cars.length=0;
   Object.assign(g.input.c,{throttle:0,brake:0,steer:0});
   const r=g.net.paths.find(m=>m.id===id);
   g.leaveCity();g.setCam('chase');g.placeCar(r,s,lane,22);g.stream(500);g.terrain.update(p.x,p.z,500);
   g.car.update(0,1,p,false,0,r);g.camBlend=1;g.updateCamera(10);
   g.traffic.render(1,0,g.car.root.position,g.aoTrafficNear,g.trafficCamera);
   g.env.set(time,'clear',true);g.env.flushEnv();
   g.env.follow(g.car.root.position,g.camera,0,0,g.carVel.set(Math.sin(p.psi)*p.vx,0,Math.cos(p.psi)*p.vx));
   g.draw(1000,0);const image=g.renderer.domElement.toDataURL();
   return {image,quality:g.settings.quality,style:g.settings.style,id:g.path.id,road:g.path.label,s:g.phys.s,cam:g.camera.position.toArray(),quat:g.camera.quaternion.toArray(),time,calls:g.perfCalls,tris:g.perfTris,mem:g.renderer.info.memory,tiles:g.terrain.count,roads:g.roads.count,pending:g.roads.pending(p.x,p.z)};
   },spot);
   const {image,...metrics}=res,path=out+'/'+tag+'-'+look+'-'+spot.name;
   writeFileSync(path+'.png',Buffer.from(image.split(',')[1],'base64'));writeFileSync(path+'.json',JSON.stringify({metrics,errors},null,2));console.log(new Date(),path,metrics,errors);
  }
 }finally{await ctx.close()}
}
await close();

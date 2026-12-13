import {open,close} from '../freeway-pass4/scripts/lib.mjs';
import fs from 'node:fs';
const [tag, jobs, quality='low']=process.argv.slice(2);
const {page,errors}=await open({landscape:true,dpr:1,settings:{quality,style:'standard',qualityChosen:true,adaptive:false},game:'tests/out/completion/'+tag+'/top-speed-ultra.html'});
await page.evaluate(()=>{const g=window.__game;g.hold(true); g.attract=false; g.setPaused(true);g.setCam('chase');g.traffic.cars.length=0;});
console.log('ready');
for (const f of JSON.parse(fs.readFileSync('control/gfx/completion-2026-12-12/'+jobs+'.json'))){
 const {pic,...n}=await page.evaluate(({id,s,ob=[10,4,0,12]})=>{
 const g=window.__game,m=g.net.paths[id],p=g.phys;
 g.placeCar(m,s,0,0);
 for(let j=0;j<10;j++)g.stream(500);
 g.car.update(0,1,p,false,0,m);g.traffic.render(1,0,g.car.root.position,false);
 const [b,u,d,l]=ob,C=m.at(s,0),t=m.at(s+l,0),sn=Math.sin(C.h),cs=Math.cos(C.h),ox=Math.round(p.x),oz=Math.round(p.z);
 const c=g.camera;c.position.set(C.x-b*sn-d*cs-ox,C.y+u,C.z-b*cs+d*sn-oz);c.up.set(0,1,0);c.lookAt(t.x-ox,t.y+(u<0?u:0),t.z-oz);c.fov=60;c.updateProjectionMatrix();
 g.env.set('day','clear',true);g.env.follow(g.car.root.position,c,0,0,g.carVel.set(0,0,0));
 const gl=g.renderer.getContext(), buf=new Uint8Array(4), ms=[];
 for(let i=0;i<(g.settings.quality==='high'?9:1);i++){const t0=performance.now();g.draw(1000,0);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,buf);ms.push(Math.round(performance.now()-t0));}
 return {q:g.settings.quality,pending:g.roads.pending(p.x,p.z),tiles:g.terrain.left,ms,calls:g.perfCalls,tris:g.perfTris,pic:g.renderer.domElement.toDataURL('image/png')};
 },f);
 console.log(f.name,JSON.stringify(n));fs.writeFileSync('tests/out/completion/'+tag+'-'+quality+'-'+f.name+'.png',Buffer.from(pic.split(',')[1],'base64'));
}
console.log(errors);await close();

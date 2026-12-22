import {load} from './lib.mjs';
import assert from 'node:assert/strict';
const m=await load(`export {House,openStreet,STEP} from './src/onfoot/schefller/walk'; export {Player} from './src/onfoot/lot57/player'; export {ColliderSet,poly} from './src/onfoot/lot57/collide'; export {WalkGrid} from './src/onfoot/lot57/walkgrid'; export {schefllerRing} from './src/onfoot/schefller/plan';`,'walk');
const set=new m.ColliderSet(); set.add(m.poly(m.schefllerRing(),'building',true));
const grid=new m.WalkGrid(-392,-104,304,192); grid.rect(grid.region,-60,-88,30,-85); grid.rect(grid.raised,-60,-88,30,-85);
const door=m.openStreet(set,grid); set.rebuild(); grid.computeFree(set);
const p=new m.Player(set,grid,()=>false); const h=new m.House(p); p.place(-35,-86.5);
const no={x:0,y:0,run:false}; let t=0,maxdy=0,log=[],lastY=p.y,blocks={};
h.onLevel=(a,b)=>log.push(`${t.toFixed(1)}s ${b}>${a} at ${p.x.toFixed(2)},${p.z.toFixed(2)},${p.y.toFixed(2)}`);
const step=(s=no)=>{p.step(s);h.step(Math.hypot(s.x,s.y)>.15);t+=1/60;const dy=Math.abs(p.y-lastY);if(dy>maxdy)maxdy=dy;lastY=p.y;if(p.gaveUp){log.push('gave up '+JSON.stringify(p.gaveUp)+h.id);p.gaveUp=null}};
const until=(f,max=60)=>{const a=t;while(!f()&&t-a<max)step();if(!f())throw Error('timeout '+h.id+' '+[p.x,p.z,p.y]+' lift '+JSON.stringify([h.lift.mode,h.lift.at,h.lift.open])+log.join('\n'));return t-a};
h.ready=true;door.on=false;set.rebuild();grid.computeFree(set,true);
p.goTo(-20,-92.6);until(()=>h.id==='L');
assert(p.goTo(-4.6,-99.1));until(()=>!p.path);until(()=>h.lift.open===1);
assert(p.goTo(-4.6,-96.7),'no path into cab');until(()=>!p.path);
assert(h.press('3'));console.log('ride',until(()=>h.id==='3'&&h.lift.open===1).toFixed(2));
assert(p.goTo(-0.4,-98.9));until(()=>!p.path);
assert(h.climb(1));console.log('climb',until(()=>!p.path).toFixed(2),h.id,p.y,p.x,p.z);
assert(h.climb(1));until(()=>!p.path);assert.equal(h.id,'5');assert.equal(h.climb(1),null);
for(const s of ['4','3','2','L']){assert(h.climb(-1));until(()=>!p.path);assert.equal(h.id,s)}
assert.equal(h.climb(-1),null);assert(h.climb(1));until(()=>!p.path);
assert(p.goTo(-2,-132.4),'long hall');until(()=>!p.path);assert(h.climb(1));until(()=>!p.path);assert.equal(h.id,'3');assert(h.climb(-1));until(()=>!p.path);
assert(p.goTo(13,-99));until(()=>!p.path);
for(const d of [-25,-10,5.2]){assert(p.goTo(d,-98.6));until(()=>!p.path)}
let car=false;h.onCar=()=>car=true;assert(h.toCar());console.log('to street',until(()=>car,120).toFixed(1));
// random sticks: never out of bounds
h.put('4');let seed=1;const R=()=>(seed=(seed*16807)%2147483647)/2147483647;const seen={};
for(let k=0;k<4000;k++){const a=R()*6.28;p.yaw=a;const s={x:0,y:1,run:R()<.4};for(let i=0;i<20+R()*50;i++)step(s);seen[h.id]=(seen[h.id]??0)+1;if(h.inLift&&R()<.6)h.press(['L','2','3','4','5'][Math.floor(R()*5)]);
 if(h.id!=='street'){assert(p.clearance(p.x,p.z)>.26,`in a wall ${h.id} ${p.x} ${p.z} ${p.clearance(p.x,p.z)} ${JSON.stringify([h.lift.mode,h.lift.at])}`);const f=h.floorAt(p.x,p.z);assert(Math.abs(f-p.y)<.35,`floor ${h.id} ${f} ${p.y} at ${p.x} ${p.z}`)}
 if(k%400===399)h.put(['2','L','5','3'][k%4])}
console.log(seen,'max dy',maxdy.toFixed(4),'rescues',p.rescues);console.log(log.slice(0,24).join('\n'),log.length,log.filter(x=>x.includes('gave')).slice(0,5));

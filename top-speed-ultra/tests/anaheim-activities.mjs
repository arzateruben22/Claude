// node --experimental-transform-types --test tests/anaheim-activities.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { ActivityRun,activityBest } from '../src/game/anaheim/Activities.ts';
const times = new Map();
globalThis.localStorage={setItem:(k,v)=>times.set(k,v),getItem:k=>times.get(k)};
const route={id:'local',kind:'sprint',name:'Test',metres:200,points:[0,100,200].map(z=>({x:0,z,h:0,label:String(z)}))};
const p=(z,vx=10,psi=0)=>({x:0,z,psi,vx,vy:0});
function drive(r,eased=false,continued=false){
  for(let i=0;i<=2000;i++) r.step(.01,p(i/10),1,0,eased,continued);
}
test('standing still, unordered gates, backing through the finish and a short jump cannot score',()=>{
  const r=new ActivityRun(route,'open');
  for(let i=0;i<1200;i++) r.step(1/120,p(0,0),0,0,false,false);
  assert.equal(r.elapsed,0);
  r.step(.01,p(200),1,0,false,false);
  assert.equal(r.index,1);
  r.step(.01,p(100),1,0,false,false);
  r.step(.01,p(200),1,0,false,false);
  assert.equal(r.finished,false);
  for(let i=0;i<1950;i++)r.step(.01,p(i/10,10,Math.PI),1,0,false,false);
  r.step(.01,p(200,-12),1,0,false,false);
  assert.equal(r.settle(false),0);
});
test('Open and Unleashed are isolated, each run pays once, no ad time or credit, no adaptive time',()=>{
  times.clear();
  const r=new ActivityRun(route,'open');drive(r);
  assert(r.finished && r.settle(false)>0); assert.equal(r.settle(false),0);
  assert(activityBest(route.id,'open')>18);assert.equal(activityBest(route.id,'unleashed'),null);
  const e=new ActivityRun(route,'unleashed');drive(e,true);assert(e.settle(false)>0);
  assert.equal(activityBest(route.id,'unleashed'),null);
  const c=new ActivityRun(route,'unleashed');drive(c,false,true);assert.equal(c.settle(true),0);
  assert.equal(activityBest(route.id,'unleashed'),null);
  const u=new ActivityRun(route,'unleashed');drive(u);assert(u.settle(false)>0);
  assert(activityBest(route.id,'unleashed')>18);
  const s=new ActivityRun(route,'open');s.step(20,p(0,0),1,0,false,false);drive(s);s.settle(false);
  assert.equal(s.view(p(200)).record,false);
});
test('photo shutter requires a driven stop, leaving the spot cancels it and repeat taps cannot pay twice',()=>{
  const r=new ActivityRun({...route,kind:'photo'},'open');
  assert.equal(r.shutter(),false);drive(r);
  assert.equal(r.shutter(),false);
  r.step(.01,p(200,0),0,0,false,false);
  assert.equal(r.phase,'photo');
  r.step(.01,p(155,0),0,0,false,false);
  assert.equal(r.shutter(),false);
  r.step(.01,p(200,0),0,0,false,false);
  assert(r.shutter());assert(r.settle(false)>0);assert(!r.shutter());assert(!r.settle(false));
});
test('delivery needs a stop and respects the distance earnings cap',()=>{
  const r=new ActivityRun({...route,kind:'delivery'},'open');
  for(let i=0;i<200;i++)r.step(.01,p(i,100),1,50,false,false);
  r.step(.01,p(200,0),0,50,false,false);assert.equal(r.settle(false),0);
  drive(r);assert(!r.finished);r.step(.01,p(200,0),0,50,false,false);assert(r.settle(false)>0);
});
test('sprint clocks exclude stopped reds, keep all moving time and ordinary stops',()=>{
  const r=new ActivityRun(route,'open');
  r.step(1,p(0,0),0,30,false,false,true);
  assert.equal(r.view(p(0)).waited,0,'pre-launch time counted');
  r.step(1,p(10),1,30,false,false);
  r.step(4,p(10,0),0,30,false,false);
  assert.equal(r.elapsed,5,'unrelated stop discounted');
  r.step(7,p(10,0),0,30,false,false,true);
  assert.equal(r.elapsed,5);
  assert(r.view(p(10)).waiting);
  r.step(1,p(11,1),1,30,false,false,true);
  assert.equal(r.elapsed,6,'rolling red discounted');
  assert(!r.view(p(11)).waiting);
  r.step(3,p(11,0),0,30,false,false);
  assert.equal(r.elapsed,9,'green stop discounted');
  assert.equal(r.view(p(11)).waited,7);
  const d=new ActivityRun({...route,kind:'delivery'},'open');
  d.step(2,p(10),1,30,false,false);
  d.step(7,p(10,0),0,30,false,false,true);
  assert.equal(d.elapsed,9,'non-sprint clock changed');
});
test('retry guides back, arms at rest in the right direction and ignores the trip back',()=>{
  const r=new ActivityRun(route,'open');
  r.phase='return';
  for(const car of [p(200,1),p(100,5),p(0,5),p(0,0,Math.PI)]){
    r.step(12,car,1,50,false,false);
    assert.equal(r.phase,'return');assert.equal(r.elapsed,0);assert.equal(r.index,0);
  }
  r.step(.1,p(0,0),0,50,false,false);
  assert.equal(r.phase,'ready');
  drive(r);
  assert(r.finished);assert(r.elapsed<21);assert.equal(r.settle(false),45);
});

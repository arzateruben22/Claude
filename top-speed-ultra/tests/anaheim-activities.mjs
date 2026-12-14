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

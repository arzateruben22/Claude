// node tests/motion-recovery.mjs [--before=tests/out/motion/... ] [--break]
// Independent world-space samples on an outdoor run. Count heel peaks
// instead of trusting the stride clock. The control flattens the shoe.
import { actor,cast,G,loadRig,broken } from './motion-kit.mjs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const folder=process.argv.find(v=>v.startsWith('--before='))?.slice(9);
const game=folder?await loadRig(resolve(folder)):G;
const {B,Three:T}=game, degree=180/Math.PI;
const grid={
  x0:-100,z0:-100,nx:400,nz:400,region:new Uint8Array(160000).fill(1),
  ix:x=>Math.floor((x+100)*2),iz:z=>Math.floor((z+100)*2),
  height:()=>0,isFree:()=>true,nearestFree:(x,z)=>[x,z],
  path:(x,z,X,Z)=>[[x,z],[X,Z]]
};
const set={query:()=>[],clearance:()=>9,ray:()=>1};
const bad=[];
for(const who of cast) {
  const p=actor(who,undefined,game), player=new game.Player(set,grid,()=>false);
  player.place(0,0);
  const {group,sk}=p,b=sk.bones;
  group.userData.previousStep=player.previousStep;
  group.userData.footHeight=grid.height;
  const q=new T.Quaternion(),v=new T.Vector3(),y=i=>b[i].getWorldPosition(v).y;
  const peaks=[[],[]],last=[-1,-1],high=[false,false];
  let arc=0, samples=0;
  let height=0,hand=-1,sole=0,hip=0,worst=0,at='',prevHip=0;
  const prev=b.map(j=>j.quaternion.clone());
  for(let tick=0;tick<460;tick++){
    const steer=Math.min(1,Math.max(0,(tick-319)/43));
    const angle=2.6*steer*steer*(3-2*steer),run=tick>=12&&tick<393;
    player.step({x:run?-Math.sin(angle):0,y:run?Math.cos(angle):0,run});
    group.position.set(player.x,player.y,player.z);group.rotation.y=player.heading;
    p.anim.play(player.speed>.15?'walk':'idle');p.update(1/60);group.updateMatrixWorld(true);
    if(broken)b[B.footL].quaternion.copy(b[B.shinL].getWorldQuaternion(q)).invert();
    const h=y(B.hips);
    if(tick>1)hip=Math.max(hip,Math.abs(h-prevHip));
    prevHip=h;
    for(let i=1;i<b.length;i++){
      const x=prev[i].angleTo(b[i].quaternion)*degree;
      if(tick>1&&x>worst){worst=x;at=game.BONES[i]+'/'+tick}
      prev[i].copy(b[i].quaternion);
    }
    if(tick<102||tick>319)continue;
    // Project the elbows and shoulders onto the character's right
    // axis. A front-to-back stroke alone cannot widen the silhouette.
    const across=i=>b[i].getWorldPosition(v).x;
    const shoulders=across(B.armL)-across(B.armR);
    arc+=(across(B.foreL)-across(B.foreR))/shoulders;
    samples++;
    for(let j=0;j<2;j++){
      const f=j?B.footR:B.footL;
      const a=Math.asin(Math.min(1,Math.max(-1,-v.set(0,0,1).applyQuaternion(b[f].getWorldQuaternion(q)).y)))*degree;
      if(a>45&&a>last[j])high[j]=true;
      if(a<last[j]&&high[j]){peaks[j].push(tick-1);high[j]=false}
      last[j]=a;
      height=Math.max(height,y(f));sole=Math.max(sole,a);
      hand=Math.max(hand,y(j?B.handR:B.handL)-y(j?B.armR:B.armL));
    }
  }
  const period=peaks.map(p=>(p.at(-1)-p[0])/(p.length-1));
  const width=arc/samples;
  const ok=width>1.24&&width<1.42&&period.every(t=>t>=35&&t<=40)&&peaks.every(p=>p.length>=5)&&sole>=55&&sole<87&&hand>-.17&&worst<24&&hip<.024;
  if(!ok)bad.push(who);
  console.log(ok?'PASS':'FAIL',who,'period',period.map(t=>t.toFixed(2)).join('/'),'elbow spread',width.toFixed(3),'heel',sole.toFixed(1),'ankle',height.toFixed(3),'wrist',hand.toFixed(3),'peak',worst.toFixed(2),at,'hip mm',(hip*1000).toFixed(2));
}
assert.deepEqual(bad,[],'Check stride, recovery, arm width, arm height, turning and stopping');

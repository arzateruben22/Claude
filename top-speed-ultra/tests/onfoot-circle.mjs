// CPU only. Replay the barrel conversation using real guest skeletons, with one dancer across the yard.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const {outputFiles:[bundle]} = await build({
  stdin: {resolveDir:process.cwd(),contents:`
    export { Group, Vector3, Quaternion } from 'three';
    export { Crowd } from './src/onfoot/lot57/npcs';
    export { ClipLayer } from './src/onfoot/engine/sim/clips';
    export { crowdPerson } from './src/onfoot/cast';
  `}, bundle:true, write:false, format:'cjs', platform:'node', loader:{'.glb':'dataurl','.webp':'empty'}
});
const mod = {};
new Function('module',bundle.text)(mod);
const {Group,Vector3,Quaternion,Crowd,ClipLayer,crowdPerson} = mod.exports;
let seed = 5701;
const roster = [];
const g = { id:2, cx:19, cz:-19, r:.95, party:{size:3,state:'here',roster}, members:roster, home:[],
  active:true, ready:true, speaker:-1, prev:-1, pauseT:.5, lookAt:0, you:null, hush:0 };
const crowd = Object.assign(Object.create(Crowd.prototype), {
  quality:'phone', root:new Group(), npcs:[], groups:[g], walkers:[], you:new Vector3(), prof:{},
  r:()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296), clips:new ClipLayer(),
  simT:0, frameN:0, _q:new Quaternion(), _ax:new Vector3(), onCaption(){}, onReplies(){}
});
for (let i=0;i<3;i++) {
  const a = i*2*Math.PI/3+1.4;
  const n = crowd.add(crowdPerson(306+i,10+i),'regular','circle',String(i),
    g.cx+Math.sin(a)*g.r,0,g.cz+Math.cos(a)*g.r,a-Math.PI,false);
  n.group = g; n.shown = true; g.home.push(a); roster.push(n);
}
function sample(label) {
  let looks=0,faced=0;
  for (let i=0;i<60;i++) {
    for(let j=0;j<15;j++) crowd.update(1/30,null,{x:0,z:0});
    assert.ok(roster.filter(m=>m.speaking).length<=1);
    const s=g.members[g.speaker];
    if(!s) continue;
    for(const m of g.members) if(m!==s) {
      const f = new Vector3(0,0,1).applyQuaternion(m.bones.head.getWorldQuaternion(new Quaternion()));
      const d = s.p.eyes().sub(m.p.eyes());
      if(Math.abs(Math.atan2(f.x*d.z-f.z*d.x,f.x*d.x+f.z*d.z)) < 25*Math.PI/180) faced++;
      looks++;
    }
  }
  console.log(label, faced, 'of', looks);
  assert.ok(looks>=40*(g.members.length-1) && faced/looks>=.70);
}
const guest=roster[2];
sample('together');
crowd.partyOn(guest);
guest.x+=12; guest.z+=7; guest.heading=0;
sample('dancing');
assert.deepEqual(g.members,roster.slice(0,2));
assert.equal(crowd.npcs.filter(m=>m.shown).length,3);
for(const m of g.members) assert.notEqual(m.lookN,guest);
crowd.partyOff(guest);
assert.deepEqual(g.members,roster);
sample('rejoined');
crowd.partyOn(guest);
crowd.place(g);
assert.deepEqual(g.members,roster);
assert.equal(guest.away,null);
// Two guests can go for photos together while their friend is dancing.
// Keep each place, and never let an old turn override an emote's gaze.
const [a,b] = roster;
crowd.partyOn(guest);
g.speaker = 0; a.speaking = true; g.lookAt = 1; g.turnT = 1;
crowd.fanOn(a);
crowd.fanOn(b);
crowd.partyLook(a,'you');
function paused() {
  for(let i=0;i<180;i++) {
    crowd.update(1/30,null,{x:0,z:0});
    assert.equal(g.speaker,-1);
    assert.ok(roster.every(m=>!m.speaking));
  }
}
paused();
assert.equal(a.look,crowd.you);
assert.deepEqual(g.members,[a,b]);
crowd.fanOff(b);
crowd.partyOff(guest);
paused();
assert.equal(a.look,crowd.you);
assert.deepEqual(g.members,roster);
crowd.hush(g,1,true);
crowd.fanOff(a);
assert.equal(g.hush,1);
crowd.hush(g,1,false);
sample('after photos');
crowd.fanOn(a);
crowd.place(g);
assert.equal(g.hush,0);
assert.equal(a.fan,undefined);
assert.equal(a.away,null);
for(const m of roster) m.p.dispose();

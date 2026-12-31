// node tests/chad-outfits.mjs [--self-test]
// All of Chad's Classic looks, including complete sets. Six actual skinned
// poses on both near tiers. Check the mid and distant costs on each fit too.
import {Box3,Vector3} from 'three';
import {load} from './chad-load.mjs';
import assert from 'node:assert/strict';
const {make,IDS,change,defaults,resolve}=await load();
const limits={ultra:[45000,4],retro:[15000,2],mid:[12000,2],far:[2500,1]};
const self=process.argv.includes('--self-test');
const unique=new Set(),peak=[0,0,0,0],levels=Object.keys(limits);
let checked=0;
function checkCost(actor,tier){
  const {tris,calls}=actor.stats(),i=levels.indexOf(tier);
  peak[i]=Math.max(peak[i],tris);
  assert(tris>1000&&tris<=limits[tier][0]&&calls<=limits[tier][1],tier+' over budget '+tris+' / '+calls);
}
const v=new Vector3();
function inspect(actor,pieces,pose){
  const body=actor.group.getObjectByName('Tailoring');
  const {geometry:g}=body,ranges=g.userData.ranges;
  const top=pieces.top,tee=top.endsWith('tee')||top==='ivory_tee_steel_wave';
  actor.group.updateMatrixWorld(true);body.skeleton.update();
  const head=actor.group.getObjectByName('Portrait');
  const has=name=>head.geometry.userData.ranges.some(r=>r.part===name);
  if(['black_crown_bomber','high_tide_coat'].includes(top))assert(has('diadem'),'Missing crown');
  if(top==='santa_ana_coat')assert(has('goggle'),'Missing goggles');
  for(const part of ['jacket','sleeveL','sleeveR','trouserL','trouserR','shoeL','shoeR','watchL band']){
    const range=ranges.find(r=>r.part===part);assert(range,'Missing '+part);
    const bounds=new Box3();
    for(let j=range.start;j<range.end;j++){
      body.getVertexPosition(j,v).applyMatrix4(body.matrixWorld);
      assert(Number.isFinite(v.x+v.y+v.z),'Invalid deformed '+part);
      bounds.expandByPoint(v);
    }
    const size=bounds.getSize(v);
    assert(size.length()>.05,'Collapsed '+part);
    if(part.startsWith('shoe')&&pose==='idle')assert(Math.abs(bounds.min.y)<.015,'Ground contact '+bounds.min.y);
    if(part.startsWith('sleeve')){
      const cuff=body.skeleton.getBoneByName('hand'+part.at(-1)).getWorldPosition(v);
      assert(bounds.distanceToPoint(cuff)<.055,'Separated wrist '+part);
    }
  }
  assert.equal(ranges.some(r=>r.part==='cuffL'),!tee,'Wrong sleeve cut');
  if(pieces.gloves){
    for(const {start,end,part} of ranges)if(part.startsWith('hand')){
      for(let i=start;i<end;i++)assert(g.attributes.color.getX(i)<.10,'Bare skin through glove');
    }
  }
  const collar=actor.group.getObjectByName('neck').getWorldPosition(v);
  assert(Number.isFinite(collar.y),'Lost neck');
}
for(const id of IDS){
  const pieces=resolve('chad',change(defaults(),id,'classic'),true);
  assert(pieces?.top,'Unrecognized Classic outfit '+id);
  for(const tier of ['ultra','retro']){
    const actor=make(tier,id);
    checkCost(actor,tier);
    const geo=actor.group.getObjectByName('Tailoring').geometry;
    const jacket=geo.userData.ranges.find(r=>r.part==='jacket');
    if(tier==='ultra'){
      const colors=geo.attributes.color.array;
      const key=[...colors.subarray(jacket.start*3,jacket.end*3)].map(v=>Math.round(v*255)).join(',');
      assert(!unique.has(key),'Indistinguishable jacket '+id);unique.add(key);
    }
    for(const [pose,speed] of [['idle',0],['walk',1.3],['jog',2.7],['run',4.1],['sit',0],['rise',0]]){
      actor.play(speed?'walk':pose==='sit'?'sit':'idle');
      for(let i=0;i<(pose==='sit'?84:pose==='rise'?30:51);i++){
        actor.group.position.z+=speed/60;actor.update(1/60);
      }
      inspect(actor,pieces,pose);checked++;
      if(self&&pose==='idle'&&tier==='ultra'){
        const i=geo.userData.ranges.find(r=>r.part==='sleeveL').start;
        const was=geo.attributes.position.getX(i);
        geo.attributes.position.setX(i,NaN);
        assert.throws(()=>inspect(actor,pieces,pose),/Invalid deformed sleeveL/);
        geo.attributes.position.setX(i,was);
        if(pieces.gloves){
          const j=geo.userData.ranges.find(r=>r.part.startsWith('hand')).start;
          const color=geo.attributes.color.getX(j);
          geo.attributes.color.setX(j,.77);
          assert.throws(()=>inspect(actor,pieces,pose),/Bare skin through glove/);
          geo.attributes.color.setX(j,color);
        }
      }
    }
    if(tier==='ultra'){
      actor.setLod(1);checkCost(actor,'mid');
      actor.setLod(2);checkCost(actor,'far');
    }
    actor.dispose();
  }
  console.log('PASS',id);
}
assert.equal(checked,IDS.length*12);
console.log('PASS',checked,'poses. Peak triangles',Object.fromEntries(levels.map((k,i)=>[k,peak[i]])));
if(self)console.log('PASS all deliberately invalid sleeves and uncovered gloves rejected');

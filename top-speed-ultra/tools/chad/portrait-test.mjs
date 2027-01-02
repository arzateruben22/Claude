// node tools/chad/portrait-test.mjs
// Test the live actor, including the portion of the eye turn the neck
// hasn't covered yet. The stand-in only replaces the browser image decode.
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {load} from '../../tests/chad-load.mjs';

const {make}=await load();
const self=process.argv.includes('--self-test');
for(const [tier,lod] of [['ultra',0],['retro',0],['ultra',1]]){
  function check(person,fault=''){
    const suit=person.group.getObjectByName('Tailoring');
    const head=person.group.getObjectByName('Portrait');
    if(fault==='texture')suit.material.map=null;
    if(fault==='look')person.lookAt=()=>{};
    if(fault==='uv'){
      const start=suit.geometry.userData.ranges.find(r=>r.part==='neck').start;
      suit.geometry.attributes.uv.setXY(start,.011,.012);
    }

    assert(head.material.map && suit.material.map===head.material.map,'Must share the skin atlas');
    const neck=suit.geometry.userData.ranges.find(r=>r.part==='neck');
    const uv=suit.geometry.attributes.uv;
    assert(neck&&neck.end>neck.start);
    const onNeck=i=>i>=neck.start&&i<neck.end;
    for(let i=0;i<uv.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      if(onNeck(i))assert(u*2048>=1832&&u*2048<=2040&&v*1024>=12&&v*1024<=1012,'Neck outside its island');
      else assert(Math.abs(u-.011)<1e-6&&Math.abs(v-.012)<1e-6,'Dye contaminated by portrait');
    }
    const idx=suit.geometry.index.array;
    for(let i=0;i<idx.length;i+=3){
      const on=onNeck(idx[i]);
      assert(on===onNeck(idx[i+1])&&on===onNeck(idx[i+2]),'Triangle crosses the atlas');
    }
    const eyes=head.geometry.userData.ranges.filter(r=>r.part==='eye');
    const iris=head.geometry.attributes.uv;
    assert.equal(eyes.length,2);
    const mid=eyes.map(r=>Math.floor((r.start+r.end)/2));
    const base=mid.map(i=>iris.getX(i));
    const tick=n=>{for(let j=0;j<n;j++)person.update(1/60)};
    for(const dir of [1,-1]){
      person.lookAt(new Vector3(dir*1.1,1.72,2));
      tick(4);
      const lead=mid.map((i,j)=>(base[j]-iris.getX(i))*dir);
      assert(lead.every(x=>x>.002&&x<.009),'Wrong horizontal eye lead');
      tick(27);
      assert(mid.every((i,j)=>Math.abs(iris.getX(i)-base[j])<lead[j]*.65),'Iris did not settle');
      person.lookAt(null);
      tick(23);
      assert.deepEqual(mid.map(i=>iris.getX(i)),base);
    }
    console.log('PASS',tier,lod,'shared portrait, neck and clothing UVs, eye lead both ways, recenter');
  }
  function trial(fault){
    const person=make(tier,undefined,lod);
    try{check(person,fault)}finally{person.dispose()}
  }
  trial();
  if(self&&tier==='ultra'&&lod===0){
    assert.throws(()=>trial('texture'),/share the skin atlas/);
    assert.throws(()=>trial('uv'),/Neck outside/);
    assert.throws(()=>trial('look'),/eye lead/);
    console.log('PASS injected texture, UV and frozen gaze faults rejected');
  }
}

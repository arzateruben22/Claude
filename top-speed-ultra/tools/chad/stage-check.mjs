// node tools/chad/stage-check.mjs docs/chad/review/rooftop/phone --self-test
// Verify the --phone capture at DPR 1. A reselected actor cannot count as
// a successful first appearance. The wide menu is a scrollable viewport.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const dir=process.argv[2];
const report=JSON.parse(readFileSync(join(dir,'capture.json'),'utf8'));
function picture(name,width,height){
  const image=readFileSync(join(dir,name+'.png'));
  assert.equal(image.toString('hex',0,8),'89504e470d0a1a0a');
  assert.equal(image.readUInt32BE(16),width);
  assert.equal(image.readUInt32BE(20),height);
}
function portrait(p){
  assert(p?.newPortrait&&p.loaded&&p.width===320&&p.height===400,'Incorrect portrait');
}
function check(r){
  assert(r.complete&&r.mode==='picker'&&r.dpr===1&&!r.preload,'Expected a complete cold phone selection');
  assert.deepEqual(r.errors,[]);
  assert(['ultra','retro'].includes(r.model));
  const ultra=r.model==='ultra';
  const driver=(info)=>{
    assert(info.state==='ready'&&info.shown===1&&info.found.length===1,'Expected one replacement on first selection');
    const m=info.found[0];
    assert(m.name==='cast:chad'&&m.tris===r.stage.tris&&m.tris>0&&m.tris<=(ultra?45000:15000),'Unexpected driver geometry');
    assert(m.meshes>0&&m.meshes<=(ultra?4:2),'Mesh budget');
  };
  driver(r.preflight);
  assert(r.stage.id==='chad'&&r.stage.lod===0);
  assert.deepEqual(r.phone.map(p=>p.name),['menu','first-selection','picker','picker-wide']);
  for(const p of r.phone){
    const wide=p.name==='picker-wide';
    assert(p.state==='ready'&&p.portraitReady);
    assert(p.width===(wide?844:390)&&p.height===(wide?390:844),'Incorrect phone orientation');
    portrait(p.menu);
    if(p.name!=='menu'){
      assert.equal(p.selected,'chad');
      assert.equal(p.cards.length,1);
      portrait(p.cards[0]);
    }
    picture(p.name,p.width,p.height);
  }
  assert.deepEqual(r.frames.map(f=>f.name),['chad-three-quarter','chad-side','chad-back','chad-front']);
  for(const p of r.frames){
    driver(p.geometry);
    picture(p.name,640,880);
  }
}
check(report);
console.log(report.model,'one cold selection, loaded 320 x 400 portrait, both phone orientations, four camera angles,',
  report.stage.tris,'triangles,',report.preflight.found[0].meshes,'meshes');
if(process.argv.includes('--self-test')){
  for(const [edit,reason] of [
    [r=>r.preflight.found=[],/first selection/],
    [r=>r.phone[0].menu.newPortrait=false,/Incorrect portrait/],
    [r=>r.phone[3].width=390,/orientation/],
    [r=>r.frames[2].geometry.found[0].tris++,/geometry/]
  ]){
    const clone=structuredClone(report);edit(clone);
    assert.throws(()=>check(clone),reason);
  }
  console.log('Rejected late substitution, stale portrait, wrong orientation and changed back-view geometry.');
}

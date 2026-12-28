// CPU only. Look away while crossing the forecourt, then turn toward the bartender.
import {build} from 'esbuild';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const {outputFiles} = await build({stdin:{resolveDir:process.cwd(),contents:`
  export * as T from 'three';
  export {Kit} from './src/onfoot/lot57/geom';
  export {buildVenue} from './src/onfoot/lot57/venue';
  export {ColliderSet} from './src/onfoot/lot57/collide';
  export {PeopleView} from './src/onfoot/lot57/crowdview';
`},write:false,bundle:true,format:'esm',platform:'node',loader:{'.webp':'dataurl','.glb':'dataurl'}});
const {T,Kit,buildVenue,ColliderSet,PeopleView} = await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

test('turning back to a staff member immediately respects the new window or wall on all five occlusion phases',()=>{
  // Only the contact-shadow canvas needs a DOM. No WebGL context or rendering.
  globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
  const mat=new T.MeshBasicMaterial(), hall=buildVenue(new Kit(),new Proxy({},{get:()=>mat}));
  const set=new ColliderSet();set.add(...hall.colliders,...hall.openOnly);set.rebuild();
  const bar=hall.counters.find(s=>s.id==='bar');
  const view=new PeopleView({capabilities:{maxTextureSize:2048}},'low',1);
  const cam=new T.PerspectiveCamera(75,390/844,.05,200);
  const n={id:1,p:{group:new T.Group()},x:bar.staff.x,y:0,z:bar.staff.z,ox:0,oz:0,
    seeX:bar.x+bar.side*.3,heading:0,cells:[0,-1],shown:true,rep:'off',occlK:0,occl:false};
  let rays=0;
  view.occluded=(x,z,tx,tz)=>{
    rays++;return set.ray(x,z,tx,tz,o=>o.tall&&o.tag!=='glass'&&o.tag!=='car'&&!o.see&&!(o.k==='circ'&&o.r<.5))<1;
  };
  const frame=(x,facing)=>{
    cam.position.set(x,1.6,-46);cam.lookAt(facing?n.x:x,1.4,facing?n.z:-80);cam.updateMatrixWorld();
    view.allot([n],cam,{calls:0,tris:0},2);return n.rep!=='off';
  };
  const errors=[];
  for(const tier of ['low','high','ultra']){
    view.setTier(tier);
    for(const [x,expect] of [[-42,true],[-37.8,false]])for(let phase=0;phase<5;phase++){
      const other=expect?-37.8:-42;
      frame(other,true);n.occlK=phase;
      assert.equal(frame(x,false),false);
      if(frame(x,true)!==expect)errors.push({tier,x,phase});
      const start=rays;for(let i=0;i<10;i++)frame(x,true);
      assert.equal(rays-start,2,'keep the staggered five-frame cadence once visible');
    }
  }
  console.log('stale first draws',errors.length,'of 30');
  assert.deepEqual(errors,[]);
  view.dispose();
});

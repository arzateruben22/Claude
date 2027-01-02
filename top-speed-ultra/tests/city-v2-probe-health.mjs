// No renderer or GPU. Test the after-shot reader with controlled float samples.
import assert from 'node:assert/strict';
import {Vector3,Matrix4} from 'three';
import {probeHealth} from '../tools/city-v2/probe-health.mjs';
let target=null,face=4,level=2,mode='clean',reads=0;
const p={out:{width:5,height:3},cube:{width:2,height:2},stats:{on:true,cycles:2},
  step:4,seq:[3,4,0,1,5,2],centre:new Vector3(-.2,1.05,.3)};
const gl={
  FRAMEBUFFER_COMPLETE:1,NO_ERROR:0,checkFramebufferStatus:()=>1,getError:()=>0,
  readPixels(_x,_y,w,h,_format,_type,b){
    reads++;assert.equal(w,target.width);assert.equal(h,target.height);
    b.fill(1);
    if(mode==='poison'&&target===p.cube&&face===1)b[5]=NaN;
    if(mode==='negative'&&target===p.out)b[5]=-Infinity;
    if(mode==='throw')throw Error('lost');
  }
};
const r={getContext:()=>gl,getRenderTarget:()=>target,getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>level,
  setRenderTarget(t,f,l){target=t;face=f;level=l}};
const city={group:{matrix:new Matrix4().makeTranslation(7800,0,8400)}};
globalThis.window={__game:{renderer:r,probe:p,city}};
function run(fn=probeHealth){reads=0;try{return fn()}finally{assert.deepEqual([target,face,level],[null,4,2])}}
let h=run();assert.equal(reads,2);assert.equal(h.latest.index,1);assert.equal(h.latest.bad,0);
assert.deepEqual(h.streetCentre,[-7800.2,1.05,-8399.7]);assert.deepEqual(h.centre,[-.2,1.05,.3]);
mode='poison';
h=run();assert.equal(reads,7);assert.equal(h.cube.length,6);assert.equal(h.cube[1].bad,1);
assert.deepEqual(h.latest.first,[1,0]);assert.deepEqual(h.latest.firstRGB,[1,'NaN',1]);
mode='negative';
h=run();assert.equal(h.map.bad,1);assert.deepEqual(h.map.firstRGB,[1,'-Infinity',1]);
mode='clean';p.step=0;h=run();assert.equal(reads,7);assert.equal(h.cube.length,6);
mode='throw';assert.throws(()=>run(),/lost/);
console.log('PASS conditional cube inspection, RGB nonfinites, recentered position, target restoration');

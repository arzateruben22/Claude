// Run with node check.mjs. Synthetic WebGL call replay only, no browser.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {contextInit} from './contexts.mjs';

const handlers=new Map();
class GL {
  constructor(venue=false){
    this.lost=false;
    this.events=new Map();
    this.canvas={width:1,height:1,isConnected:true,id:venue?'view':'game',
      closest:()=>venue&&this.canvas.isConnected?{}:null,
      addEventListener:(name,f)=>this.events.set(name,f)};
  }
  getContextAttributes(){return {antialias:false}}
  isContextLost(){return this.lost}
  bindTexture(){}texImage2D(){}texImage3D(){}texStorage2D(){}deleteTexture(){}
  bindBuffer(){}bufferData(){}deleteBuffer(){}
  bindRenderbuffer(){}renderbufferStorage(){}deleteRenderbuffer(){}
  lose(event=true){
    this.lost=true;
    if(!event)return;
    const e={target:this.canvas};
    if(this.canvas.isConnected)handlers.get('webglcontextlost')?.(e);
    this.events.get('webglcontextlost')?.(e);
  }
}
const window={WebGL2RenderingContext:GL,addEventListener:(name,f)=>handlers.set(name,f)};
window.window=window;
vm.runInNewContext(contextInit.content,window);
const orig=window.__gpuMem;
vm.runInNewContext(contextInit.content,window);
assert.equal(orig,window.__gpuMem,'reinstalled the stock model');
const rows=[];
const sample=label=>{
  const {raw,live,errors,totalLost,active}=window.__gpuOwners.snap();
  assert.equal(errors,0);
  assert.equal(JSON.stringify(raw),JSON.stringify(orig.snap()),'changed stock reading');
  rows.push([label,raw.nTex,live.nTex,raw.bytes,live.bytes,raw.lost,totalLost]);
  return {raw,live,active};
};
function placeholders(gl){
  for(const [type,target,n] of [[3553,3553,1],[34067,34069,6],[35866,35866,1],[32879,32879,1]]){
    gl.bindTexture(type,{});
    for(let k=0;k<n;k++){
      if(type===35866||type===32879)gl.texImage3D(target,0,6408,1,1,1,0,6408,5121,null);
      else gl.texImage2D(target+k,0,6408,1,1,0,6408,5121,null);
    }
  }
}
const add=(gl,n)=>{const t={};gl.bindTexture(3553,t);gl.texStorage2D(3553,1,32856,n,n);return t};
const game=new GL();add(game,2);
const start=sample('Drive only');assert.equal(start.live.bytes,28);
const a=new GL(true);placeholders(a);
let got=sample('Venue defaults');
assert.equal(got.live.bytes-start.live.bytes,48);assert.equal(got.live.nTex,5);
assert.deepEqual(Array.from(got.active,v=>v.role),['game','venue']);
add(a,16);a.deleteTexture(add(a,8));
a.bindBuffer(34962,{});a.bufferData(34962,128,35044);
a.bindRenderbuffer(36161,{});a.renderbufferStorage(36161,32856,16,16);
a.canvas.isConnected=false;
got=sample('Detached, still live');assert.equal(got.raw.bytes,got.live.bytes);
a.lose();
got=sample('Detached, context lost');assert.equal(got.live.bytes,28);assert.equal(got.raw.nTex,6);assert.equal(got.raw.lost,0);
assert.equal(got.live.nRb+got.live.nBuf,0);assert.equal(got.raw.nRb+got.raw.nBuf,2);
const b=new GL(true);placeholders(b);b.lose();
got=sample('Different attached context lost');assert.equal(got.raw.nTex,0);assert.equal(got.live.nTex,1);
const c=new GL(true);placeholders(c);c.lose(false);
got=sample('Lost without event');assert.equal(got.live.nTex,1);assert.equal(got.raw.nTex,4);
console.log('Synthetic only. Stock and context-aware current counts and bytes.');
console.table(rows.map(([caseName,stockTex,liveTex,stockBytes,liveBytes,stockLost,seenLost])=>({caseName,stockTex,liveTex,stockBytes,liveBytes,stockLost,seenLost})));
console.log('PASS double install, placeholders, explicit delete, detached-but-live, detached loss, attached loss, lost without event');

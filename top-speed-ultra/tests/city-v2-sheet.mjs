// From the game root, pass the path to an isolated assembly as the first argument.
// Synthetic canvas, checks placement and bounds only. No GL or font rendering.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'esbuild';
const dir=resolve(process.argv[2]||'.'),api=await build({
  stdin:{resolveDir:resolve(dir,'src/game/anaheim'),contents:`
    export {paintHarborSheet,harborPanel,DOTS} from './HarborPanels'
    export {paintLimits} from './GridSigns'
    export {finishOf} from './city-v2/Harbor'
  `},write:false,bundle:true,format:'cjs',platform:'node',define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b){
    b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
  }}]
});
globalThis.__allStreets=true;
const m={};new Function('module',api.outputFiles[0].text)(m);
const {paintHarborSheet,harborPanel,DOTS,paintLimits,finishOf}=m.exports;
const read=k=>JSON.parse(readFileSync(resolve(dir,'src/data/anaheim/'+k+'.json'),'utf8'));
const labels=read('harbor-v2').lots.map(finishOf).filter(l=>l.legend);
assert.equal(labels.length,6);
const arcs=[],texts=[],rects=[];
const ctx=new Proxy({
  fillText:(...v)=>texts.push(v),arc:(...v)=>arcs.push(v),
  fillRect:(...v)=>rects.push(v),getImageData:(x,y,w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4).fill(255)})
},{get:(obj,k)=>obj[k]??(()=>{})});
const limits=paintLimits(ctx,read('drive').speedLimits),oldRects=rects.splice(0);
texts.length=0;
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const picture=new Uint8ClampedArray(4*1024*1024),texture={image:{width:1024,height:1024,data:picture}};
assert.equal(paintHarborSheet(texture,new Map([...limits,[95,280]]),labels),false,'future limit slot overlap');
assert.equal(paintHarborSheet(texture,limits,labels),true);
assert(texture.needsUpdate);
assert.equal(arcs.length,20);assert.equal(texts.length,6);
for(let y=0;y<1024;y++)for(let x=0;x<1024;x++)if(picture[4*(x+y*1024)]){
  assert(y>=800&&y<880&&!oldRects.some(([u,v,w,h])=>x>=u&&x<u+w&&y>=v&&y<v+h));
}
for(let slot=0;slot<=DOTS;slot++){
  const p=[],uv=[];
  harborPanel({points:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],slot},p,uv);
  assert.equal(p.length,18);assert.equal(uv.length,12);
  const [l,b,r,, ,t]=uv.map((v,i)=>i%2?(1-v)*1024-800:v*1024-300);
  if(slot===DOTS)for(const [x,y,d] of arcs)assert(l<x-d&&x+d<r&&t<y-d&&y+d<b);
  else {
    const [text,x,y,w]=texts[slot];
    assert.equal(text,labels[slot].legend);
    assert(x-.5*w>l&&x+.5*w<r&&y>t&&y<b);
    assert.equal(rects[slot+1][0],l-1);
    assert.equal(rects[slot+1][1],t-1);
  }
}
console.log('PASS',limits.size,'existing speed values, unsafe future layout rejected, 6 names, 20 tactile marks per patch, all UVs and existing atlas bounds.');

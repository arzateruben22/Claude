// Node 24 from the assembled game folder. No GL, scene or font rendering.
// node tests/city-v2-sheet-retry.mjs [--src=.]
// Use StreetLights with only Harbor plates. Simulate the clear placeholder
// atlas and the browser refusing a temporary drawing surface, while parked.
import assert from 'node:assert/strict';
import {transform} from 'esbuild';
import * as THREE from 'three';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const option=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d;
const base=option('src','.'),overlay=option('overlay','');
const read=name=>{
 const file='src/game/'+name+'.ts';
 return readFileSync(overlay&&existsSync(resolve(overlay,file))?resolve(overlay,file):resolve(base,file),'utf8');
};
function clip(name,start,end){
 const text=read(name),a=text.indexOf(start),b=end?text.indexOf(end,a):text.length;
 assert(a>=0&&b>a);
 return text.slice(a,b);
}
const {code}=await transform([
 clip('render/own-pixels','export function ownCanvas','/** thousands'),
 clip('render/own-pixels','const through =','let later:'),
 clip('anaheim/HarborPanels','export interface Legend'),
 clip('anaheim/Banners','export function bannerPanels'),
 clip('anaheim/Signals','export class StreetLights')
].join('\n').replace(/^export /gm,''),{loader:'ts',target:'es2022'});
let clock=0,calls=0,refused=true;
const ctx=new Proxy({getImageData:(x,y,width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4).fill(255)})},
 {get:(o,k)=>o[k]??(()=>{})});
const noop=()=>{},deps={THREE,STREETS_CLOSED:false,performance:{now:()=>clock},
 document:{createElement:()=>({getContext:()=>{calls++;return refused?null:ctx}})},
 lampPhase:()=>0,roadblockSigns:noop,courtGuideNames:noop,key:noop,CLAUDINA:0};
const Lights=new Function(...Object.keys(deps),code+';return StreetLights')(...Object.values(deps));
const labels=Array.from({length:6},(_,i)=>({legend:'Bay '+i,trim:0x314453}));
const panels=labels.map((_,slot)=>({harbor:{labels,legends:labels,slot,points:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]]}}));
const banners=new Map([[-53050,panels]]);
const image=w=>({width:w,height:w,data:new Uint8ClampedArray(4*w*w)});
function lights(){
 return Object.assign(Object.create(Lights.prototype),{active:[],ramps:[],limits:new Map(),grid:new Map(),graph:{gates:[]},
  atlas:new THREE.Texture(image(1)),plates:new THREE.Mesh(),sheetReady:false,
  bulbs:{instanceMatrix:{},instanceColor:{},material:{dispose:noop},geometry:new THREE.BufferGeometry(),dispose:noop}});
}
const s=lights();
s.update(new Map(),banners);
assert(!s.plates.visible);
s.atlas.image=image(1024);
for(clock=0;clock<2000;clock+=16)s.animate(0);
assert(!s.plates.visible);
assert(calls<6,'canvas requested every tick');
const blocked=calls;
refused=false;
for(;clock<11500;clock+=16)s.animate(0);
console.log({blocked,calls,visible:s.plates.visible,vertices:s.plates.geometry.getAttribute('position').count});
assert(s.plates.visible,'signs failed to recover without a tile crossing');
assert.equal(calls,blocked+1);
assert.equal(s.plates.geometry.getAttribute('position').count,36);
assert.equal(s.atlas.version,1);
s.dispose();
for(const action of ['leave','dispose']){
 const lost=lights();
 lost.update(new Map(),banners);
 lost.atlas.image=image(1024);
 if(action==='leave')lost.update(new Map(),new Map());else lost.dispose();
 clock+=10000;lost.animate(0);
 assert(!lost.plates.visible);
 assert.equal(calls,blocked+1);
}
console.log('Late and refused canvases recovered while parked. Leaving or disposing cancelled all retries.');

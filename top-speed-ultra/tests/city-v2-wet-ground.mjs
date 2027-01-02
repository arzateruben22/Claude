// node tests/city-v2-wet-ground.mjs [--src=tests/out/city-v2/service52]
// The control should FAIL on reflective bare dirt. The only synthetic input
// is a uniform red reflection texture. All surfaces and shading are in game.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {openBrowser} from '../tools/city-v2/boot.mjs';

const src=process.argv.find(x=>x.startsWith('--src='))?.slice(6)??'.';
const result=await build({stdin:{resolveDir:resolve(src),contents:`
import * as T from 'three';
import {tile,streetMaterial,cityLook} from './src/game/anaheim/StreetMesh';
import {StreetGraph,TILE} from './src/game/anaheim/StreetGraph';
import {approachHarbor} from './src/game/anaheim/city-v2/HarborLoader';
window.measure=async()=>{
 await approachHarbor(-7879,-8414);
 const renderer=new T.WebGLRenderer({antialias:false});
 renderer.setSize(96,96);
 const look=cityLook(()=>true),scene=new T.Scene(),graph=new StreetGraph(),
   mat=streetMaterial({value:1},{value:true},look),mesh=tile(graph,-49*TILE,-53*TILE,mat,[],false,[],true);
 scene.add(mesh,new T.AmbientLight(0xffffff,.3));
 const cam=new T.OrthographicCamera(-.35,.35,.35,-.35,.01,20);
 cam.up.set(0,0,-1);
 const gl=renderer.getContext();
 const data=new Uint8Array([0,0,0,255]),tex=new T.DataTexture(data,1,1);
 look.mirror.value=tex;look.mirrorOn.value=1;
 look.mirrorM.value.set(0,0,0,.5,0,0,0,.5,0,0,0,0,0,0,0,1);
 look.dusk.value=1;
 function read(red){
   data[0]=red;tex.needsUpdate=true;renderer.render(scene,cam);
   const pixels=new Uint8Array(64*64*4);
   gl.readPixels(16,16,64,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   if(gl.getError()!==gl.NO_ERROR)throw Error('GL readback');
   return pixels;
 }
 function check(x,z){
   cam.position.set(x,4,z);cam.lookAt(x,0,z);look.cam.value.copy(cam.position);
   const cast=new T.Raycaster(cam.position,new T.Vector3(0,-1,0));
   const {point,face}=cast.intersectObject(mesh,false)[0];
   const ix=face.a,attrs=mesh.geometry.attributes;
   const out={x,z,height:+point.y.toFixed(4),normal:attrs.normal.getY(ix),code:attrs.paving.getX(ix)};
   for(const k of [0,1]){
     look.wet.value=k;
     const a=read(0),b=read(255);
     let sum=0;
     for(let i=0;i<a.length;i+=4)sum+=Math.abs(a[i]-b[i]);
     out[k?'wet':'dry']=+(sum/4096).toFixed(2);
   }
   return out;
 }
 const scan=[-8418.55,-8421.7,-8424.2,-8426.3].map(z=>check(-7818.5,z));
 if(!mesh.userData.harborDetail||gl.isContextLost())throw Error('Missing surveyed tile');
 renderer.dispose();
 return scan;
};`},bundle:true,write:false,format:'iife',define:{'import.meta.env':'{}'},
plugins:[{name:'raw',setup(b){b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined)}}]});
const browser=await openBrowser();
try{
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,150))});
 await page.evaluate(()=>{window.__allStreets=true});
 await page.addScriptTag({content:result.outputFiles[0].text});
 const scans=await page.evaluate(()=>window.measure());
 console.table(scans);
 assert.deepEqual(errors,[]);
 assert(scans.every(s=>s.dry===0),'mirror on dry surface');
 assert(scans[0].code>=8&&scans[0].wet>5,'wet through lane lost reflection');
 const dirt=scans.filter(s=>s.height===-.10&&s.code===0);
 assert(dirt.length===2,'turf coverage');
 assert(dirt.every(s=>s.wet===0),'bare ground reflected the mirror');
 assert(scans[1].code<0&&scans[1].wet>0&&scans[1].wet<.70*scans[0].wet,'concrete must scatter more than asphalt');
}finally{await browser.close()}

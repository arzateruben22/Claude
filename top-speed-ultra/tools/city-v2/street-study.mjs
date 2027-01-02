// Fast inspection of a block with its actual StreetMesh buffers and material.
// This is a lighting study with fixed studio lights and no game systems.
// The only source for proof plates and performance is camera.mjs.
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';
const flag=(k,d)=>process.argv.find(x=>x.startsWith('--'+k+'='))?.split('=')[1]||d;
const dir=resolve('tests/out/city-v2',flag('out','study'));
mkdirSync(dir,{recursive:true});
const sight=process.argv.includes("--approach-row");
const script=await build({stdin:{resolveDir:resolve(flag('src','.')),contents:`
import * as T from 'three';
import {StreetLights} from './src/game/anaheim/Signals';
import {StreetGraph,TILE} from './src/game/anaheim/StreetGraph';
import {Kit} from './src/game/anaheim/Kit';
import {Trees} from './src/game/anaheim/Trees';
import {Planting} from './src/game/anaheim/Planting';
import {tile,streetMaterial,cityLook} from './src/game/anaheim/StreetMesh';
import { approachHarbor } from './src/game/anaheim/city-v2/HarborLoader';
window.streetReady=(async()=>{
await approachHarbor(-7879,-8414);
const graph=new StreetGraph(),r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
r.setSize(1080,540);r.toneMapping=T.ACESFilmicToneMapping;
document.body.appendChild(r.domElement);
const scene=new T.Scene(),cam=new T.PerspectiveCamera(51,2,.14,${sight?510:290}),
  n={value:0},look=cityLook(()=>true),ultra={value:${flag('tier','ultra')==='ultra'}},
  mat=streetMaterial(n,ultra,look);
look.retro.value=ultra.value?0:1;
const hemi=new T.HemisphereLight(),sun=new T.DirectionalLight();
scene.add(hemi,sun);
const detail=${flag('kit','on')==='on'},tiles=new Map(),banners=new Map(),approaches=new Map();
const plants=detail?new Planting({...look,sunColor:{value:sun.color}}):null;
const trees=detail?new Trees({night:n,look}):null;
const kit=detail?new Kit({night:n,detail:ultra,look,signs:{value:null}}):null;
if(kit)scene.add(kit.group,plants.group,trees.group);
for(let j=${sight?-56:-54};j<=-53;j++)for(let i=-50;i<=-49;i++) {
 const group=[],signs=[],id=i+1000*j;
 const mesh=tile(graph,i*TILE,j*TILE,mat,group,false,signs,ultra.value);
 approaches.set(id,group);banners.set(id,signs);
 scene.add(mesh);tiles.set(i+1000*j,mesh);
 console.log('tile',i,j,mesh.geometry.index.count/3,mesh.userData.harborDetail);
}
// These plates share the actual street sheet, including Retro static signs.
const lights=new StreetLights(graph,n,look.day);
lights.update(approaches,banners);
lights.animate(1);
scene.add(lights.group);
const labels=[...banners.values()].flat().filter(b=>b.harbor?.legends);
if(!ultra.value && (!labels.length || !lights.sheetReady))throw Error("Missing Retro street sheet");
console.log('Street sheet',labels.length,'Retro sign plates');
window.view=(v,t,shrubs=true,seconds=0,motion=1)=>{
  look.clock.value=seconds;look.motion.value=motion;
  let d=t==='noon',night=t==='night'||t==='wet';
  look.dusk.value=d?0:night?1:.48;look.wet.value=t==='wet'?1:0;n.value=d?0:night?1:.26;
  scene.background=new T.Color(d?0x9fc7df:night?0x1a2243:0xde9c8b);
  scene.fog=new T.Fog(scene.background,${sight?170:55},${sight?480:245});
  hemi.color.set(d?0xe1efff:night?0x909aca:0xd7dbff);
  hemi.groundColor.set(night?0x4a3954:0xcb9976);
  hemi.intensity=d?1.8:night?.51:1.31;
  sun.color.set(d?0xffeed4:night?0xb8d9ff:0xffc18a);sun.intensity=d?3.1:night?.16:2.42;
  sun.position.set(-.95,d?1.3:.32,.62);
  look.sun.value.copy(sun.position).normalize();
  look.sky.value.copy(scene.background);look.haze.value.copy(scene.background);
  cam.position.fromArray(v);cam.lookAt(v[3],v[4],v[5]);look.cam.value.copy(cam.position);
  if(kit) {
    const [x,,z]=v,near=()=>true;
    const chunks=[...tiles].map(([id,m])=>[id,m.userData.kit]);
    kit.crowdShadows=!night;
    kit.compact(chunks,near,ultra.value,x,z);kit.people(chunks,near,ultra.value,x,z);
    plants.update(tiles,Math.floor(x/TILE),Math.floor(z/TILE));
    plants.group.getObjectByName('anaheim-shrubs').visible=shrubs;
    trees.shadows=!night;
    trees.place([...tiles.values()].map(m=>m.userData.trees),x,z,ultra.value);
  }
  r.render(scene,cam);
  return [r.info.render.triangles,r.info.render.calls,r.domElement.toDataURL('image/png')];
};
})();`},bundle:true,format:'iife',write:false,define:{'import.meta.env':'{}'},plugins:[{name:'raw',setup(b){
 b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
}}]});
const views={
 hatch:[-7818.16,1.6,-8429.38,-7822.85,1.75,-8430.79],
 hatchwalk:[-7816.37,1.69,-8424.09,-7822.83,1.9,-8430.61],
 passage:[-7856.81,1.52,-8484.65,-7841.68,1.42,-8484.88],
 gallery:[-7854.54,1.58,-8506.83,-7850.81,1.97,-8498.33],
 veranda:[-7898,1.55,-8430,-7909,2.8,-8436],
 court:[-7922.41,1.66,-8428.11,-7910.36,2.39,-8436.96],
 hall:[-7956.6,1.66,-8426.9,-7956.23,2.51,-8437.4],
 market:[-7866.63,1.69,-8378.2,-7859.3,2.01,-8374.61],
 oranges:[-7861.92,1.24,-8376.4,-7859.8,1.22,-8374.],
 awning:[-7860,1.57,-8441.7,-7845,1.95,-8440.4],
 gate:[-7857.1,1.64,-8461.6,-7849.9,2.02,-8471.9],
 steps:[-7858.1,1.53,-8484.66,-7850,1.6,-8492.81],
 west:[-7819.57,2.25,-8418.58,-7858,2.5,-8434],
 glass:[-7850.1,1.4,-8438.03,-7846,1.62,-8438.4],
 booth:[-7852.33,1.68,-8438.24,-7846,1.83,-8438.4],
 lot:[-7839.77,1.46,-8466.96,-7829.8,1.34,-8461.09],
 apron:[-7836.6,1.23,-8457.3,-7828.4,1.06,-8461.3],
 counter:[-7847.23,1.63,-8468.08,-7847.3,1.74,-8473],
 pendant:[-7841.41,1.34,-8469.92,-7845.02,2.61,-8470.96],
 desk:[-7849.9,1.7,-8468.97,-7846.34,1.69,-8473.04],
 lobby:[-7854.6,1.7,-8463.01,-7846,2.6,-8472],
 diner:[-7868,1.7,-8426,-7835,3.8,-8440],
 approach:[-7869.2,2.25,-8454.5,-7846.1,1.23,-8475.2],
 checkin:[-7868.9,1.45,-8478.1,-7847.5,1.23,-8486.5],
 north:[-7874.7,1.76,-8495.1,-7878,7.2,-8651],
 boulevard:[-7878.5,2.1,-8437,-7879,5.7,-8526],
 driveway:[-7868.5,1.46,-8444.9,-7855,.32,-8453.3],
 verge:[-7869,9.7,-8469.4,-7855,.02,-8469.4],
 motel:[-7864,1.7,-8454,-7837,3.7,-8480],
 junction:[-7871,1.64,-8398,-7874,3.6,-8444],
 inn:[-7885,1.64,-8423,-7939,5.1,-8445],
 south:[-7870,1.7,-8419,-7880,3.4,-8378],
};
const browser=await chromium.launch({executablePath:process.env.CITY_CHROME||undefined,
 args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-watchdog','--ignore-gpu-blocklist']});
try {
 const errors=[];
 const page=await browser.newPage();
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());console.log(m.text().slice(0,140))});
 page.on('pageerror',e=>{errors.push(String(e));console.error(String(e).slice(0,380))});
 writeFileSync(dir+'/index.html','<!doctype html><meta charset="utf-8"><body><script>window.__allStreets=true;</script><script src="study.js"></script>');
 writeFileSync(dir+'/study.js',script.outputFiles[0].contents);
 await page.goto(pathToFileURL(dir+'/index.html').href,{timeout:360000});
 await page.evaluate(()=>window.streetReady);
 for(const t of flag('lights','golden,night,noon,wet').split(','))for(const key of Object.keys(views)){
   if(!new RegExp(flag('match','.*')).test(key+'-'+t))continue;
   const [tris,calls,url]=await page.evaluate(([v,t])=>window.view(v,t),[views[key],t]);
   if(errors.length)throw Error(errors.join(' ').slice(-600));
   writeFileSync(dir+'/'+key+'-'+t+'.png',Buffer.from(url.split(',')[1],'base64'));
   console.log(key,t,tris,calls);
   if(process.argv.includes('--interior-motion')){
     for(const [label,time,motion] of [['second',1.25,1],['held',0,0],['held-later',1.25,0]]){
       const [count,draws,frame]=await page.evaluate(([v,t,time,m])=>window.view(v,t,true,time,m),[views[key],t,time,motion]);
       if(count!==tris||draws!==calls||errors.length)throw Error('Motion changed scene cost or shader errors '+errors.join(' '));
       writeFileSync(dir+'/'+key+'-'+t+'-'+label+'.png',Buffer.from(frame.split(',')[1],'base64'));
     }
   }
   if(process.argv.includes('--isolate-shrubs')){
     const [,,control]=await page.evaluate(([v,t])=>window.view(v,t,false),[views[key],t]);
     if(errors.length)throw Error(errors.join(' ').slice(-600));
     writeFileSync(dir+'/'+key+'-'+t+'-no-shrubs.png',Buffer.from(control.split(',')[1],'base64'));
   }
 }
}finally{await browser.close()}

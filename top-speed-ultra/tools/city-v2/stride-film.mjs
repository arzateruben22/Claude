// node tools/city-v2/stride-film.mjs --src=tests/out/city-v2/walk20 --out=walk-review
// Orthographic motion study. Both panels use the game's own crowd mesh,
// shader and dress. A fixed grid stays put under both pairs of shoes.
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=')[1]??d;
const out=resolve('tests/out/city-v2',arg('out','walk-review'));
mkdirSync(out,{recursive:true});
const {outputFiles}=await build({stdin:{resolveDir:resolve(arg('src','.'),'src/game/anaheim'),contents:`
import * as T from 'three';
import {crowdGeometry,wardrobe,crowdMaterial,crowdBits,dressCode,crowdTarget} from './Crowd';
const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
const w=864,h=340;
r.setSize(w,h);
r.toneMapping=T.ACESFilmicToneMapping;
const cam=new T.OrthographicCamera(-3.06,3.06,1.204,-1.204,.1,22);
const scene=new T.Scene(),clock={value:0};
scene.background=new T.Color(0xc7d4dc);
const hemi=new T.HemisphereLight(0xfff4e3,0x827473,2.2),key=new T.DirectionalLight(0xffefd4,2.2);
key.position.set(-1,3,1);scene.add(hemi,key);
cam.position.set(-7,1.40,2.35);
cam.lookAt(0,.94,1.55);
const look={motion:{value:1},clock,retro:{value:0},rain:{value:0},dusk:{value:0}};
const geo=crowdGeometry(),mat=crowdMaterial({night:{value:0},look}),person=new T.InstancedMesh(geo,mat,1);
const outfit=wardrobe(k=>.5+.5*Math.sin(7*217.43+k*179.71),7,0);
geo.setAttribute('kitInfo',new T.InstancedBufferAttribute(new Float32Array([crowdBits(0,false,true,true,outfit),3.1,0,0]),4));
person.setColorAt(0,new T.Color(dressCode(outfit),0,0));person.frustumCulled=false;
person.onBeforeRender=crowdTarget;scene.add(person);
const grid=new T.GridHelper(18,36,0x637080,0x96a7b6);
grid.position.z=1.55;scene.add(grid);
const plane=new T.Mesh(new T.PlaneGeometry(30,30),new T.MeshBasicMaterial({color:0xb6c4cc}));
plane.rotation.x=-Math.PI/2;plane.position.y=-.005;scene.add(plane);
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
canvas.width=w;canvas.height=2*(h+42);
const m=new T.Matrix4();
window.draw=(i)=>{
 clock.value=(i/30+.6)%(2*(1.2+3.1/1.15));
 for(let j=0;j<2;j++){
   // The upper walker uses the unchanged branch outside the survey.
   const anchor=j?-7849:0,z=j?-8449:0;
   person.setMatrixAt(0,m.makeTranslation(anchor,0,z));person.instanceMatrix.needsUpdate=true;
   person.position.set(-anchor,0,-z);
   r.render(scene,cam);
   const y=j*(h+42);
   ctx.drawImage(r.domElement,0,y+42);
   ctx.fillStyle='#0d1926';ctx.fillRect(0,y,w,42);
   ctx.fillStyle=j?'#62e8ce':'#e6edf3';ctx.font='bold 18px sans-serif';
   ctx.fillText(j?'HARBOR    /    REVISED WALK':'ORIGINAL WALK',22,y+28);
   ctx.fillStyle='#afc3d8';ctx.font='16px sans-serif';
   ctx.fillText('3.1 m     •     30 fps',w-166,y+28);
 }
 return canvas.toDataURL('image/png');
};`},bundle:true,write:false,format:'iife',define:{'import.meta.env':'{}'}});
const chrome=await chromium.launch({executablePath:process.env.CITY_CHROME||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const errors=[];
try{
 const page=await chrome.newPage();
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
 page.on('pageerror',e=>errors.push(String(e)));
 await page.evaluate(()=>window.__allStreets=true);
 await page.addScriptTag({content:outputFiles[0].text});
 for(let i=0;i<234;i++){
   const path=out+'/'+String(i).padStart(3,'0')+'.png';
   if(existsSync(path))continue;
   const frame=await page.evaluate(i=>window.draw(i),i);
   if(errors.length)throw Error(errors.join(' ').slice(-800));
   writeFileSync(path,Buffer.from(frame.split(',')[1],'base64'));
   if(i%30===0)console.log(i);
 }
}finally{await chrome.close()}
execFileSync('ffmpeg',['-loglevel','error','-y','-threads','1','-framerate','30','-i',out+'/%03d.png','-an','-pix_fmt','yuv420p','-vcodec','libx264','-threads','1','-crf','15','-movflags','+faststart',out+'/Harbor-walk.mp4']);

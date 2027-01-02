// node tools/motion/stride-film.mjs source-root output-folder [--walk]
// Same collision grid, controls and model on each revision. Advance every
// tick through the walk, acceleration, sustained run, turn and release.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';
const root=resolve(process.argv[2]),out=resolve(process.argv[3]);
mkdirSync(out,{recursive:true});
const built=await build({stdin:{resolveDir:resolve(root,'src'),loader:'ts',contents:`
const walking=${process.argv.includes('--walk')};
import * as T from 'three';
import {buildPerson} from './onfoot/people';
import {B} from './onfoot/people/body';
import {castPerson} from './onfoot/cast';
import {facesReady} from './onfoot/blocky';
import {WalkGrid} from './onfoot/lot57/walkgrid';
import {Player} from './onfoot/lot57/player';
import {ColliderSet} from './onfoot/lot57/collide';
window.ready=(async()=>{
  await facesReady();
  const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  r.setSize(420,600);document.body.appendChild(r.domElement);
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(31,420/600,.03,70);
  scene.background=new T.Color(0xb9d0d9);
  scene.add(new T.HemisphereLight(0xffffff,0xa5a296,1.52));
  const key=new T.DirectionalLight(0xfff5df,2.15);key.position.set(-3,5,4);scene.add(key);
  const slab=(w,h,d,y,z,tint)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:tint}));
    m.position.set(0,y,z);scene.add(m);return m;
  };
  slab(75,.1,75,-.05,0,0x8c9498);
  for(let i=-11;i<=11;i++){
    slab(50,.003,.016,.0001,i*1.5,0x748388);
    slab(.016,.003,50,.0002,0,0x748388).position.x=i*1.5;
  }
  // A fixed ground reference for touchdown, no simulated leg or camera bob.
  const shadow=new T.Mesh(new T.CircleGeometry(.41,24),new T.MeshBasicMaterial({color:0x202130,transparent:true,opacity:.22,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.scale.y=.73;scene.add(shadow);
  let p,player,bones,t;
  const v=new T.Vector3();
  window.startPass=which=>{
    const grid=new WalkGrid(-20,-20,20,20);grid.free.fill(1);grid.region.fill(1);
    player=new Player(new ColliderSet(),grid,()=>false);player.place(0,0);
    p=buildPerson({...castPerson('danny-tran'),quality:'high',lod:1});
    scene.add(p.group);
    p.group.userData.previousStep=player.previousStep;
    p.group.userData.footHeight=player.ground;
    // Same review-only sampler as studio.ts. On software Mesa the
    // constant white cloth UV turns black with anisotropic filtering.
    p.group.traverse(o=>{
      if(o.isSkinnedMesh&&o.parent.visible)bones=o.skeleton.bones;
      const tex=o.material?.map;
      if(tex&&tex.anisotropy>1){tex.anisotropy=1;tex.needsUpdate=true}
    });
    t=0;
  };
  window.capture=(which,until)=>{
    while(t<=until){
      if(t){
        const move=t>=6&&t<212, run=!walking&&move&&t>=43;
        const turn=Math.max(0,Math.min(1,(t-151)/46));
        const a=walking?0:turn*turn*(3-2*turn)*2.75;
        player.step({x:move?-Math.sin(a):0,y:move?(run?Math.cos(a):.75):0,run});
      }
      p.group.position.set(player.x,player.y,player.z);
      p.group.rotation.y=player.heading;p.group.userData.floor=player.ground(player.x,player.z);
      p.play(player.speed>.15?'walk':'idle');p.update(t?1/60:0);p.group.updateMatrixWorld(true);t++;
    }
    const {x,z}=player;
    shadow.position.set(x,.004,z);
    const lower=Math.max(0,Math.min(1,(until-80)/50)),angle=lower*lower*(3-2*lower);
    if(walking){
      const u=Math.min(1,Math.max(0,(until-61)/112)), side=.25+u*u*(3-2*u)*1.46;
      cam.position.set(x+4.05*Math.sin(side),1.26,z+4.05*Math.cos(side));
    }else cam.position.set(x-1.05*angle,1.99-1.38*angle,z-3.93);
    cam.lookAt(x,.805,z);
    r.render(scene,cam);
    return {data:r.domElement.toDataURL('image/jpeg',.98).split(',')[1],
      x,z,tick:until,hip:bones[B.hips].getWorldPosition(v).y,shoe:bones[B.footR].getWorldPosition(v).y};
  };
  return true;
})();
`},bundle:true,format:'iife',target:'es2020',write:false,define:{'import.meta.env':'{}'},
loader:{'.webp':'dataurl','.jpg':'dataurl','.png':'dataurl','.glb':'dataurl','.svg':'dataurl'},
plugins:[{name:'url',setup(b){b.onResolve({filter:/\?(url|inline)$/},a=>({path:resolve(a.resolveDir,a.path.split('?')[0])}))}}]});
const script=built.outputFiles[0].contents,hash=createHash('sha256').update(script).digest('hex');
console.log('Capture',hash);
for(const i of [0])if(existsSync(resolve(out,i+'.json')))
 assert.equal(JSON.parse(readFileSync(resolve(out,i+'.json'),'utf8')).hash,hash,'Use a clean output for new code');
writeFileSync(resolve(out,'study.js'),script);
writeFileSync(resolve(out,'index.html'),'<!doctype html><body><script src="study.js"></script>');
const browser=await chromium.launch({executablePath:process.env.MOTION_CHROME||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))});
 await page.goto(pathToFileURL(resolve(out,'index.html')).href,{timeout:420000});
 assert(await page.evaluate(()=>window.ready),JSON.stringify(errors));
 for(const i of [0]){
   if(existsSync(resolve(out,i+'.json')))continue;
   const rows=[];
   await page.evaluate(i=>window.startPass(i),i);
   for(let j=0;j<240;j+=5){
     const block=await page.evaluate(([i,j])=>Array.from({length:5},(_,k)=>window.capture(i,j+k)),[i,j]);
     assert.deepEqual(errors,[]);
     for(const {data,...row} of block){
       assert(Object.values(row).every(Number.isFinite));
       const number=String(i*60+rows.length).padStart(3,'0');
       writeFileSync(resolve(out,number+'.jpg'),Buffer.from(data,'base64'));rows.push(row);
     }
   }
   writeFileSync(resolve(out,i+'.json'),JSON.stringify({hash,rows}));
   console.log('Take',i,'frames',rows.length,'at z',rows.at(-1).z);
 }
}finally{await browser.close()}

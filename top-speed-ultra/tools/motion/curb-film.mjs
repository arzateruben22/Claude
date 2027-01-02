// node tools/motion/curb-film.mjs source-root output-folder
// Same collision grid, controls and model on each revision. Advance every
// tick and retain all 60 poses straddling each contact, with no resampling.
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
  r.setSize(480,512);document.body.appendChild(r.domElement);
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-1.08,1.08,1.152,-1.152,.05,20);
  scene.background=new T.Color(0xe2e7e7);
  scene.add(new T.HemisphereLight(0xffffff,0xa5a296,1.52));
  const key=new T.DirectionalLight(0xfff5df,2.15);key.position.set(-3,5,4);scene.add(key);
  const slab=(w,h,d,y,z,tint)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:tint}));
    m.position.set(0,y,z);scene.add(m);return m;
  };
  slab(30,.1,30,-.05,0,0x8c9498);
  const step=slab(30,.15,10,.075,0,0x566672);
  const lip=slab(30,.012,.06,.145,0,0xf8c560);
  let p,player,bones,t,shin,previous;
  const v=new T.Vector3();
  window.startPass=which=>{
    if(p){scene.remove(p.group);p.dispose()}
    const descending=which===2;
    step.position.z=1.6+(descending?-5:5);
    lip.position.z=1.6+(descending?-.03:.03);
    const grid=new WalkGrid(-10,-8.4,10,10);
    grid.free.fill(1);grid.region.fill(1);
    for(let j=0;j<grid.nz;j++)if(descending?j<20:j>=20)grid.raised.fill(1,j*grid.nx,(j+1)*grid.nx);
    player=new Player(new ColliderSet(),grid,()=>false);player.place(0,0);
    if(which===3)player.yaw=player.heading=.44;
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
    shin=bones[B.shinR];previous=shin.quaternion.clone();t=0;
  };
  window.capture=(which,until)=>{
    const jog=which!==0;
    let delta=0;
    while(t<=until){
      if(t){
        const move=t-1>=12&&t-1<(jog?67:125);
        player.step({x:0,y:move?(jog?1:.8):0,run:move&&jog});
      }
      p.group.position.set(player.x,player.y,player.z);
      p.group.rotation.y=player.heading;p.group.userData.floor=player.ground(player.x,player.z);
      p.play(player.speed>.15?'walk':'idle');p.update(t?1/60:0);p.group.updateMatrixWorld(true);
      delta=previous.angleTo(shin.quaternion)*180/Math.PI;previous.copy(shin.quaternion);t++;
    }
    const {x,z}=player;
    cam.position.set(x-5,1.09,z);cam.lookAt(x,.94,z);
    r.render(scene,cam);
    return {data:r.domElement.toDataURL('image/jpeg',.98).split(',')[1],delta,
      x,z,tick:until,hip:bones[B.hips].getWorldPosition(v).y,shoe:bones[B.footR].getWorldPosition(v).y};
  };
  return true;
})();
`},bundle:true,format:'iife',target:'es2020',write:false,define:{'import.meta.env':'{}'},
loader:{'.webp':'dataurl','.jpg':'dataurl','.png':'dataurl','.glb':'dataurl','.svg':'dataurl'},
plugins:[{name:'url',setup(b){b.onResolve({filter:/\?(url|inline)$/},a=>({path:resolve(a.resolveDir,a.path.split('?')[0])}))}}]});
const script=built.outputFiles[0].contents,hash=createHash('sha256').update(script).digest('hex');
console.log('Capture',hash);
for(const i of [0,1,2,3])if(existsSync(resolve(out,i+'.json')))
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
 for(const i of [0,1,2,3]){
   if(existsSync(resolve(out,i+'.json')))continue;
   const rows=[];
   await page.evaluate(i=>window.startPass(i),i);
   for(let j=0;j<60;j+=5){
     const block=await page.evaluate(([i,j])=>Array.from({length:5},(_,k)=>window.capture(i,[55,17,17,20][i]+j+k)),[i,j]);
     assert.deepEqual(errors,[]);
     for(const {data,...row} of block){
       assert(Object.values(row).every(Number.isFinite));
       const number=String(i*60+rows.length).padStart(3,'0');
       writeFileSync(resolve(out,number+'.jpg'),Buffer.from(data,'base64'));rows.push(row);
     }
   }
   writeFileSync(resolve(out,i+'.json'),JSON.stringify({hash,rows}));
   console.log('Take',i,'max right shin',Math.max(...rows.map(k=>k.delta)),'at z',rows.at(-1).z);
 }
}finally{await browser.close()}

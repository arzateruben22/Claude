// node tools/chad/movement.mjs && node tools/chad/reimport.mjs
// Render the exported file in a fresh Three.js scene. No actor helpers,
// game shaders, garment or pose corrections are present in this import.
import {readFileSync,writeFileSync} from 'node:fs';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const dir='tests/out/chad/';
const bytes=readFileSync(dir+'Chad-motion.glb');
const js=await build({stdin:{contents:`
  import * as T from 'three';
  import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
  window.run=async text=>{
    const data=Uint8Array.from(atob(text),c=>c.charCodeAt(0));
    const file=await new GLTFLoader().parseAsync(data.buffer,'');
    const rig=file.scene;
    const mixer=new T.AnimationMixer(rig);
    const clip=file.animations[0];
    mixer.clipAction(clip).play();
    const camera=new T.PerspectiveCamera(23,512/768,.05,18);
    const r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    r.setSize(512,768);r.toneMapping=T.ACESFilmicToneMapping;
    const scene=new T.Scene();scene.background=new T.Color(0xc9ccd2);
    const key=new T.DirectionalLight(0xfff2e4,2.1),rim=new T.DirectionalLight(0xc4d7ff,2.55);
    key.position.set(1.5,3,3);rim.position.set(-1,2,-2.8);
    scene.add(rig,key,rim,new T.HemisphereLight(0xf4f6ff,0x716875,1.4));
    const dst=document.createElement('canvas');dst.width=2048;dst.height=1536;
    const ctx=dst.getContext('2d');
    const heights=[];
    const shot=(time,angle,i)=>{
      mixer.setTime(time);rig.rotation.y=angle;rig.updateMatrixWorld(true);
      heights.push(rig.getObjectByName('handL').getWorldPosition(new T.Vector3()).y);
      camera.position.set(0,1.11,5.25);camera.lookAt(0,.94,0);r.render(scene,camera);
      ctx.drawImage(r.domElement,(i%4)*512,Math.floor(i/4)*768);
    };
    shot(0,-.42,0);shot(2.12,.6,1);shot(5.45,-.64,2);shot(8.21,1.03,3);
    shot(10.05,1.29,4);shot(10.5,1.29,5);shot(10.82,1.29,6);shot(11.38,1.29,7);
    const materials=[];
    rig.traverse(m=>{if(m.material?.map)materials.push([m.name,m.material.map.image.width,m.material.map.image.height])});
    return {clip:clip.name,tracks:clip.tracks.length,duration:clip.duration,draws:r.info.render.calls,tris:r.info.render.triangles,materials,heights,png:dst.toDataURL('image/png').split(',')[1]};
  }
`,resolveDir:process.cwd()},format:'iife',bundle:true,minify:true,platform:'browser',write:false});
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120))});
  page.setDefaultTimeout(300000);
  await page.addScriptTag({content:js.outputFiles[0].text});
  const {png,...report}=await page.evaluate(txt=>window.run(txt),bytes.toString('base64'));
  console.log(JSON.stringify(report));console.log('Errors',errors);
  assert.deepEqual(errors,[]);
  assert.equal(report.duration,12);assert.equal(report.tracks,27);assert.equal(report.tris,44924);
  assert.equal(report.draws,4);assert.equal(report.heights.length,8);
  assert(report.materials.length>0&&Math.max(...report.heights)-Math.min(...report.heights)>.08);
  writeFileSync(dir+'Chad-GLB-poses.png',Buffer.from(png,'base64'));
}finally{await browser.close()}

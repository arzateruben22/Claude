// node tools/chad/export.mjs --body && node tools/chad/portrait-import.mjs
// Check the actual neutral GLB in a fresh scene, without the game's
// expression, texture loading, lighting or illustration code.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const dir=resolve('tests/out/chad',process.argv[2]??'.');
function checkMaps(report,i){
  assert.equal(report.atlases,1,'Disconnected portrait texture');
  assert.equal(report.textured,i===3?1:2,'Missing mapped surface');
  assert.equal(report.width,i===0?2048:1024,'Wrong atlas size');
}
const bytes=readFileSync(resolve(dir,'chad.glb'));
const js=await build({stdin:{resolveDir:process.cwd(),contents:`
  import * as T from 'three';
  import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
  window.proof=async text=>{
    const file=await new GLTFLoader().parseAsync(Uint8Array.from(atob(text),c=>c.charCodeAt(0)).buffer,'');
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(420,504);
    renderer.outputColorSpace=T.SRGBColorSpace;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(13,420/504,.01,12);
    const cool=new T.DirectionalLight(0x729aff,2.21),warm=new T.DirectionalLight(0xff8872,3.11);
    const key=new T.DirectionalLight(0xffe2cc,1.16);
    key.position.set(2,2,3);
    cool.position.set(-2,2.1,-2.3);
    warm.position.set(3,1.1,-2);
    scene.add(cool,warm,key,new T.HemisphereLight(0xbbccff,0xbb729e,.83));
    scene.background=new T.Color(0x111524);
    camera.position.set(0,1.758,1.66);
    camera.lookAt(0,1.727,.01);
    const results=[];
    for(const [i,rig] of file.scenes.entries()){
      scene.add(rig);
      rig.rotation.y=i===3?.13:.49;
      const sampled=[];
      rig.traverse(o=>{if(o.material?.map)sampled.push(o.material)});
      function inspect(){
        const maps=new Set(sampled.map(m=>m.map).filter(Boolean));
        return {atlases:maps.size,textured:sampled.filter(m=>m.map).length,width:sampled[0]?.map?.image.width};
      }
      renderer.render(scene,camera);
      const png=renderer.domElement.toDataURL().split(',')[1];
      const {calls,triangles}=renderer.info.render;
      const report={tier:rig.name,calls,triangles,...inspect(),png};
      if(i===0){
        const material=sampled[1],original=material.map;
        material.map=original.clone();
        report.duplicate=inspect();
        material.map.dispose();
        material.map=null;
        report.missing=inspect();
        material.map=original;
      }
      results.push(report);
      scene.remove(rig);
    }
    renderer.dispose();
    return results;
  };
`},format:'iife',bundle:true,minify:true,platform:'browser',write:false});
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,110))});
  await page.addScriptTag({content:js.outputFiles[0].text});
  const results=await page.evaluate(text=>window.proof(text),bytes.toString('base64'));
  assert.deepEqual(errors,[]);
  assert.equal(results.length,4);
  for(const [i,{png,...report}] of results.entries()){
    console.log(JSON.stringify(report));
    checkMaps(report,i);
    if(i===0){
      assert.throws(()=>checkMaps(report.duplicate,i),/Disconnected/);
      assert.throws(()=>checkMaps(report.missing,i),/Missing/);
    }
    assert.equal(report.calls,[4,2,2,1][i]);
    assert(report.triangles>0&&report.triangles<=[45000,15000,12000,2500][i]);
    writeFileSync(resolve(dir,'import-'+i+'.png'),Buffer.from(png,'base64'));
  }
  console.log('PASS four neutral GLB scenes, shared decoded skin textures, triangle and draw limits');
}finally{await browser.close()}

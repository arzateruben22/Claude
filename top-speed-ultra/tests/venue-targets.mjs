// No game build needed. Compare the venue post passes pixel by pixel using their real shaders.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { venueBrowser } from './venue-browser.mjs';
const code=await build({stdin:{resolveDir:process.cwd(),contents:`
  import * as T from 'three';
  import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js';
  import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
  import {GTAOPass} from 'three/examples/jsm/postprocessing/GTAOPass.js';
  import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
  import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js';
  import {compactVenueAO, releaseVenueComposer, shareFirstBloom} from './src/onfoot/engine/venue-targets';
  const r=new T.WebGLRenderer(), gl=r.getContext();
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(48,1.5,.1,100);
  camera.position.set(4,3,5);camera.lookAt(0,0,0);
  scene.background=new T.Color(.05,.07,.1);
  function box(size,center,color) {
    const m=new T.Mesh(new T.BoxGeometry(...size),new T.MeshBasicMaterial({color:new T.Color(...color)}));
    m.position.set(...center);scene.add(m);
  }
  box([6,.1,5],[0,-.5,0],[.4,.3,.65]);
  box([1,2,1],[-.6,.5,0],[.54,.6,.1]);
  box([.7,.7,.8],[.6,-.08,.5],[3,.03,.4]);
  window.sample=(compact,ultra)=>{
    // Three seeds the rotation and denoising textures at construction.
    let seed=7;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const baseline = r.info.memory.textures;
    r.setSize(96,64);
    const rt=new T.WebGLRenderTarget(96,64,{type:T.HalfFloatType,samples:4});
    const c=new EffectComposer(r,rt);
    c.renderTarget1.samples=0;c.renderTarget1.depthBuffer=false;
    c.addPass(new RenderPass(scene,camera));
    const a=new GTAOPass(scene,camera,96,64);
    if(ultra){
      a.pdRenderTarget.depthBuffer=a.gtaoRenderTarget.depthBuffer=false;
      if(compact)compactVenueAO(a,r);
      if(compact && a.pdRenderTarget.texture.format!==T.RedFormat)throw Error('AO still RGB');
      c.addPass(a);
    }
    const b=new UnrealBloomPass(new T.Vector2(96,64),.32,.55,.88);
    if(compact)shareFirstBloom(b);
    if(compact&&b.renderTargetBright!==b.renderTargetsVertical[0])throw Error('bloom target not shared');
    b.renderTargetBright.depthBuffer=false;
    for(const t of [...b.renderTargetsHorizontal,...b.renderTargetsVertical])t.depthBuffer=false;
    c.addPass(b); c.addPass(new OutputPass());
    const readings=[];
    for(const [w,h] of [[96,64],[111,74]]) {
      r.setSize(w,h);c.setSize(w,h);
      for(const output of ultra?[GTAOPass.OUTPUT.Default,GTAOPass.OUTPUT.AO,GTAOPass.OUTPUT.Denoise]:[0]) {
        a.output=output; b.enabled=!ultra || output===GTAOPass.OUTPUT.Default;
        c.readBuffer=c.renderTarget2;c.writeBuffer=c.renderTarget1;c.render(.016);
        const pixels=new Uint8Array(4*w*h);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        if(gl.getError()!==gl.NO_ERROR)throw Error('GL error');
        readings.push(pixels);
      }
    }
    if(r.info.memory.textures <= baseline)throw Error('no intermediate textures allocated');
    releaseVenueComposer(c,ultra?a:null,b);
    if(!ultra)a.dispose();
    if(r.info.memory.textures!==baseline)throw Error('venue targets retained '+(r.info.memory.textures-baseline)+' textures');
    return readings;
  };
`},bundle:true,write:false,format:'iife'});
const b=await venueBrowser();
try {
  const p=await b.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))});
  await p.addScriptTag({content:code.outputFiles[0].text});
  for (const ultra of [false,true]) {
    const rows=await p.evaluate(ultra=>{
      const a=window.sample(false,ultra), b=window.sample(true,ultra);
      return a.map((v,i)=>{
        let delta=0, changed=0;
        for(let j=0;j<v.length;j++){
          const d=Math.abs(v[j]-b[i][j]);delta=Math.max(d,delta);if(d)changed++;
        }
        return {delta,changed,levels:new Set(v).size};
      });
    },ultra);
    console.log(ultra?'Ultra':'HD',rows);
    assert.deepEqual(errors,[]);
    assert(rows.every(x=>x.levels>3 && x.delta===0));
  }
}finally{await b.close()}

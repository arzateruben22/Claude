// From top-speed-ultra: node tests/chad-fallback.mjs [--self-test]
// CPU test. The public builder, load gate, map selection, meshes and animator
// are real. Image decoding and elapsed time are controlled. No network or GPU.
import {build} from 'esbuild';
import {compileFunction} from 'node:vm';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {basename} from 'node:path';
import assert from 'node:assert/strict';

const self=process.argv.includes('--self-test');
const nextTurn=()=>new Promise(done=>setImmediate(done));
const require=createRequire(import.meta.url);
const all=['portrait.webp','surface.webp','portrait-lite.webp','surface-lite.webp'];
const errors=[];
const rejection=reason=>errors.push(String(reason));

// Negative controls change only the test bundle in memory. Each exercises
// the same assertions as the unmodified path, with one fault active per boot.
const faults={
  automatic:["const tier=state.__realChad;","const tier=state.__realChad??'ultra';"],
  memory:["if(low())fail();","if(false)fail();"],
  broken:[".catch(fail)",".catch(()=>{})"],
  late:["setTimeout(fail,8000)","setTimeout(fail,8001)"],
  retain:["if(done||low())return fail();","if(done||low()){cacheMaps();return fail()}"],
  crowd:["/:(crowd|staff)$/.test(o.name??'')","/:staff$/.test(o.name??'')"],
  staff:["/:(crowd|staff)$/.test(o.name??'')","/:crowd$/.test(o.name??'')"],
  never:["factory=api.realDriver","factory=undefined"]
};
async function stage(fault){
  const plugins=[];
  if(fault)plugins.push({name:'deliberate-fault',setup(b){
    b.onLoad({filter:/chad[/\\]preview\.ts$/},({path})=>{
      const original=readFileSync(path,'utf8'),[from,to]=faults[fault];
      assert.equal(original.split(from).length,2,'Missing mutation site '+fault);
      return {contents:original.replace(from,()=>to),loader:'ts'};
    });
  }});
  const result=await build({
    stdin:{resolveDir:process.cwd(),contents:`
      export {buildPerson} from './src/onfoot/people';
      export {buildBlocky} from './src/onfoot/blocky';
      export {castPerson,crowdPerson,staffPerson,CROWD_CAST} from './src/onfoot/cast';
      export {change} from './src/ultra/wardrobe/outfits';
      export async function cachedImages(){return (await import('./src/onfoot/chad/maps')).prepared.size}
    `},
    format:'iife',globalName:'OC',platform:'node',bundle:true,write:false,
    external:['three'],plugins,outdir:'tests/out/chad/fallback',
    loader:{'.glb':'file','.webp':'file','.png':'file','.jpg':'file'}
  });
  const code=result.outputFiles.find(f=>f.path.endsWith('.js')).text;
  return compileFunction('const {require,Image,location,navigator,performance,setTimeout,clearTimeout,console}=globalThis;\n'+
    code+'\nreturn OC;', ['globalThis'],{filename:'chad-fallback-stage.js'});
}

// Every boot gets its own module singletons and fake clock. Keep a decode
// pending until the test chooses to resolve, reject or return an empty map.
function boot(script,tier,{gb=8,low=false,protocol='https:'}={}){
  let clock=0,key=0,trip=false;
  const timers=new Map(),pending=new Map(),requests=[];
  class Image {
    naturalWidth=0;
    naturalHeight=0;
    decode(){
      const name=basename(this.src);
      assert(!pending.has(name),'Duplicate map request '+name);
      requests.push(name);
      return new Promise((resolve,reject)=>pending.set(name,problem=>{
        if(problem==='missing')return reject(new Error('Missing image'));
        if(problem==='broken')return reject(new Error('Image decode rejected'));
        if(problem!=='empty'){
          const data=readFileSync(this.src);
          assert.equal(data.toString('ascii',0,4),'RIFF');
          assert.equal(data.toString('ascii',8,12),'WEBP');
          this.naturalWidth=this.naturalHeight=1;
        }
        resolve();
      }));
    }
  }
  const env={
    require,Image,URL,URLSearchParams,TextEncoder,TextDecoder,atob,btoa,
    console:{...console,error:(...args)=>errors.push(args.join(' '))},
    location:{protocol},navigator:{deviceMemory:gb},performance:{now(){
      if(trip){trip=false;throw Error('Injected constructor failure')}
      return clock;
    }},
    setTimeout(fn,ms=0){timers.set(++key,{fn,due:clock+ms});return key},
    clearTimeout(k){timers.delete(k)},
    ...(tier?{__realChad:tier}:{}),...(low?{__chadLowMemory:true}:{})
  };
  env.OC=script(env);
  return {
    env,api:env.OC,requests,timers,pending,
    failure(){trip=true},
    advance(ms){
      clock+=ms;
      for(const [k,{fn,due}] of timers)if(due<=clock){timers.delete(k);fn()}
    },
    async complete(bad='',problem=''){
      if(bad)assert(pending.has(bad),'Missing requested test image '+bad);
      for(const [name,finish] of pending)finish(name===bad?problem:'');
      pending.clear();
      await nextTurn();
    }
  };
}

// Check the actual visible mesh against the unchanged original builder.
// The digest covers geometry, joint assignments, tint, UVs and triangle order.
function digest(p){
  const h=createHash('sha256');
  let meshes=0;
  p.group.traverseVisible(o=>{
    if(!o.isMesh)return;
    meshes++;
    const g=o.geometry;
    for(const key of Object.keys(g.attributes).sort())h.update(key).update(g.attributes[key].array);
    if(g.index)h.update(g.index.array);
  });
  assert(meshes>0);
  return h.digest('hex');
}
function animate(person){
  assert(person.stats().tris>0);
  person.say('Ready?',.25);
  person.play('walk');
  for(let i=0;i<3;i++){
    person.group.position.z+=.02;
    person.update(1/60);
  }
  person.group.updateMatrixWorld(true);
  assert(person.eyes().toArray().every(Number.isFinite),'Invalid eyes after fallback');
  assert(person.mouth().toArray().every(Number.isFinite),'Invalid mouth after fallback');
}
const references=new Map();
const driver=b=>({...b.api.castPerson('chad'),lod:1});
function fallback(b,label,opts=driver(b),keep=false){
  const shown=b.env.__chadShown??0,person=b.api.buildPerson(opts);
  const id=opts.name.split(':')[1];
  assert.equal(person.group.userData.blocky,id,label+' must use original');
  assert(!person.group.userData.realChad&&!person.group.getObjectByName('Tailoring'),label+' exposed candidate');
  assert.equal(b.env.__chadShown??0,shown,label+' altered preview count');
  const key=JSON.stringify(opts);
  if(!references.has(key)){
    const original=b.api.buildBlocky(opts,id);
    references.set(key,digest(original));
    original.dispose();
  }
  assert.equal(digest(person),references.get(key),label+' changed original geometry');
  animate(person);
  if(keep)return person;
  person.dispose();
}
function assertSettled(b,state){
  assert.equal(b.env.__chadState,state,'Expected '+state);
  assert.equal(b.timers.size,0,'Deadline timer left armed');
  assert.equal(b.env.__chadMaps??0,0,'Outstanding texture loads');
  assert.deepEqual(errors,[],'Unexpected load errors');
}
async function loading(script,tier='ultra'){
  const b=boot(script,tier);
  assert.equal(b.env.__chadState,'loading','Preview must start asynchronously');
  assert.equal(b.timers.size,1);
  await nextTurn();
  assert.deepEqual(b.requests,tier==='ultra'?all:all.slice(2),'Wrong map set');
  return b;
}
async function ready(script,tier='ultra'){
  const b=await loading(script,tier);
  await b.complete();
  assertSettled(b,'ready');
  return b;
}
async function defaults(script){
  const b=boot(script);
  await nextTurn();
  assert.equal(b.env.__chadState,undefined,'Default game armed preview');
  assert.deepEqual(b.requests,[]);
  assert.equal(b.timers.size,0);
  fallback(b,'Default',{...driver(b),lod:0});
  b.env.__realChad='ultra';
  fallback(b,'Late opt-in');
  assert.deepEqual(b.requests,[]);
}
async function memory(script){
  for(const flags of [{gb:2},{low:true}]){
    const b=boot(script,'ultra',flags);
    assert.equal(b.env.__chadState,'failed','Low-memory boot started loading');
    await nextTurn();
    assert.deepEqual(b.requests,[]);
    fallback(b,'Low-memory boot');
    assertSettled(b,'failed');
  }
  const b=await loading(script);
  b.env.__chadLowMemory=true;
  await b.complete();
  assertSettled(b,'failed');
  b.env.__chadLowMemory=false;
  fallback(b,'Low memory during decode');
  assert.equal(await b.api.cachedImages(),0,'Maps retained after memory rejection');
  const c=await ready(script);
  c.env.navigator.deviceMemory=2;
  fallback(c,'Memory drop after readiness');
}
async function badMap(script,problem,name,tier='ultra'){
  const b=await loading(script,tier);
  await b.complete(name,problem);
  assertSettled(b,'failed');
  assert.equal(await b.api.cachedImages(),0,'Maps retained after decode error');
  fallback(b,problem+' image');
  b.advance(9000);
  fallback(b,'Retry after '+problem);
  assertSettled(b,'failed');
}
async function timeout(script){
  const b=await loading(script);
  b.advance(7999);
  assert.equal(b.env.__chadState,'loading','Deadline fired early');
  fallback(b,'Before deadline');
  b.advance(1);
  assert.equal(b.env.__chadState,'failed','Deadline did not fire at 8000 ms');
  fallback(b,'At deadline');
  await b.complete();
  assertSettled(b,'failed');
  fallback(b,'Decode after deadline');
  assert.equal(await b.api.cachedImages(),0,'Maps retained after late completion');
  assert.equal(b.env.__chadShown??0,0);
}
async function success(script,tier){
  const b=await loading(script,tier);
  const waiting=fallback(b,'During preflight',driver(b),true);
  const previous=digest(waiting);
  await b.complete();
  assertSettled(b,'ready');
  assert.equal(digest(waiting),previous,'Existing person changed on load');
  animate(waiting);
  waiting.dispose();
  const p=b.api.buildPerson({...driver(b),lod:0});
  assert(p.group.userData.realChad,'Ready preview must use new driver');
  assert.equal(b.env.__chadShown,1);
  assert(p.group.getObjectByName('Tailoring')?.isSkinnedMesh,'Missing new rig');
  const portrait=p.group.getObjectByName('Portrait');
  assert.equal(basename(portrait.material.map.image.src),tier==='ultra'?all[0]:all[2]);
  for(const lod of [0,1,2,0]){p.setLod(lod);assert.equal(p.stats().lod,lod);animate(p)}
  assertSettled(b,'ready');
  p.dispose();
  assert.equal(p.group.children.length,0,'Preview geometry still attached');
  assert.equal(await b.api.cachedImages(),b.requests.length,'Ready preview lost cached maps');
  delete b.env.__realChad;
  fallback(b,'Disabled after readiness');
}
async function role(script,name){
  const b=await ready(script),api=b.api;
  const base=driver(b);
  if(name==='crowd'){
    const slot=api.CROWD_CAST.findIndex(c=>c.id==='chad');
    assert(slot>=0,'Chad must be available as a crowd base');
    const opts=api.crowdPerson(57,slot);
    assert.equal(opts.name,'cast:chad:crowd');
    fallback(b,'Crowd',{...opts,lod:1});
  }else{
    // The live staff picker samples only the base six. Use its real uniform
    // on Chad too, to exercise the defensive cast:chad:staff branch.
    const uniform=api.staffPerson(57,1,{kind:'polo',color:0x162236});
    fallback(b,'Ordinary staff',{...uniform,lod:1});
    fallback(b,'Chad staff',{...base,name:'cast:chad:staff',outfit:uniform.outfit});
  }
  assertSettled(b,'ready');
}
async function wardrobe(script){
  const b=await ready(script),base=driver(b);
  fallback(b,'Wardrobe preview',{...base,wardrobePreview:true});
  const selection=b.api.change({slots:{},fits:{}},'aurora_shift_set','classic');
  assert.equal(selection.slots.top,'aurora_shift_set');
  fallback(b,'Fitted outfit',{...base,wardrobe:selection});
  fallback(b,'Other driver',{...b.api.castPerson('mateo-reyes'),lod:1});
  assertSettled(b,'ready');
}
async function construction(script){
  const b=await ready(script);
  b.failure();
  fallback(b,'Failed preview construction');
  assertSettled(b,'failed');
  fallback(b,'Next construction');
}
async function localGame(script){
  const b=boot(script,'ultra',{protocol:'file:'});
  await nextTurn();
  assert.deepEqual(b.requests,[],'External file texture attempted on an opaque origin');
  assertSettled(b,'failed');
  fallback(b,'Opaque local game origin');
}
const checks=[
  ['opaque local file origin',localGame],
  ['release default and late enable',defaults],
  ['missing Ultra portrait',s=>badMap(s,'missing','portrait.webp')],
  ['broken Retro surface',s=>badMap(s,'broken','surface-lite.webp','retro')],
  ['decoded but empty map',s=>badMap(s,'empty','surface.webp')],
  ['slow decode and late completion',timeout],
  ['low memory at boot, during decode and before construction',memory],
  ['crowd',s=>role(s,'crowd')],['staff',s=>role(s,'staff')],
  ['outfits and other drivers',wardrobe],
  ['failed actor construction',construction],
  ['armed Ultra preview and existing figure',s=>success(s,'ultra')],
  ['armed Retro preview and existing figure',s=>success(s,'retro')]
];
process.on('unhandledRejection',rejection);
try {
  const script=await stage();
  for(const [name,run] of checks){
    await run(script);
    await nextTurn();
    assert.deepEqual(errors,[],'Unhandled failure in '+name);
    console.log('PASS',name);
  }
  if(self){
    for(const [fault,run,expected] of [
      ['automatic',defaults,/Default game armed/],
      ['memory',memory,/Low-memory boot/],
      ['broken',s=>badMap(s,'broken','portrait.webp'),/Expected failed/],
      ['late',timeout,/Deadline did not fire/],
      ['retain',timeout,/Maps retained after late completion/],
      ['crowd',s=>role(s,'crowd'),/Crowd must use original/],
      ['staff',s=>role(s,'staff'),/Chad staff must use original/],
      ['never',s=>success(s,'retro'),/Ready preview must use new driver/]
    ]){
      const changed=await stage(fault);
      await assert.rejects(()=>run(changed),expected,'Fault missed '+fault);
      console.log('DETECTED',fault);
    }
    await nextTurn();
    assert.deepEqual(errors,[]);
  }
  console.log('PASS',checks.length,'cases,',self?Object.keys(faults).length:0,'deliberate failures detected. CPU only.');
} finally {process.off('unhandledRejection',rejection)}

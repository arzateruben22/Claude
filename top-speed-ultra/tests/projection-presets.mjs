// node tests/projection-presets.mjs — exercise the shared shadow batch without WebGL.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as THREE from 'three';

const bundle=await build({
  stdin:{contents:`export {VehicleShadows} from './src/game/render/vehicleShadows';
    export {QUALITY,RETRO} from './src/game/settings';
    export {capPreset} from './src/game/render/budget';`,resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
});
const {VehicleShadows,QUALITY,RETRO,capPreset}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
for(const [name,preset] of Object.entries(QUALITY)) for(const phone of [true,false]) {
  const q=capPreset(preset,{phone});
  const reduced={...q,ao:false,bloom:false,shadows:q.shadows/2,msaa:0};
  for(const live of [q,reduced]) {
    assert.equal(VehicleShadows.enabled(live,false),name==='high' || name==='ultra',name);
    assert(!VehicleShadows.enabled(live,true));
  }
}
assert(!VehicleShadows.enabled(RETRO,true));

const shadows=new VehicleShadows(), {mesh}=shadows, player=new THREE.Object3D();
const {footprint,coverage}=mesh.geometry.attributes;
const light=new THREE.PointLight(0xffbd70,150);
const roads={activeLamps:[light],lampChunks:[]};
const env={sunDir:new THREE.Vector3(0,0.8,0.6),sun:{intensity:0},daylight:0,shadowEdge:p=>p.z-51};
const path={slope:0,sample(s,out){return Object.assign(out,{slope:this.slope,h:0,k:0,y:s*this.slope});}};
const body=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),6);
const traffic={classes:[{wid:2,len:5,height:1.5}],renderOrder:[],bodyInstances:()=>body};
const draw=()=>shadows.update(env,roads,traffic,player,2,5,false,path,0,0);

// Drive past the pole on rising and descending decks. With the same lamp
// height above the road, grade alone must not shorten or stretch the shadow.
for(const grade of [-0.08,0,0.08]) {
  path.slope=grade;
  for(let z=-20;z<=20;z+=0.5) {
    light.position.set(-5,12+z*grade,z);
    draw();
    assert.equal(mesh.count,1);
    assert(Math.abs(footprint.getW(0)+z*1.25/(12-1.25))<1e-5);
    assert(Math.abs(footprint.getZ(0)-5*1.25/(12-1.25))<1e-5);
    assert(coverage.getX(0)>0 && coverage.getX(0)<=0.55);
  }
  light.position.y+=5;
  draw();
  assert(!mesh.visible,'different deck');
}
light.visible=false;
draw();
assert(!mesh.visible && mesh.count===0,'unlit road');

// A nearby car is already in the sun map, an off-range car and a hidden
// intro instance cast nothing. Only two visible, distant cars remain.
env.daylight=1;
env.sun.intensity=1.8;
const m=new THREE.Matrix4();
for(const [i,s] of [20,280,90,120,170,225].entries()) {
  m.makeTranslation(0,path.slope*s,s);
  if(s===120) m.scale(new THREE.Vector3(0,0,0));
  body.setMatrixAt(i,m);
  traffic.renderOrder.push({cls:0,s,d:0,path});
}
draw();
assert(mesh.visible && mesh.count===2);
assert(coverage.getX(0)>coverage.getX(1) && coverage.getX(1)>0);
for(const [i,z] of [90,170].entries()) {
  mesh.getMatrixAt(i,m);
  assert.equal(m.elements[14],z);
  const reach=0.6*1.5*0.82/(0.8-path.slope*0.6);
  assert(Math.abs(footprint.getW(i)+reach)<1e-5);
}
const bytes=mesh.instanceMatrix.array.byteLength+mesh.geometry.index.array.byteLength+
  Object.values(mesh.geometry.attributes).reduce((sum,a)=>sum+a.array.byteLength,0);
assert(bytes<=13*1024 && !mesh.geometry.groups.length && mesh.geometry.index.count===12);
console.log('PASS High / Ultra, phone caps, adaptive, Retro, 243 lamp positions, far falloff,',bytes,'buffer bytes');
shadows.dispose();

// node tests/anaheim-probe.mjs — six real reflection cameras, CPU visibility only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';

const {outputFiles}=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export * as THREE from 'three';
    export {District} from './src/game/anaheim/District';
    export {ORIGIN} from './src/game/world/Path';
    export {EAST,SOUTH} from './src/game/anaheim/StreetGraph';
    export {ReflectionProbe} from './src/game/render/probe';
  `},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {THREE,District,ORIGIN,EAST,SOUTH,ReflectionProbe}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

// Free Drive High, 375 wide, 1.1 seconds into each moving approach.
// The probe advances its centre from car velocity, independently of look yaw.
for(const [name,x,z,psi,speed] of [
  ['Dupont',-5165.2994643,-8409.9795599,.1339387,4.9101022],
  ['Orangewood',-5154.1714026,-8413.1096096,1.5707964,4.8714202],
]) {
  ORIGIN.x=-5160; ORIGIN.z=-8400;
  const scene=new THREE.Scene(), district=new District(), probe=new ReflectionProbe();
  district.stream(x,z,30);
  assert.equal(district.active.size,25);
  scene.add(district.group);
  scene.updateMatrixWorld(true);
  const at=new THREE.Vector3(x-ORIGIN.x,district.graph.base+EAST*x+SOUTH*z,z-ORIGIN.z);
  const velocity=new THREE.Vector3(Math.sin(psi)*speed,0,Math.cos(psi)*speed);
  const faces=new Set(), v=new THREE.Vector3();
  let face, vertices=0, saved=0;
  // Observe visibility inside the real probe render, before the finally
  // block restores the scene. No GL context or image filters needed.
  const renderer={
    coordinateSystem:THREE.WebGLCoordinateSystem, shadowMap:{}, xr:{},
    capabilities:{isWebGL2:true}, extensions:{has:()=>true},
    info:{reset(){},render:{calls:0,triangles:0}},
    getRenderTarget:()=>null, getActiveCubeFace:()=>0, getActiveMipmapLevel:()=>0,
    setRenderTarget(target,index){if(target) face=index;},
    getClearColor(){},getClearAlpha:()=>1,setClearColor(){},clear(){},clearDepth(){},compile(){},
    render(world,camera) {
      assert.equal(world,scene);
      assert.equal(camera.far,300);
      faces.add(face);
      const clip=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      const frustum=new THREE.Frustum().setFromProjectionMatrix(clip);
      for(const [id,tile] of district.active) {
        const sphere=frustum.intersectsObject(tile);
        if(face===3 && id===-52032) {
          if(name==='Dupont') assert(sphere,'expected the overhanging tile sphere to reach the downward face');
          assert(!tile.visible,'distant block underneath the car');
        }
        if(sphere && !tile.visible) saved++;
        // Independently project every vertex, including the overhangs.
        // A vertex on screen must survive both culling tests.
        const p=tile.geometry.attributes.position;
        for(let i=0;i<p.count;i++) {
          v.fromBufferAttribute(p,i).applyMatrix4(tile.matrixWorld).project(camera);
          if(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<=1) {
            vertices++;
            assert(tile.visible && sphere,'lost vertex on face '+face+' tile '+id);
          }
        }
      }
    }
  };
  const options={district,sky:[],hide:[],far:300,skyFar:1500,key:name,dt:1/60,every:1};
  for(let i=0;i<6;i++) {
    probe.update(renderer,scene,at,velocity,psi,options);
    assert([...district.active.values()].every(m=>m.visible),'probe left a tile hidden');
  }
  assert.deepEqual(faces,new Set([0,1,2,3,4,5]));
  assert(vertices>0 && saved>0);
  console.log('PASS',name,faces.size,'faces,',vertices,'visible vertices,',saved,'rejected sphere overlaps, all tiles restored');
  probe.dispose();
  district.dispose();
}

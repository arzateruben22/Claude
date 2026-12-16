// CPU geometry + real CarPhysics. No browser or on-foot build needed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { ctl, makeStraight, net, setup } from './dynamics-lib.mjs';

const main=`
  export * from './src/ultra/atelier';
  export * from './src/ultra/bridge';
  export * from './src/ultra/garageBuild';
  export * from './src/ultra/hoverStudy';
  export * from './src/ultra/vespera';
  export * from './src/ultra/pearl';
  export { CARS,applyCar } from './src/game/cars';
  export { SPEC,CarPhysics } from './src/game/vehicle/Physics';
  export { Path } from './src/game/world/Path';
  export { Box3,Group } from 'three';`;
async function bundle(input=main,env={},ios=false,flag=true){
  const {outputFiles}=await build({stdin:{contents:input,resolveDir:process.cwd()},
    bundle:true,platform:'node',format:'esm',write:false,loader:{'.webp':'dataurl'},minify:true,
    define:{'import.meta.env':JSON.stringify(env),'__IOS_APP__':String(ios),'__PRIVATE_GARAGE__':String(flag)}});
  return outputFiles[0].text;
}
const M=await import('data:text/javascript;base64,'+Buffer.from(await bundle()).toString('base64'));
const { AURORA, DONOR, VESPERA, installUltra, fitted, buildVespera, buildHover, hoverPose, pearlPhase }=M;
const equipped={paint:AURORA,body:VESPERA},owned=[AURORA,VESPERA,'aurora_shift_set'];
const designs=['oc_monarch','oc_halo'];
function checkMesh(root){
  let indices=0;
  root.traverse(m=>{
    if(!m.isMesh)return;
    for(const attribute of Object.values(m.geometry.attributes))assert.ok(attribute.array.every(Number.isFinite),m.name+' NaN');
    indices+=m.geometry.index?.count||m.geometry.getAttribute('position').count;
  });
  assert.ok(indices>3000);
  return new M.Box3().setFromObject(root);
}
test('earned base only, saved wrap survives, no owner flag or stale equipment unlocks it',()=>{
  installUltra(()=>({owned:[],equipped}));assert.equal(fitted(DONOR),'');
  installUltra(()=>({owned,equipped}));assert.equal(fitted(DONOR),VESPERA);
  assert.equal(fitted(DONOR,false),AURORA);
  assert.equal(fitted(DONOR,true,false),'');
  for(const car of M.CARS)if(car.id!==DONOR)assert.equal(fitted(car.id),AURORA);
  installUltra(()=>({owned,equipped:{paint:AURORA}}));assert.equal(fitted(DONOR),AURORA);
  for(const proto of designs){
    installUltra(()=>({owned:[proto],equipped:{body:proto,paint:proto}}));
    assert.equal(fitted(DONOR),'');
  }
});
test('Vespera door poses, split lights, brakes interrupt a sweep, both LODs and finite donor footprint',()=>{
  for(const high of [false,true]){
    const car=buildVespera(high);
    const bounds=checkMesh(car.group);
    assert.ok(bounds.max.y<1.36 && bounds.min.y>=-.001);
    assert.ok(bounds.max.x<1.062 && bounds.min.x>-1.062 && bounds.max.z<=2.40 && bounds.min.z>=-2.46);
    car.doors(1);assert.ok(checkMesh(car.group).max.y>1.75);
    car.doors(0);assert.deepEqual(checkMesh(car.group),bounds);
    const leds=car.group.getObjectByName('tail');
    car.lamps(false,0,false,450);
    assert.ok(leds.geometry.getAttribute('color').array.some(v=>v>1));
    for(const signal of [[true,0,false], [false,1,false], [false,-1,false], [false,0,true]]){
      car.lamps(...signal,500);
      assert.ok(leds.geometry.getAttribute('color').array.every(v=>v===1));
    }
    car.dispose();
  }
});
test('pearl 1.2s cue, still or skipped rests, hover curve constrained to the stand',()=>{
  for(const ms of [-1,Infinity,NaN,1200])assert.equal(pearlPhase(ms,true),-1);
  assert.equal(pearlPhase(600,true),.5);
  assert.equal(pearlPhase(600,false),-1);
  assert.equal(hoverPose(0,true,false,false).y,0);
  assert.equal(hoverPose(910,true,false,false).y,.18);
  assert.equal(hoverPose(1400,true,false,false).y,.16);
  for(let ms=0;ms<1500;ms+=5){
    assert.equal(hoverPose(ms,false,false,false),null);
    assert.equal(hoverPose(ms,true,true,false).y,.16);
    assert.equal(hoverPose(ms,true,false,true).y,.16);
    const pose=hoverPose(ms,true,false,false);assert.ok(pose.y>=0 && pose.y<=.18);
  }
  for(const which of designs){
    const proto=buildHover(which);
    const base=checkMesh(proto.group);
    assert.ok(base.min.y>.08 && base.max.y < 1.87);
    assert.ok(base.max.x<1.02 && base.min.x>-1.02);
    proto.dispose();
  }
});
test('a private preview never writes to inventory, seats, collisions or simulation during a 12-second drive',()=>{
  const run=(style)=>{
    const account={owned:[...owned],equipped:style?{...equipped}:{}},record=JSON.stringify(account);
    installUltra(()=>account);
    const car=M.CARS.find(c=>c.id===DONOR),road=makeStraight(M.Path,2),c=ctl();
    const p=setup(M,car,.35);p.placeAt(road,150,0,26);
    const root=new M.Group(),seat=new M.Group();root.add(seat);
    const controller=designs.includes(style)?buildHover(style):style===VESPERA?buildVespera(true,true):null;
    if(controller)root.add(controller.group);
    const states=[];
    for(let i=0;i<1440;i++){
      c.throttle=i<1080?.86:0;c.brake=i>=1080?.55:0;c.steer=.02*Math.sin(i/71);
      p.step(1/120,c,road,net);
      if(designs.includes(style))controller.group.position.y=hoverPose(i*1000/120,true,false,true).y;
      if(style===VESPERA)controller.lamps(!!c.brake,0,false);
      if(style===AURORA)pearlPhase(i*1000/120,true);
      root.updateMatrixWorld();
      states.push([p.s,p.vx,p.vy,p.gear,p.psi,p.r,M.SPEC.halfW,M.SPEC.halfL,...seat.matrixWorld.elements]);
    }
    assert.equal(JSON.stringify(account),record);
    controller?.dispose();return states;
  };
  const stock=run(null);
  assert.ok(stock[1439][0]>stock[0][0]+250);
  for(const variant of [AURORA,VESPERA,...designs])assert.deepEqual(run(variant),stock);
});
test('public and iOS entry points disable private prototype selection',async()=>{
  assert.equal(M.includeStudies({}),true);
  assert.equal(M.includeStudies({VITE_PUBLIC_BUILD:' true '}),false);
  const entry="export {canStudy} from './src/ultra/atelier'";
  for(const [env,ios] of [[{VITE_PUBLIC_BUILD:'true'},false],[{},true],[{VITE_OWNER_TEST_BUILD:'false'},false],[{VITE_PAYMENTS_LIVE:'true'},false]]){
    const flag=M.includeStudies({...env,VITE_IOS_APP:String(ios)});
    assert.equal(flag,false);
    const s=await bundle(entry,env,ios,flag);
    const lib=await import('data:text/javascript;base64,'+Buffer.from(s).toString('base64'));
    globalThis.document={getElementById:()=>({dataset:{build:'owner-test'}})};
    assert.equal(lib.canStudy(true),false);delete globalThis.document;
  }
});

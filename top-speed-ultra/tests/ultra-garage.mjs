// CPU geometry + real CarPhysics. No browser or on-foot build needed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInThisContext } from 'node:vm';
import { build } from 'esbuild';
import { ctl, makeStraight, net, setup } from './dynamics-lib.mjs';

const main=`
  export * from './src/ultra/atelier';
  export * from './src/ultra/bridge';
  export * from './src/ultra/garageBuild'; export { HALO } from './src/ultra/rules'; export { haloRoad } from './src/ultra/haloDrive';
  export * from './src/ultra/hoverStudy';
  export {buildHalo} from './src/ultra/halo';
  export * from './src/ultra/vespera';
  export * from './src/ultra/pearl';
  export { CARS,applyCar } from './src/game/cars';
  export { SPEC,CarPhysics } from './src/game/vehicle/Physics';
  export { Path } from './src/game/world/Path';
  export { Box3,Group } from 'three';`;
async function bundle(input=main,env={},ios=false,flag=true){
  const {outputFiles}=await build({stdin:{contents:input,resolveDir:process.cwd()},
    bundle:true,platform:'node',format:'esm',write:false,loader:{'.webp':'dataurl'},minify:true,
    define:{'import.meta.env':JSON.stringify(env),'__IOS_APP__':String(ios),'__PRIVATE_GARAGE__':String(flag),'__HALO__':String(flag)}});
  return outputFiles[0].text;
}
const M=await import('data:text/javascript;base64,'+Buffer.from(await bundle()).toString('base64'));
const { AURORA, DONOR, VESPERA, installUltra, fitted, buildVespera, buildHover, hoverPose, pearlPhase }=M;
const equipped={paint:AURORA,body:VESPERA},owned=[AURORA,VESPERA,'aurora_shift_set'];
const designs=['oc_monarch'];   // (the Halo's study is the real car now: tests/halo.mjs has its shape)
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
  for(const proto of [...designs,'oc_halo']){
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
    const controller=designs.includes(style)?buildHover(style):style===VESPERA?buildVespera(true,true):style==='oc_halo'?M.buildHalo(true,true):null;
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
  for(const variant of [AURORA,VESPERA,'oc_halo',...designs])assert.deepEqual(run(variant),stock);
});
test('the bodies are one table; the Halo is worn from the collection by the car it drives as, and is in every build or in none',async()=>{
  assert.deepEqual(Object.keys(M.BODIES).sort(),['oc_halo','oc_monarch',VESPERA]);
  assert.equal(M.BODIES[VESPERA].donor,DONOR);assert.equal(M.BODIES[VESPERA].hover,null);assert.equal(M.BODIES[VESPERA].door,'butterfly');
  const halo=M.BODIES.oc_halo;assert.equal(halo.donor,M.HALO.after);assert.equal(halo.wheel,null);assert.equal(halo.door,'swing');assert.ok(halo.hover.lift<=1.5);
  // (2026-12-27: the OC Monarch was a study on the Tempesta, the old box of hoverStudy.ts; it is a body on the Vela E now, tests/monarch.mjs)
  const monarch=M.BODIES.oc_monarch;assert.equal(monarch.donor,'vela-e');assert.equal(monarch.wheel,null);assert.equal(monarch.door,'swing');assert.ok(monarch.hover.lift<=1.5);
  // the test hook: nothing on an unmarked page, nothing written, and never a body that is earned
  installUltra(()=>({owned,equipped}));
  assert.equal(M.tryBody('oc_halo'),'');assert.equal(M.tryBody('oc_monarch'),'');assert.equal(fitted('vela-e'),AURORA);
  globalThis.document={getElementById:()=>({dataset:{build:'owner-test'}})};
  try{
    M.tryBody('');let told=0;const off=M.watchBodywork(()=>told++);
    M.tryBody('oc_halo');assert.equal(fitted('vela-e'),'oc_halo');assert.equal(M.fittedBody('vela-e'),'oc_halo');assert.equal(M.carDoorKind('vela-e'),'swing');
    assert.equal(fitted('vela-e',true,false),'','never in a scored mode');assert.equal(fitted(DONOR),VESPERA);assert.equal(fitted('rossini-gt'),AURORA);
    M.tryBody('');assert.equal(fitted('vela-e'),AURORA);assert.equal(told,2);off();
    assert.equal(M.tryBody('oc_vespera'),'');assert.ok(!JSON.stringify(M.ultraSnapshot()).includes('oc_halo'));
  }finally{M.tryBody('');delete globalThis.document;}
  // from the collection: only with the switch on, only when owned, on the car it drives as and on no other
  const has=(o,v)=>{installUltra(()=>({owned:o,equipped:{body:'oc_halo'}}));M.haloRoad(v);return ['rossini-gt','vela-e',DONOR].map(c=>M.fittedBody(c,true,v));};
  const H=M.HALO.on?'oc_halo':'';
  assert.deepEqual(has(['oc_halo'],['rossini-gt']),[H,'','']);assert.deepEqual(has(['oc_halo'],['rossini-gt','vela-e']),['',H,'']);assert.deepEqual(has([],['rossini-gt']),['','','']);
  installUltra(()=>({owned,equipped}));
  const entry="export * from './src/ultra/atelier';export {PlayerCar} from './src/game/vehicle/PlayerCar';export {yourCar} from './src/onfoot/lot57/lot';export {STUDIES} from './src/ui/garage/Study';";
  const pub=async(ios,flag)=>(await build({stdin:{contents:entry,resolveDir:process.cwd()},bundle:true,format:'esm',write:false,minifySyntax:true,minifyWhitespace:true,logLevel:'error',platform:'browser',
    loader:{'.webp':'empty','.png':'empty','.jpg':'empty','.css':'empty','.m4a':'empty','.mp3':'empty','.html':'empty','.glb':'empty','.woff2':'empty'},define:{'import.meta.env':'{}','__IOS_APP__':String(ios),'__PRIVATE_GARAGE__':String(flag),'__HALO__':String(flag)}})).outputFiles[0].text;
  for(const [ios,flag] of [[false,true],[false,false],[true,false]]){
    const code=await pub(ios,flag);
    for(const k of ['oc_monarch','OC Monarch','halo-frame','halo-pool','monarch-frame','monarch-pool','monarch-from-seat','left-coach-door','Liquid silver'])assert.equal(code.includes(k),flag,`${k} (iOS ${ios}, private ${flag})`);
    assert.ok(code.includes('oc_vespera'));
  }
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

// Exercise Game's actual start path, reconfiguration, store stills and live
// picker without booting a WebGL context. Only the GPU stage is substituted.
test('incoming run mode survives reconfigure, purchased and ordinary paint previews stay independent',async()=>{
  const result=await build({
    stdin:{contents:`
      export {Game} from './src/game/Game';
      export {defaults} from './src/game/settings';
      export {carPaint} from './src/preview/car';
      export {installUltra} from './src/ultra/bridge';`,resolveDir:process.cwd()},
    format:'iife',globalName:'testGarageGame',bundle:true,write:false,platform:'node',define:{'import.meta.env':'{}'},
    loader:{'.webp':'empty','.m4a':'empty','.html':'empty','.css':'empty','.glb':'empty'},
    plugins:[{name:'test-stage',setup(b){
      b.onLoad({filter:/preview\/reveal\.ts$/},()=>({loader:'ts',contents:`
        import {Group, Mesh} from 'three';
        import {carPaint} from './car';
        export const REVEAL_SECONDS=5,WAKE_ONLY_SECONDS=1.7;
        export function buildReveal(_,q,id,{paint}){
          const car=new Group(),mats={};car.userData.materials=mats;
          for(const k of ['paint','mirrorPaint']){
            const m=new Mesh(undefined,carPaint(paint,q,id,null,k==='mirrorPaint'));
            m.name=k;mats[k]=m.material;car.add(m);
          }
          return {car,buildMs:1,dispose(){}};
        }`}));
    }}],
  });
  const G=runInThisContext('(()=>{'+result.outputFiles[0].text+';return testGarageGame;})()',{filename:'garage-game.js'});
  const calls=[],stop=new Error('start reached road setup'),noop=()=>{};
  const game=Object.assign(Object.create(G.Game.prototype),{
    settings:{...G.defaults(),quality:'low',owner:false},mode:'free',profile:{p:{car:DONOR,vehicles:[DONOR]}},
    progress:{hypercarEarned:()=>false},starts:0,hyper:{live:false},exitActivity:noop,endIntro:noop,stopBench:()=>false,bankRun:noop,
    applyDensity:noop,leaveVenue:noop,leaveCity:noop,setHyper:noop,syncAtmosphere:noop,
    audio:{start:noop,applyVolumes:noop},menuMusic:{stop:noop},soundtrack:{stop:noop,setVolume:noop,prepare:noop,free:noop},
    govLadder(){throw stop;},car:{configure:noop,planDoor:noop,planBodywork:v=>calls.push(v),armMeshes:[]},
    showStills:new Map(),stillQueue:[],stillSaving:new Set(),stillWants:new Map(),stillFails:new Map(),stillRun:0,revealDead:new Set(),renderer:{compileAsync:async()=>{}},
    // (#50's driver wardrobe and #49's showroom map release, which reads the scene, and the hood's textures became Game fields in the merges with and after
    // #51: Object.create skips field initialisers)
    wardrobe:{read:()=>undefined},programs:{letGo:noop,drop:noop},underTex:new Map(),showroomMaps:new Set(),scene:new M.Group(),
  });
  for(const style of [VESPERA,AURORA]){
    G.installUltra(()=>({owned,equipped:style===AURORA?{paint:AURORA}:equipped}));
    for(const mode of ['survival','free']){
      calls.length=0;
      await assert.rejects(game.prepareRun(mode),e=>e===stop);   // (start() itself catches a failed start and goes back to the menu)
      assert.equal(game.mode,mode);
      game.configureCar();
      const expected=mode==='free'?style:'';
      assert.deepEqual(calls,[expected,expected],mode+' start and mid-run');
    }
    for(const look of [undefined,{id:'paint-test',hex:0x975533,finish:{metalness:.85,roughness:.2}}]){
      const hex=look?.hex??0xabc034;
      const sh=game.stageShow(DONOR,hex,look);
      const check=stage=>{
        assert.equal(stage.car.getObjectByName(VESPERA),undefined);
        for(const k of ['paint','mirrorPaint']){
          const m=stage.car.getObjectByName(k);
          assert.equal(m.visible,true);
          // (2026-12-21: the menu shows the full model on Low too; it was the phone's until then)
          assert.ok(m.material===G.carPaint(hex,'high',DONOR,look?.finish??null,k==='mirrorPaint'),k+' material');
        }
      };
      assert.equal(game.settings.quality,'low');
      assert.equal(game.revealQuality(),'high','the menu shows the full model whatever the driving setting');
      game.rv={stage:null,show:sh};game.buildRevealStage();check(game.rv.stage);
      game.rv=null;game.stillQueue.push(sh);game.renderStills();check(game.stillJob.stage);
      game.stillJob=null;
      // the menu's and the garage's cards (2026-12-21, `fit`) show the body fitted to the car, over whatever it wears
      const card=game.stageShow(DONOR,hex,look,undefined,undefined,true,true);
      assert.equal(card.body,style===VESPERA?VESPERA:undefined);
      const {car}=game.buildStage(card);
      assert.equal(!!car.getObjectByName(VESPERA),style===VESPERA,'the card shows the fitted body');
      assert.equal(car.getObjectByName('paint').visible,style!==VESPERA,'and not the car under it');
      assert.equal(game.showKey(card)===game.showKey(game.stageShow(DONOR,0x123456,null,undefined,undefined,true,true)),style===VESPERA,'one picture whatever the paint under a body');
    }
  }
  // a picture whose encoding fails after a drive has started is not made again in the drive (2026-12-22); on the menu it is,
  // while a card wants it, and a card that goes takes its picture off the queue
  const noBlob=()=>{let done;const cv={width:16,height:9,toBlob(f){done=()=>f(null);}};return {cv,fail:async()=>{done();await new Promise(r=>setTimeout(r,5));}};};
  const card=game.stageShow(DONOR,0xabc034),drop=game.wantPicture({car:DONOR,paint:0xabc034});
  let blob=noBlob();game.keepStill(card,blob.cv);assert.equal(game.showroomQueue,1);
  game.cancelMenuStills();await blob.fail();assert.equal(game.showroomQueue,0,'nothing waits once a drive has started');
  blob=noBlob();game.keepStill(card,blob.cv);await blob.fail();
  assert.equal(game.stillQueue.length,1,'on the menu it is tried again');
  const drop2=game.wantPicture({car:DONOR,paint:0xabc034});drop();assert.equal(game.stillQueue.length,1,'another card still wants it');
  drop2();drop2();assert.equal(game.stillQueue.length,0,'nobody wants it any more');
  game.showroomStill(DONOR,0xabc034);game.wantPicture({car:DONOR,paint:0xabc034})();
  assert.equal(game.stillQueue.length,1,'what is not a card keeps its own');game.stillQueue.length=0;
  // a body on a car the player doesn't have is not fitted, on the road or on a card; nor on another car
  G.installUltra(()=>({owned,equipped}));
  game.profile.p.vehicles=[];
  assert.equal(game.stageShow(DONOR,0xabc034,null,undefined,undefined,true,true).body,undefined);
  game.profile.p.vehicles=[DONOR];
  assert.equal(game.stageShow('rossini-gt',0xabc034,null,undefined,undefined,true,true).body,undefined);
  // the simpler model where a phone could not hold the full one (its mark, left by a page that closed while one was up)
  const keep=globalThis.localStorage,kept=new Map([['tsu.fullModel',JSON.stringify({trying:Date.now()-5000})]]);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v),removeItem:k=>kept.delete(k)}});
  game.dev={phone:true,why:'test'};
  assert.equal(game.revealQuality(),'phone','a phone that died holding the full model keeps the simpler one');
  assert.ok(JSON.parse(kept.get('tsu.fullModel')).died,'and remembers it');
  game.settings.quality='ultra';assert.equal(game.revealQuality(),'high','the player\'s own Ultra still draws it');
  game.settings.quality='low';game.dev=undefined;
  assert.equal(game.revealQuality(),'high','a desktop always does');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:keep});
  // Prism garage lighting is sold (an Epic case prize, also 675 gems directly) and only the reveal stage draws it, so
  // the garage stage of the car you drive must show it once owned and equipped. Product cards, paint picks and stills
  // stay stock, and the own stage never takes the equipped wrap over the garage paint (review 2026-12-16).
  const kit=['prism_garage_lighting','pacific_tide_underglow','midnight_chrome'];
  G.installUltra(()=>({owned:kit,equipped:{garage:kit[0],light:kit[1],paint:kit[2]}}));
  const ownShow=game.stageShow(game.carId,0xabc034,null,undefined,undefined,true);
  assert.equal(ownShow.trim.prism,true,'own-car garage stage shows Prism');
  assert.equal(ownShow.trim.tide,true,'own-car garage stage shows the underglow');
  assert.equal(ownShow.trim.paint,undefined,'own-car stage keeps the garage paint');
  assert.equal(game.stageShow(game.carId,0xabc034,null,undefined,'custom_plate',true).trim.prism,false,'product card');
  assert.equal(game.stageShow(game.carId,0xabc034).trim.prism,false,'paint pick or still');
  assert.equal(game.stageShow(game.carId===DONOR?'rossini-gt':DONOR,0xabc034,null,undefined,undefined,true).trim.prism,false,'another car');
  G.installUltra(()=>({owned:[],equipped:{garage:kit[0]}}));
  assert.equal(game.stageShow(game.carId,0xabc034,null,undefined,undefined,true).trim.prism,false,'equipped but not owned');
});

test('Vite public and iOS flags eliminate the private collection code, owner build retains it',async()=>{
  const {resolveConfig}=await import('vite');
  const envKeys=['VITE_OWNER_TEST_BUILD','VITE_PUBLIC_BUILD','VITE_IOS_APP','VITE_PAYMENTS_LIVE'];
  const original=envKeys.map(k=>process.env[k]);
  try {
    for(const [owner,ios] of [[true,false],[false,false],[false,true]]){
      Object.assign(process.env,{VITE_OWNER_TEST_BUILD:String(owner),VITE_PUBLIC_BUILD:String(!owner),
        VITE_IOS_APP:String(ios),VITE_PAYMENTS_LIVE:'false'});
      const {define,plugins}=await resolveConfig({mode:'production'},'build');
      assert.equal(define.__PRIVATE_GARAGE__,String(owner));assert.equal(define.__HALO__,String(M.HALO.on),'the Halo follows its one switch, rules.ts, in every build alike');
      // its pictures too: Vite writes an imported picture even where nothing uses it, and the page's build then stops
      const pictures=plugins.find(p=>p.name==='study-pictures');
      for(const f of ['/src/ui/assets/cars/oc_halo.webp','/src/ui/menu/art/oc_halo.webp'])assert.equal(!!pictures.load(f),!M.HALO.on,f);
      for(const f of ['/src/ui/assets/cars/oc_monarch.webp','/src/ui/menu/art/oc_monarch.webp'])assert.equal(!!pictures.load(f),!owner,f);
      assert.equal(pictures.load('/src/ui/menu/art/oc_vespera.webp'),null);
      const output=await build({stdin:{resolveDir:process.cwd(),contents:`
        export {CarCards} from './src/ui/garage/CarCards';
        export {study} from './src/ultra/atelier';`},
        bundle:true,format:'esm',platform:'browser',write:false,minifySyntax:true,minifyWhitespace:true,jsx:'automatic',
        define:{...define,'import.meta.env':'{}'},loader:{'.webp':'empty','.css':'empty','.glb':'empty'}});
      const code=output.outputFiles[0].text;
      // (2026-12-27: the study's own box, buildHover, is no longer drawn; the study is the OC Monarch's real body, so its parts are what is looked for)
      for(const key of ['oc_monarch','OC Monarch','monarch-mirror','monarch-from-seat','monarch-driver'])assert.equal(code.includes(key),owner,key);
      // (the OC Halo is in every build or in none, by its one switch; its id alone is the ledger's, known while it is off as Luna's was)
      for(const key of ['halo-mirror','halo-from-seat','halo-driver'])assert.equal(code.includes(key),M.HALO.on,key);
      assert.ok(code.includes('oc_vespera'));
    }
  }finally{
    envKeys.forEach((k,i)=>{if(original[i]===undefined)delete process.env[k];else process.env[k]=original[i];});
  }
});

test('the Vespera body swap hides the donor body, never the equipped plate or Pacific Tide',()=>{
  const g=new M.Group(),names=['paint','plate','ultra-plate','pacific-tide','contact-shadow','parked-trim'];
  for(const name of names){const o=new M.Group();o.name=name;g.add(o);}
  M.replaceExterior(g,new M.Group());
  const shown=Object.fromEntries(names.map(n=>[n,g.getObjectByName(n).visible]));
  assert.deepEqual(shown,{paint:false,plate:false,'ultra-plate':true,'pacific-tide':true,'contact-shadow':true,'parked-trim':true});
});

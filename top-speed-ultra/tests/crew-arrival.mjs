// CPU only, no on-foot build. Camera framing and activation use the shipping modules.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { PerspectiveCamera, Vector3 } from 'three';
import { guests, blocking, crewShot, POSE } from '../src/ultra/crew-camera.ts';
const bundle=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export { FACE_IDS } from './src/onfoot/blocky/faces';
    export { CAST, CAST_PACK, castPerson } from './src/onfoot/cast';
    export { hasUltra, installUltra, previewUltra, refreshUltra } from './src/ultra/bridge';
    export { installCrew, offerCrew } from './src/ultra/crew';`},
  // Skip in these tests is synchronous, before the deferred WebGL module is requested.
  external:['./crew-shot'],loader:{'.webp':'dataurl'},write:false,bundle:true,platform:'node',format:'esm',
});
const {FACE_IDS,CAST,CAST_PACK,castPerson,hasUltra,installUltra,previewUltra,refreshUltra,installCrew,offerCrew}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

test('all eight rigs get two distinct base cast partners with their own cars and wardrobe',()=>{
  assert.equal(FACE_IDS.length,8);
  assert.ok(!CAST_PACK.identities.some(c=>c.id==='chadaline')); // Retired rig never becomes a guest.
  for(const id of FACE_IDS) {
    const team=guests(id);
    assert.equal(new Set([id,...team.map(g=>g.id)]).size,3);
    assert.notEqual(team[0].car,team[1].car);
    assert.notEqual(team[0].paint,team[1].paint);
    for(const g of team) {
      assert.ok(CAST.some(c=>c.id===g.id));
      assert.ok(castPerson(g.id).outfit.length>0);
    }
  }
});

test('headlights rise before doors, cast walk clear, then a stable group pose, reduced motion goes straight there',()=>{
  const plan=t=>crewShot(t,false,1.6);
  assert.ok(plan(.6).lamps>plan(0).lamps);
  assert.equal(plan(.5).open,0);
  assert.equal(plan(1.55).open,1);
  assert.equal(plan(1.5).reveal,false);
  assert.equal(plan(1.55).reveal,true);
  assert.equal(plan(3.4).open,0);
  assert.equal(plan(POSE).posed,true);
  assert.deepEqual(plan(POSE),plan(20));
  assert.deepEqual(plan(POSE),crewShot(0,true,1.6));
  for(let frame=0;frame<POSE*60;frame++) {
    const {move}=plan(frame/60);
    const actors=[-1,0,1].map(i=>blocking(i,move));
    for(let i=0;i<3;i++) {
      const p=actors[i];
      assert.ok(p.z>=2.65 || (Math.abs(p.x)>1.4 && Math.abs(p.x)<2.18));
      for(const q of actors.slice(i+1)) assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>1);
    }
  }
});

test('every face and both shoes stay in the shot at 375 and 1440 from the reveal through the photo',()=>{
  for(const aspect of [375/812,393/852,1440/810,852/393]) {
    const eye=new PerspectiveCamera(40,aspect,.05,90);
    for(let frame=93;frame<=POSE*60;frame++) {
      const shot=crewShot(frame/60,false,aspect);
      eye.position.set(...shot.eye); eye.fov=shot.fov; eye.lookAt(...shot.aim);
      eye.updateProjectionMatrix(); eye.updateMatrixWorld();
      for(const side of [-1,0,1]) {
        const actor=blocking(side,shot.move);
        for(const x of [-.31,.31]) for(const y of [0,2.05]) {
          const p=new Vector3(actor.x+x,y,actor.z).project(eye);
          assert.ok(Math.abs(p.x)<.96 && Math.abs(p.y)<.98 && p.z<1,`aspect ${aspect}, frame ${frame}, projection ${p.toArray()}`);
        }
      }
    }
  }
});

test('menu preview only, no timed invitation, no unowned scene, skip and revoke leave no UI',()=>{
  const nodes=new Set();
  const add = n=>{nodes.add(n);n.isConnected=true;};
  let inMenu=false,returns=0;
  globalThis.window=new EventTarget();
  window.addEventListener('ocu:crew-closed',()=>returns++);
  globalThis.document={
    querySelector(q) {return q==='.overlay.menu'?inMenu:this.getElementById(q.slice(1));},
    getElementById(id){return [...nodes].find(n=>n.id===id);}, body:{append:add},
    createElement(){return {style:{}, hidden:false, append(...ns){this.children=ns;},
      showModal(){this.open=true;}, close(){this.open=false;}, setAttribute(){},
      remove(){nodes.delete(this);this.isConnected=false;}};},
  };
  const state={equipped:{arrival:'crew_arrival'},owned:[]};
  installUltra(()=>state); installCrew(); assert.ok(hasUltra('crew'));
  previewUltra('crew_arrival'); assert.equal(nodes.size,0);
  inMenu=true; previewUltra('crew_arrival'); assert.equal(nodes.size,1);
  document.getElementById('crew-shot').children[1].onclick();
  assert.equal(nodes.size,0);
  assert.equal(returns,1,'one-shot return for the Rewards preview');
  inMenu=false;
  const show=offerCrew({});
  assert.equal(nodes.size,0,'unowned offer stays off screen');
  assert.equal(show.active(true),false);
  state.owned.push('crew_arrival');refreshUltra();
  const [button]=nodes;
  assert.equal(button.hidden,false,'late equip offers a button in the same visit');
  assert.equal(show.active(false),false); assert.equal(button.hidden,true);
  button.onclick();previewUltra('crew_arrival');
  assert.equal(document.getElementById('crew-shot'),undefined,'never start during a walk');
  for(let i=0;i<1800;i++)assert.equal(show.active(true),false);
  refreshUltra();assert.equal(nodes.size,1);assert.equal(button.hidden,false);
  assert.equal(document.getElementById('crew-shot'),undefined,'proximity and refresh never start playback');
  button.onclick(); assert.equal(show.active(true),true);
  state.owned=[]; refreshUltra(); assert.equal(show.active(true),false);
  state.owned.push('crew_arrival');refreshUltra();
  assert.equal(nodes.size,1);assert.equal(show.active(true),false);
  show.dispose(); refreshUltra();button.onclick(); assert.equal(nodes.size,0);
  assert.equal(returns,1,'no Store return from a live visit');
  delete globalThis.window;
  delete globalThis.document;
});

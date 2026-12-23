// CPU-only, no venue build needed. Keep the court in sync without another material or a lingering mesh.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * from './src/game/courtDetails';
    export { courtMarks } from './src/game/venueCourt';
    export { CLAUDINA } from './src/game/anaheim/Claudina';
    export { BAR_FRAME, BAR_POLES, BAR_ROWS, barX } from './src/game/anaheim/VenueLots';
    export { Stylizer } from './src/game/render/style';
    export { finishLod } from './src/onfoot/venues/sportsbar/lod';
    export { lightParkedPlayer } from './src/onfoot/venues/sportsbar/parked';
    export { setBarNight } from './src/onfoot/venues/sportsbar/mats';
    export { buildBarLot } from './src/onfoot/venues/sportsbar/lot';
    export { Kit } from './src/onfoot/lot57/geom';
    export * as THREE from 'three';
  ` },
  write: false, bundle: true, platform: 'node', format: 'esm',
  loader: {'.glb':'dataurl','.webp':'dataurl'}, define: {'import.meta.env':'{}'},
});
const { THREE, courtTrim, syncCourt, courtMarks, CLAUDINA, BAR_FRAME, BAR_POLES, BAR_ROWS, barX, buildBarLot, Kit, Stylizer, finishLod, setBarNight, lightParkedPlayer } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

test('the walking and driving crossing and parking signs use the same corners', () => {
  const kit = new Kit();
  const P = new THREE.MeshBasicMaterial();
  const segment = Array(417).fill({p:[-66162,-93236,21,-166]});
  buildBarLot(kit, new Proxy({}, {get:()=>P}), BAR_FRAME, {seg:segment},
    [[0,0],[1,0],[1,1],[0,1]], [], {x:0,z:0,face:0});
  const ranges=finishLod(kit);
  const road=ranges.get('lot-asphalt');
  assert.ok(road.lowCount===road.shared && road.hiCount>road.lowCount,'only HD and Ultra draw the fine utility trench');
  const paint = kit.entries.find(e=>e.name==='venue-markings').batch.pos;
  const g = courtTrim().mesh(P).geometry;
  const key = (x,z) => Math.fround(x) + '/' + Math.fround(z);
  const walk = new Set(), drive = new Set();
  for(let i=0;i<paint.length;i+=3) walk.add(key(...BAR_FRAME.toGame(paint[i],paint[i+2])));
  const p = g.attributes.position;
  for(let i=0;i<p.count;i++) drive.add(key(p.getX(i),p.getZ(i)));
  let lights=0, strips=0;
  courtMarks((colour,lit,...corners)=>{
    if (lit) lights++;
    if (corners[0][1]===0) strips++;
    for (const [x,y,z] of corners) {
      const k=key(x,z);
      assert.ok(walk.has(k),'missing from walk '+k);
      assert.ok(drive.has(k),'missing from drive '+k);
    }
  });
  assert.ok(lights>=8 && strips>=12);
  // Every backing is lit below the lettering intensity. Test the assembled
  // street batch, where colour and glow are two separate attributes.
  const panels=[], fill=[];
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i);
    if (Math.abs(y-4.3)<1e-5 && g.attributes.streetLamp.getX(i)<1) panels.push(g.attributes.streetLamp.getX(i));
    if (Math.abs(p.getX(i)-barX(6))<1.261 && Math.abs(p.getZ(i)-BAR_ROWS[3])<2.651 &&
        y<-.02 && y>-.035) fill.push(y);
  }
  assert.equal(panels.length,16);
  // (2026-12-22: it was at least .2, and at that the teal went tan at night and the pale P was lost on it from the car)
  assert.ok(panels.every(k=>k>0 && k<.1),'the board lit, and dim enough for its P to read');
  assert.equal(fill.length,4);
  assert.ok(fill.every(y=>y<-.027 && y>-.035),'accessible paint between the asphalt and sedan contact shadow');
  assert.ok(g.index.count/3 < 600);
  console.log({lights, strips, triangles:g.index.count/3});
});

test('stream and preset changes reuse the district material and release court buffers', () => {
  const scene=new THREE.Scene(), group=new THREE.Group(), junctions=new Map();
  const tile=new THREE.Mesh();
  tile.geometry.setAttribute('streetLamp',new THREE.Uint8BufferAttribute([0],1,true));
  group.add(tile);scene.add(group);
  const city={group,junctions};
  const mesh=()=>group.getObjectByName('Claudina Court trim');
  syncCourt(city,true);
  assert.equal(mesh(),undefined);
  junctions.set(CLAUDINA,[]);
  let released=0;
  for(const end of ['quality','distance','district']){
    syncCourt(city,true);
    const trim=mesh();
    assert.equal(trim.material,tile.material);
    trim.geometry.addEventListener('dispose',()=>released++);
    syncCourt(city,true);
    assert.equal(mesh(),trim);
    assert.equal(group.children.length,2);
    if(end==='quality') syncCourt(city,false);
    if(end==='distance') { junctions.clear();syncCourt(city,true);junctions.set(CLAUDINA,[]); }
    if(end==='district') group.removeFromParent();
    assert.equal(mesh(),undefined);
  }
  assert.equal(released,3);
});

test('exit on Retro Low, switch to Ultra, stream in a replacement tile and switch back', () => {
  const group=new THREE.Group(), city={group,junctions:new Map([[CLAUDINA,[]]])};
  const style=new Stylizer({});
  function addTile() {
    const t=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial());
    t.geometry.setAttribute('streetLamp',new THREE.Uint8BufferAttribute([0],1,true));
    group.add(t);
    return t;
  }
  const tile=addTile(), real=tile.material;
  style.style(group);
  assert.ok(tile.material.isMeshToonMaterial);
  syncCourt(city,true);
  const trim=group.getObjectByName('Claudina Court trim');
  assert.equal(trim.material,tile.material);
  style.unstyle(group);
  assert.equal(tile.material,real);
  syncCourt(city,true);
  assert.equal(trim.material,real);
  tile.removeFromParent();
  const next=addTile();
  syncCourt(city,true);
  assert.equal(trim.material,next.material);
  style.style(group);
  syncCourt(city,true);
  assert.ok(trim.material.isMeshToonMaterial);
  assert.equal(trim.material,next.material);
  assert.equal(group.children.length,2);
  style.unstyle(group);
  syncCourt(city,false);
  style.dispose();
});

test('wall, street and pole pools keep the lit walk and turn off at noon', () => {
  const mats=new Proxy({}, {get:(o,k)=>o[k]??=(new THREE.MeshStandardMaterial())});
  setBarNight(mats,1,true);
  assert.equal(mats.pool.opacity,.5);
  assert.equal(mats.glow.opacity,.55);
  assert.ok(mats.pool.visible && mats.glow.visible);
  setBarNight(mats,0,true);
  assert.equal(mats.pool.opacity,0);
  assert.ok(!mats.pool.visible && !mats.glow.visible);
});

test('the nearest pole lights the parked player and leaves the shared car material alone', () => {
  const car=new THREE.Group(), paint=new THREE.MeshStandardMaterial(), tyre=new THREE.MeshStandardMaterial();
  const [x,z]=BAR_FRAME.toLocal(...BAR_POLES[3]);
  car.position.set(x+1,0,z+1);
  car.userData.materials={paint,tyre};
  car.add(...[paint,paint,tyre].map(m=>new THREE.Mesh(new THREE.BoxGeometry(),m)));
  const compile=paint.onBeforeCompile;
  lightParkedPlayer(car);
  const [a,b,c]=car.children;
  assert.notEqual(a.material,paint);
  assert.equal(a.material,b.material);
  assert.equal(c.material,tyre);
  assert.equal(paint.onBeforeCompile,compile);
  for(const lib of [THREE.ShaderLib.standard,THREE.ShaderLib.toon]){
    const sh={...lib,uniforms:{}};
    a.material.onBeforeCompile(sh,{});
    assert.deepEqual(sh.uniforms.uPlayerPole.value.toArray(),[x,6,z]);
    assert.ok(sh.fragmentShader.includes('outgoingLight += uLotGlow'));
  }
});

// CPU-only, no venue build needed. Keep the court in sync without another material or a lingering mesh.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * from './src/game/courtDetails';
    export { courtMarks } from './src/game/venueCourt';
    export { CLAUDINA } from './src/game/anaheim/Claudina';
    export { BAR_FRAME } from './src/game/anaheim/VenueLots';
    export { buildBarLot } from './src/onfoot/venues/sportsbar/lot';
    export { Kit } from './src/onfoot/lot57/geom';
    export * as THREE from 'three';
  ` },
  write: false, bundle: true, platform: 'node', format: 'esm',
  loader: {'.glb':'dataurl','.webp':'dataurl'}, define: {'import.meta.env':'{}'},
});
const { THREE, courtTrim, syncCourt, courtMarks, CLAUDINA, BAR_FRAME, buildBarLot, Kit } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

test('the walking and driving crossing and parking signs use the same corners', () => {
  const kit = new Kit();
  const P = new THREE.MeshBasicMaterial();
  const segment = Array(417).fill({p:[-66162,-93236,21,-166]});
  buildBarLot(kit, new Proxy({}, {get:()=>P}), BAR_FRAME, {seg:segment},
    [[0,0],[1,0],[1,1],[0,1]], [], {x:0,z:0,face:0});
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

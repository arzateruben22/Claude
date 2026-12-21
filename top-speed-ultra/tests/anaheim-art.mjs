// Geometry and streaming checks for the view from the street, with no GPU.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
const result=await build({
  stdin:{contents:`export {PerspectiveCamera,Vector3} from 'three'; export {District} from './src/game/anaheim/District';
  export {Batch} from './src/game/anaheim/StreetMesh';
  export {lampPhase,signalPhase} from './src/game/anaheim/Signals';
  export {cantina,cantinaSigns} from './src/game/anaheim/Claudina';
  export {bannerPanels} from './src/game/anaheim/Banners';`,resolveDir:process.cwd()},
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {PerspectiveCamera,Vector3,District,Batch,cantina,cantinaSigns,bannerPanels,lampPhase,signalPhase}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const city=new District(),g=city.graph;
for(let tick=0;tick<=720;tick++){
  const t=tick/10;
  for (const angle of [0,0.15,Math.PI/2,Math.PI,3*Math.PI/2]) {
    const p=signalPhase(angle,t);
    assert.equal(Math.abs(Math.sin(angle))>0.71 ? lampPhase(t)%3 : Math.floor(lampPhase(t)/3),
      p<14 ? 0 : p<17 ? 1 : 2);
  }
}
const b=new Batch();cantina(b);
const mesh=b.mesh(),p=mesh.geometry.attributes.position;
let margin=Infinity;
for(let i=0;i<p.count;i++) {
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  assert(Number.isFinite(x+y+z));
  if(y<0) continue;
  for(const road of g.near(x,z)) margin=Math.min(margin,road.gap(x,z));
}
console.log('Claudina minimum clearance',margin.toFixed(2),'m',mesh.geometry.index.count/3,'triangles');
assert(margin>0.9);
mesh.geometry.dispose();
// Neighbouring tiles must agree on the position, colour and normal of each
// shared corner. Test negative coordinates on both tile axes.
const ground=(x,z)=>{
  const batch=new Batch();
  batch.ground(x,z);
  const {geometry}=batch.mesh(), {position,color,normal}=geometry.attributes;
  const samples=new Map();
  for(let i=0;i<position.count;i++) {
    assert.equal(normal.getY(i),1);
    samples.set([position.getX(i),position.getZ(i)].join(','),[color.getX(i),color.getY(i),color.getZ(i)]);
  }
  assert(new Set([...samples.values()].map(v=>v.join(','))).size>3);
  geometry.dispose();
  return samples;
};
const centre=ground(-8000,-9600);
for(const side of [ground(-7840,-9600),ground(-8000,-9440)]) {
  const shared=[...centre.keys()].filter(k=>side.has(k));
  assert(shared.length>=2);
  for(const k of shared) assert.deepEqual(side.get(k),centre.get(k));
}
const pos=[],uv=[];cantinaSigns(pos,uv);
// The courtyard has its own lot-facing board, plus the front board and
// both faces of the pylon and reader. The signs reuse the existing atlas.
assert.equal(pos.length,6*6*3);
assert.equal(uv.length,6*6*2);
assert.deepEqual(uv.slice(0,12),uv.slice(12,24));
assert(Math.abs((pos[0]+pos[6])/2+6626)<.4 && Math.abs((pos[2]+pos[8])/2+9356.6)<.4);
assert(uv.every(v=>v>=0 && v<=1));
let farOmitted=0,trimOmitted=0;
let peak=0,peakTri=0,prev=new Set(),checked=0;
const positions=[
  ['Harbor',-7891,-9390],['Resort',-7784,-9625],['Claudina',-6595,-9354],['Lincoln',-7628,-12956],
  ['Gene Autry',-5546,-8812],['Dupont',-5166,-8612],['Orangewood',-4875,-8404],
  ['Katella',-4875,-9475],['Lot 57',-5143,-8340],['State College',-5480,-8980],['Harbor',-7891,-9390]
];
for(const [name,x,z] of positions){
  city.stream(x,z,25);
  assert.equal(city.active.size,25);
  let bowls=0,bytes=0,tris=0,windows=0;
  for(const [id,m] of city.active) {
    const {index,attributes:a}=m.geometry;
    const count=m.geometry.drawRange.count;
    if(count!==Infinity) {
      assert(count<=index.count && count%3===0);
      const trim=m.geometry.userData.trimCount;
      assert(Number.isInteger(trim) && trim>=0 && trim%3===0 && trim<=index.count-count);
      farOmitted+=(index.count-count-trim)/3;
      trimOmitted+=trim/3;
      for(let k=count;k<index.count;k++) {
        const v=index.getX(k);
        assert(a.paving.getX(v)!==-32768,'stadium truncated');
        if (k<index.count-trim) assert(a.position.getY(v)<0.1,'missing elevated road face');
        else {
          // glazing only: 0, or 7 for the futuristic district's tagged glazing (never road or walk paving)
          assert([0,7].includes(a.paving.getX(v)),'decorative LOD contains paving');
          assert(a.position.getY(v)>=-0.12 && a.position.getY(v)<100,'detail outside building envelope');
        }
      }
    }
    assert(a.color.normalized && a.normal.normalized);
    assert(a.paving.count===a.position.count && a.paving.itemSize===2);
    // Screen-space frames use the spare coordinate on architectural glass.
    // A wrapped span would be mistaken for ordinary construction or a kerb.
    // (7: the futuristic district's tagged glazing; y below zero with x zero: a venue's dry ground, not glass)
    for(let i=0;i<a.paving.count;i++){
      if((a.paving.getX(i)!==0 && a.paving.getX(i)!==7) || a.paving.getY(i)<=0) continue;
      const u=a.paving.getY(i)/1024;
      assert(Number.isInteger(u)&&u>=1&&u<=30);
      assert(a.position.getY(i)>0);
      windows++;
    }
    if(a.paving.array.includes(-32768)) bowls++;
    bytes+=index.array.byteLength;tris+=index.count/3;
    for(const v of Object.values(a)) bytes+=v.array.byteLength;
    if(prev.has(m)) continue;
    checked++;
    for(const a1 of Object.values(a)) assert(a1.array.every(Number.isFinite),'invalid vertex in '+id);
    assert(index.array.every(i=>i>=0 && i<a.position.count));
  }
  assert.equal(city.active.get(Math.floor(x/160)+1000*Math.floor(z/160)).geometry.drawRange.count,Infinity);
  assert.equal(bowls,Math.hypot(x+4866.85,z+8874.55)<900 ? 1 : 0,name+' bowl');
  assert(bytes<12*1024*1024);
  prev=new Set(city.active.values());peak=Math.max(peak,bytes);peakTri=Math.max(peakTri,tris);
  assert([...city.banners.keys()].every(key=>city.active.has(key)));
  const flags=[...city.banners.values()].flat();
  assert.equal(windows%4,0,name+' incomplete glazing');
  if(name==='Resort'||name==='Harbor') {
    assert(flags.some(f=>!f.ballpark&&!f.shop));
    const shops=flags.filter(f=>f.shop);
    assert.deepEqual(new Set(shops.map(f=>f.shop.index)),new Set([0,1,2,3]));
    for(const sign of shops) {
      const faces=[],uv=[];
      bannerPanels([sign],faces,uv);
      assert.equal(uv.length,24);
      // Both the fascia and the glass must face out, clear of the awning.
      for(const k of [0,18]) {
        const across=new Vector3(...faces.slice(k+3,k+6)).sub(new Vector3(...faces.slice(k,k+3)));
        const up=new Vector3(...faces.slice(k+6,k+9)).sub(new Vector3(...faces.slice(k+3,k+6)));
        assert(across.cross(up).dot(new Vector3(Math.sin(sign.h),0,Math.cos(sign.h)))>1);
      }
      assert(faces[1]>faces[25]);
    }
    assert(windows>0);
  }
  if(name==='Gene Autry'||name==='State College') assert(flags.some(f=>f.ballpark));
  const panels=[],coords=[];
  bannerPanels(flags,panels,coords);
  assert.equal(panels.length,flags.length*36);
  assert(coords.every(v=>v>0 && v<1));
  console.log(name,bytes,tris,bowls,flags.length);
}
// At one new tile per frame there must never be two stadiums or a blank frame,
// including the tile on which the previous batch is retired.
let steps=0;
for(let i=-38;i<=-25;i++){
  city.stream(i*160,-8874,25);
  for(let n=0;n<5;n++){
    city.stream((i+1)*160,-8874,1);
    const count=[...city.active.values()].filter(m=>m.geometry.attributes.paving.array.includes(-32768)).length;
    const dist=Math.abs((i+1)*160+4866.85);
    assert(count<=1&&(dist>=880||count===1),'bowl count at '+i);
    steps++;
  }
}
city.dispose();
console.log('PASS',checked,'meshes, peak',peak,'bytes,',peakTri,'triangles,',steps,'rolling updates');

assert(farOmitted>0);console.log('Distant triangles omitted across samples',farOmitted);

// Floating origin, elevation and distant stadium must use the real bounds.
// No vertex inside a viewport may belong to a disabled mesh.
const sweep=new District(); sweep.stream(-7891,-9390,25);
const c=new PerspectiveCamera(50,375/812,0.1,1500),v=new Vector3();
c.position.set(-7891,1.7,-9390).applyMatrix4(sweep.group.matrix);
let hidden=0,seen=0;
for(let i=0;i<8;i++) {
  c.rotation.y=Math.PI*i/4;
  sweep.clipTiles(c);
  for(const m of sweep.active.values()) {
    if(m.visible){seen++;continue;}
    hidden++;
    const attr=m.geometry.attributes.position;
    for(let k=0;k<attr.count;k++) {
      v.fromBufferAttribute(attr,k).applyMatrix4(sweep.group.matrix).project(c);
      assert(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))>=1);
    }
  }
  sweep.clipTiles(null);
  assert([...sweep.active.values()].every(m=>m.visible));
}
assert(seen>0 && hidden>0);
console.log('Clipped',hidden,'of',hidden+seen,'portrait tiles');

sweep.dispose();

assert(trimOmitted>0,'no near-only decor culled');
console.log({trimOmitted});

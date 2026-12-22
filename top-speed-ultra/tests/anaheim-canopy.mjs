// Exercise the actual indexed tile path and its near/far split, without WebGL.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
const result=await build({
  stdin:{contents:`export {Batch} from './src/game/anaheim/StreetMesh';
    export {palm,shadeTree} from './src/game/anaheim/Blocks';`,resolveDir:process.cwd()},
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {Batch,palm,shadeTree}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const x=-7891,z=-9390;
// (neon pass 4, step 1) A shade tree is a record now, drawn by two instanced meshes of its own (Trees.ts): it must put
// nothing at all in the tile's batch, near or far, and keep its place, height and number for KitRules.plantTrees. Its
// foliage height, its reach over the verge, its crown and its shade are held to this file's own limits in
// tests/anaheim-neon4.mjs ("PASS shape"), and the list of places to the one this file's trees were drawn at.
for(let seed=0;seed<180;seed++) {
  const h=4.2+(seed%5)*0.6, b=new Batch();
  shadeTree(b,x,z,h,seed);
  const {index,attributes:a}=b.mesh().geometry;
  assert.equal(a.position.count,0,'a shade tree in the tile batch');
  assert.equal(index.count,0);
  assert.deepEqual(b.trees,[{x,z,h,n:seed}]);
}
console.log('shade tree 180 seeds, nothing in the tile batch');
// (neon pass 3 gave the near palm eight fronds: 54 triangles far as before, up to 90 within its close-up range)
for (const [plant,vertices,tris,nearCap] of [[palm,108,54,90]]) {
  let peak=0,near=0,far=0;
  for(let seed=0;seed<180;seed++) {
    const fan=plant===palm, resort=seed%2===0;
    const h=fan ? 6.5+(seed%9)*0.61 : 4.2+(seed%5)*0.6;
    const b=new Batch();
    plant(b,x,z,h,seed,resort);
    const g=b.mesh().geometry, {index,attributes:a}=g;
    const {position:p,paving,normal,color,streetLamp}=a;
    assert.equal(g.groups.length,0);
    assert(p.count<vertices && g.userData.farCount/3<=tris && index.count/3<=nearCap,'plant exceeds previous cost');
    assert(g.userData.trimCount>0 && g.userData.farCount>0);
    assert.equal(g.userData.farCount+g.userData.trimCount,index.count);
    assert(index.array.every(i=>i<p.count));
    for(const attr of Object.values(a)) assert.equal(attr.count,p.count);
    for(let i=g.userData.farCount;i<index.count;i++) assert.equal(paving.getX(index.getX(i)),0);
    // Compare diameters across each ring, allowing the shaft to lean.
    const rings=new Map();
    let maxY=-Infinity, minGreen=1, maxGreen=0;
    for(let i=0;i<p.count;i++) {
      const y=p.getY(i), radius=Math.hypot(p.getX(i)-x,p.getZ(i)-z);
      assert(Number.isFinite(radius+y));
      assert(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))>0.98);
      if (paving.getX(i)!==0) {
        assert(fan);
        assert(Math.abs(paving.getX(i)+16+y*36)<0.51,'scar spacing changes at waist');
        assert(radius<0.75);
        const level=Math.round(y*100);
        if (!rings.has(level)) rings.set(level,[]);
        rings.get(level).push([p.getX(i),p.getZ(i)]);
      } else if(y>0) {
        assert(y>= (fan ? 4.8 : 2.55),'low foliage');
        assert(radius<3.7,'beyond verge');
        maxY=Math.max(maxY,y);
        minGreen=Math.min(minGreen,color.getY(i));
        maxGreen=Math.max(maxGreen,color.getY(i));
      }
    }
    if(fan) {
      const widths=[...rings].sort(([a],[b])=>a-b).map(([,points])=>
        Math.max(...points.map(([x,z])=>Math.hypot(x-points[0][0],z-points[0][1]))));
      assert(widths.length>=3 && widths.slice(1).every((w,i)=>w<widths[i]),'palm taper');
    } else assert.equal(rings.size,0);
    assert.equal(streetLamp.array.some(v=>v===66),fan&&resort);
    assert(maxY>h+1.4 && maxGreen>2*minGreen,'crown height and shade');
    peak=Math.max(peak,p.count); near=Math.max(near,index.count/3); far=Math.max(far,g.userData.farCount/3);
    g.dispose();
  }
  console.log(plant===palm ? 'palm' : 'shade tree', '180 seeds, peak vertices',peak,'near/far triangles',near,far);
}

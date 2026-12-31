// Build first with node tools/chad/export.mjs --body.
// node tests/chad-cost.mjs [--file=tests/out/chad/chad.glb] [--self-test]
// Static costs for one figure. No renderer, timing loop, network or phone.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';

const {values:flags}=parseArgs({options:{
  file:{type:'string',default:'tests/out/chad/chad.glb'},'self-test':{type:'boolean'}
}});
const limits={
  ultra:{tris:45000,calls:4,bytes:16_000_000},
  retro:{tris:15000,calls:2,bytes:5_000_000},
  mid:{tris:12000},
  far:{tris:2500,calls:1}
};
const levels=Object.keys(limits);
assert(existsSync(flags.file),'Missing '+flags.file+'. Run node tools/chad/export.mjs --body first.');
const data=readFileSync(flags.file);
assert.equal(data.toString('ascii',0,4),'glTF');
assert.equal(data.readUInt32LE(4),2);
assert.equal(data.readUInt32LE(8),data.length);
assert.equal(data.toString('ascii',16,20),'JSON');
const end=20+data.readUInt32LE(12);
const doc=JSON.parse(data.subarray(20,end)),bin=data.subarray(end+8);
assert.equal(data.readUInt32LE(end+4),0x004e4942);
assert.equal(data.readUInt32LE(end),bin.length);
assert.deepEqual(doc.buffers,[{byteLength:bin.length}]);

// Use the dimensions of the actual packed WebPs. The fallback JPEG and
// WebP are alternatives. Neither file size describes its GPU allocation.
function textureCost(g,id){
  const t=g.textures[id],image=g.images[t.extensions.EXT_texture_webp.source];
  assert.equal(image.mimeType,'image/webp');
  const v=g.bufferViews[image.bufferView],offset=v.byteOffset??0;
  assert(v.buffer===0&&offset>=0&&v.byteLength>=20&&offset+v.byteLength<=bin.length);
  const b=bin.subarray(offset,offset+v.byteLength);
  assert.equal(b.toString('ascii',0,4),'RIFF');
  assert.equal(b.readUInt32LE(4)+8,b.length);
  assert.equal(b.toString('ascii',8,12),'WEBP');
  let w,h;
  switch(b.toString('ascii',12,16)){
    case 'VP8 ':
      assert.equal(b.readUIntLE(23,3),0x2a019d);
      w=b.readUInt16LE(26)&16383;h=b.readUInt16LE(28)&16383;break;
    case 'VP8L':
      assert.equal(b[20],47);
      w=1+(b.readUInt32LE(21)&16383);h=1+((b.readUInt32LE(21)>>>14)&16383);break;
    case 'VP8X':
      w=1+b.readUIntLE(24,3);h=1+b.readUIntLE(27,3);break;
    default:throw Error('Unexpected WebP header');
  }
  assert(w>0&&h>0&&w<=16384&&h<=16384);
  // Estimated uncompressed RGBA8 and all mip levels. No assumption about
  // hardware texture compression or live allocation in the finished game.
  let bytes=0;
  for(;;){
    bytes+=4*w*h;
    if(w===1&&h===1)break;
    w=Math.max(1,w>>1);h=Math.max(1,h>>1);
  }
  return {bytes,webp:b.length};
}

function measure(g){
  assert.deepEqual(g.scenes.map(s=>s.extras?.level),levels,'Expected four levels');
  return g.scenes.map((scene,i)=>{
    const level=levels[i],limit=limits[level];
    assert.equal(scene.extras.scope,'Full figure','Export the full body first');
    const seen=new Set(),textures=new Set();
    let tris=0,calls=0,skinned=false;
    function visit(id){
      assert(!seen.has(id),'Repeated scene node');seen.add(id);
      const node=g.nodes[id];
      for(const child of node.children??[])visit(child);
      if(node.mesh==null)return;
      if(node.skin!=null&&g.skins[node.skin]?.joints.length)skinned=true;
      for(const p of g.meshes[node.mesh].primitives){
        assert.equal(p.mode??4,4,'Expected a triangle mesh');
        const a=g.accessors[p.indices??p.attributes.POSITION];
        assert(a.count>0&&a.count%3===0);
        tris+=a.count/3;
        calls++;
        const material=g.materials[p.material],m=material.pbrMetallicRoughness;
        for(const ref of [m.baseColorTexture,m.metallicRoughnessTexture,material.normalTexture,
          material.occlusionTexture,material.emissiveTexture,material.extensions?.EXT_materials_bump?.bumpTexture]){
          if(ref)textures.add(ref.index);
        }
      }
    }
    scene.nodes.forEach(visit);
    assert(skinned&&tris>0&&calls>0&&textures.size>=2,level+' incomplete');
    let bytes=0,webp=0;
    for(const id of textures){
      const cost=textureCost(g,id);
      bytes+=cost.bytes;webp+=cost.webp;
    }
    assert(tris<=limit.tris,level+' triangle limit exceeded ('+tris+')');
    if(limit.calls)assert(calls<=limit.calls,level+' draw limit exceeded ('+calls+')');
    if(limit.bytes)assert(bytes<=limit.bytes,level+' texture limit exceeded ('+bytes+' bytes)');
    return {level,tris,primitives:calls,maps:textures.size,webpBytes:webp,rgba8MipBytes:bytes};
  });
}

const result=measure(doc);
console.table(result);
console.log('PASS static levels, triangles, primitives and estimated texture allocations.');
console.log('Review GLB',data.length,'bytes, all scenes and compatibility images. One primitive counts as one base pass draw.');
console.log('UNVERIFIED game draw calls, CPU time, app download, lazy loading, compression, release and device memory.');

if(flags['self-test']){
  const reject=(kind,change,pattern)=>{
    const broken=structuredClone(doc);
    change(broken);
    assert.throws(()=>measure(broken),pattern);
    console.log('Rejected',kind);
  };
  reject('missing level',g=>g.scenes.pop(),/Expected four levels/);
  function primitives(g,level){
    const out=[];
    function visit(id){
      const n=g.nodes[id];
      if(n.mesh!=null)out.push(g.meshes[n.mesh].primitives);
      n.children?.forEach(visit);
    }
    g.scenes.find(s=>s.extras.level===level).nodes.forEach(visit);
    return out;
  }
  reject('oversized far mesh',g=>{
    const largest=primitives(g,'ultra').flat().sort((a,b)=>g.accessors[b.indices].count-g.accessors[a.indices].count)[0];
    primitives(g,'far')[0][0]=largest;
  },/far triangle limit/);
  reject('extra far draw',g=>{
    const p=primitives(g,'far')[0],a=g.accessors[p[0].indices];
    // Split one indexed primitive in two without changing the triangle total.
    const width={5121:1,5123:2,5125:4}[a.componentType];
    const indices=g.accessors.push({...a,count:a.count-3,byteOffset:(a.byteOffset??0)+3*width})-1;
    a.count=3;p.push({...p[0],indices});
  },/far draw limit/);
  reject('Ultra maps on Retro',g=>{
    const pbr=l=>primitives(g,l).flat().map(p=>g.materials[p.material].pbrMetallicRoughness).find(m=>m.baseColorTexture);
    pbr('retro').baseColorTexture=pbr('ultra').baseColorTexture;
  },/retro texture limit/);
}

// node tools/chad/kit-check.mjs <viewer directory> <paired take directory> [--self-test]
// Catch a stale neutral rig, a fresh movie with an old viewer, or a missing track.
// Exports are deterministic. Compare actual accessor bytes, including skin weights.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const [viewer,take]=process.argv.slice(2);
const root=resolve('tests/out/chad');
const digest=data=>createHash('sha256').update(data).digest('hex');
function glb(name){
  const file=readFileSync(resolve(root,name));
  assert.equal(file.toString('ascii',0,4),'glTF');
  assert.equal(file.readUInt32LE(4),2);
  assert.equal(file.readUInt32LE(8),file.length);
  const end=20+file.readUInt32LE(12);
  const model=JSON.parse(file.subarray(20,end)),bin=file.subarray(end+8);
  const bytes=id=>{
    const a=model.accessors[id],v=model.bufferViews[a.bufferView];
    assert(!a.sparse&&v.buffer===0);
    assert(!v.byteStride||v.byteStride*a.count===v.byteLength);
    const start=v.byteOffset||0;
    return [a.componentType,a.count,a.type,a.byteOffset||0,v.byteLength,digest(bin.subarray(start,start+v.byteLength))];
  };
  assert.equal(model.scenes[0].extras.level,'ultra');
  const primitives=model.meshes.slice(0,4).flatMap(m=>m.primitives);
  const mesh=primitives.map(p=>Object.fromEntries(Object.entries({...p.attributes,indices:p.indices}).map(([k,id])=>[k,bytes(id)])));
  const bones=model.skins[0].joints.map(i=>model.nodes[i].name);
  const bind=bytes(model.skins[0].inverseBindMatrices);
  const maps=model.images.slice(0,2).map(im=>{
    if(im.uri)return digest(im.uri);
    const v=model.bufferViews[im.bufferView],start=v.byteOffset||0;
    return digest(bin.subarray(start,start+v.byteLength));
  });
  console.log(name,file.length,digest(file));
  return {mesh,bones,bind,maps,model};
}
function same(a,b){
  assert.equal(a.mesh.length,4);
  assert.equal(a.bones.length,26);
  assert.equal(a.maps.length,2);
  assert.deepEqual(a.mesh,b.mesh,'Different Ultra geometry');
  assert.deepEqual(a.bones,b.bones,'Different named joints');
  assert.deepEqual(a.bind,b.bind,'Different bind transforms');
  assert.deepEqual(a.maps,b.maps,'Different embedded images');
}
function tracks(b){
  const clip=b.model.animations[0];
  assert.equal(clip.channels.length,27,'Missing motion track');
  for(const {sampler} of clip.channels){
    const s=clip.samplers[sampler];
    assert.equal(b.model.accessors[s.input].count,721);
    assert.equal(b.model.accessors[s.output].count,721);
  }
}
const a=glb('chad.glb'),b=glb('Chad-motion.glb');
same(a,b);tracks(b);
const view=dir=>digest(readFileSync(resolve(dir,'index.html')));
const viewerId=view(viewer);
assert.equal(viewerId,view(take),'Portable studio differs from the recording source');
console.log('Same Ultra geometry, 26 joints, inverse bind transforms, 2 portrait images and 27 tracks with 721 keys each.');
console.log('Portable studio and recording page SHA-256',viewerId);
if(process.argv.includes('--self-test')){
  b.mesh[3].POSITION[5]='changed';
  assert.throws(()=>same(a,b),/Different Ultra geometry/);
  b.model.animations[0].channels.pop();
  assert.throws(()=>tracks(b),/Missing motion track/);
  console.log('Caught changed geometry and dropped track in memory.');
}

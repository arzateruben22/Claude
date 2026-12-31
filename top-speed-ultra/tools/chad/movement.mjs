// node tools/chad/movement.mjs
// Portable in-place animation for a DCC or a viewer. The separate neutral
// four-level GLB and the in-game asset budgets remain unchanged.
import {writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {AnimationClip,Texture,TextureLoader,QuaternionKeyframeTrack,VectorKeyframeTrack,MathUtils} from 'three';
import {buildModels,exportScenes} from './export.mjs';
const model=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export {realDriver} from './src/onfoot/chad/actor';
    export {castPerson} from './src/onfoot/cast';
  `},
  platform:'node',format:'esm',bundle:true,write:false,loader:{'.glb':'empty','.webp':'empty','.png':'empty','.jpg':'empty'},
  plugins:[{name:'shared-three',setup(b){
    b.onResolve({filter:/^three(\/.*)?$/},a=>({path:import.meta.resolve(a.path),external:true}));
  }}],
});
const {realDriver,castPerson}=await import('data:text/javascript;base64,'+Buffer.from(model.outputFiles[0].contents).toString('base64'));
const load=TextureLoader.prototype.load;
let actor;
try{
  TextureLoader.prototype.load=(_url,ready)=>{const t=new Texture();ready?.(t);return t};
  actor=realDriver({...castPerson('chad'),lod:0},'ultra');
}finally{TextureLoader.prototype.load=load}
const bones=actor.group.getObjectByName('Tailoring').skeleton.bones;
const times=[],rot=bones.map(()=>[]),position=[];
let time=0;
const ease=(t,d)=>MathUtils.smoothstep(time,t,t+d);
for(let tick=0;tick<=720;tick++){
  if(tick){
    time+=1/60;
    const speed=(1.3*ease(.35,.53)+1.4*ease(3.72,.71)+1.4*ease(6.67,.85))*(1-ease(9.78,1.16));
    actor.play(speed?'walk':'idle');
    actor.group.position.z+=speed/60;
    actor.update(1/60);
  }
  times.push(tick/60);
  position.push(...bones[0].position.toArray());
  for(const [i,bone] of bones.entries())rot[i].push(...bone.quaternion.toArray());
}
const tracks=bones.map((b,i)=>new QuaternionKeyframeTrack(b.name+'.quaternion',times,rot[i]));
tracks.push(new VectorKeyframeTrack(bones[0].name+'.position',times,position));
const clip=new AnimationClip('Chad • Walk, jog, sprint and settle',12,tracks);
assert(clip.validate());
actor.dispose();
const [ultra]=await buildModels(true);
const file=await exportScenes([ultra],[clip]);
const end=20+file.readUInt32LE(12),doc=JSON.parse(file.subarray(20,end)),bin=file.subarray(end+8);
assert.equal(doc.scenes.length,1);
assert.equal(doc.skins.length,1);
assert.equal(doc.animations.length,1);
assert.equal(doc.animations[0].channels.length,tracks.length);
const read=id=>{
  const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
  assert.equal(a.componentType,5126);
  assert.equal(a.count,721);
  const n={SCALAR:1,VEC3:3,VEC4:4}[a.type];
  assert(n&&!v.byteStride);
  return new Float32Array(bin.buffer,bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),n*a.count);
};
const expected=new Map(tracks.map(t=>[t.name,t]));
for(const {target,sampler} of doc.animations[0].channels){
  const node=doc.nodes[target.node],s=doc.animations[0].samplers[sampler];
  assert(!node.matrix&&doc.skins[0].joints.includes(target.node));
  const key=node.name+(target.path==='rotation'?'.quaternion':'.position');
  const track=expected.get(key);
  assert(track);
  assert.deepEqual(read(s.input),track.times);
  assert.deepEqual(read(s.output),track.values);
  expected.delete(key);
}
assert.equal(expected.size,0);
assert(file.length<5000000);
const out='tests/out/chad/Chad-motion.glb';
mkdirSync('tests/out/chad',{recursive:true});
writeFileSync(out,file);
console.log(out,file.length,'bytes. Ultra only. 12 s at 60 Hz, 721 keys on',tracks.length,'tracks, every serialized transform matched.');
console.log('Body joints and in-place translation only. Play the studio for facial, middle knuckle, coat and hair corrections.');

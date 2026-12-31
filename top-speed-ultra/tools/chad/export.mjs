// node tools/chad/export.mjs [--body]   (from top-speed-ultra)
// Review asset only. All four scenes and the fallback images travel together.
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {basename,resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {Scene,Texture,TextureLoader,ClampToEdgeWrapping} from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';

const levels=['ultra','retro','mid','far'];
const imageFiles=new WeakMap();

// Use the same Three module as GLTFExporter. Let the real builder choose which
// maps and materials belong on each level. No DOM, temporary files or GPU.
export async function buildModels(body){
  const file=body?'body':'head';
  const bundle=await build({entryPoints:['src/onfoot/chad/'+file+'.ts'],bundle:true,write:false,
    format:'esm',platform:'node',plugins:[{name:'local-resources',setup(b){
      b.onResolve({filter:/^three$/},()=>({path:import.meta.resolve('three'),external:true}));
      b.onResolve({filter:/\.webp\?inline$/},a=>({path:resolve(a.resolveDir,a.path.split('?')[0]),namespace:'webp'}));
      b.onLoad({filter:/.*/,namespace:'webp'},a=>({contents:'export default '+JSON.stringify(a.path)}));
    }}]});
  const {chadHead,chadBody}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const load=TextureLoader.prototype.load;
  try{
    TextureLoader.prototype.load=function(file,ready){
      const texture=new Texture();
      imageFiles.set(texture,file);
      ready?.(texture);
      return texture;
    };
    return levels.map(level=>{
      const scene=new Scene();
      scene.name=(body?'Chad':'Chad head study')+' / '+level;
      scene.userData={level,scope:body?'Full figure':'Head only. No body or rig.'};
      scene.add(body?chadBody(level):chadHead(level));
      scene.updateMatrixWorld(true);
      return scene;
    });
  }finally{TextureLoader.prototype.load=load}
}

// Three preserves node transforms, vertex colors, morphs, skin attributes and
// inverse bind matrices. Detach only file-backed textures during this export.
// Each call owns its scenes. Do not reuse the mutated objects for rendering.
function prepare(scenes){
  const bindings=new Map(),files=new Map(),prepared=new Map();
  function texture(map){
    const file=imageFiles.get(map);
    assert(file?.endsWith('.webp'),'Expected a local WebP texture');
    assert(map.channel===0 && map.wrapS===ClampToEdgeWrapping && map.wrapT===ClampToEdgeWrapping);
    if(!files.has(file))files.set(file,files.size);
    return {index:files.get(file)};
  }
  for(const scene of scenes)scene.traverse(obj=>{
    if(!obj.isMesh)return;
    if(obj.isSkinnedMesh){
      const index=obj.geometry.getAttribute('skinIndex'),weight=obj.geometry.getAttribute('skinWeight');
      // glTF reserves joint 0 for unused slots. Zero weights keep the same pose.
      for(let i=0;i<weight.count;i++)for(let k=0;k<4;k++)
        if(weight.getComponent(i,k)===0)index.setComponent(i,k,0);
    }
    const materials=Array.isArray(obj.material)?obj.material:[obj.material];
    const maps=materials.flatMap(m=>[m.map,m.roughnessMap,m.bumpMap]).filter(Boolean);
    // GLTFLoader treats the top left as (0,0). Flip V once instead of
    // decoding, inverting and re-encoding the source atlases.
    if(maps.length){
      const flip=maps[0].flipY,geo=obj.geometry;
      assert(maps.every(m=>m.flipY===flip),'Split geometry with mixed UV origins');
      if(prepared.has(geo))assert.equal(prepared.get(geo),flip);
      else if(flip){
        const uv=geo.getAttribute('uv');
        for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
      }
      prepared.set(geo,flip);
    }
    for(const mat of materials){
      if(bindings.has(mat))continue;
      assert(mat.isMeshStandardMaterial && !mat.metalnessMap && !mat.normalMap,'Unsupported material layout');
      if(!mat.name)mat.name=scene.userData.level+' / '+obj.name;
      const pbr={};
      if(mat.map)pbr.baseColorTexture=texture(mat.map);
      if(mat.roughnessMap){
        // Packed surface G is roughness. Factor 0 disables metallic B.
        assert.equal(mat.metalness,0);
        pbr.metallicRoughnessTexture=texture(mat.roughnessMap);
      }
      if(mat.bumpMap){
        assert.equal(mat.bumpMap,mat.roughnessMap);
        mat.userData.relief={channel:'R',scale:mat.bumpScale,note:'Runtime height effect is not part of core glTF.'};
      }else mat.bumpScale=1;
      bindings.set(mat,pbr);
    }
  });
  // A single face atlas can be shared between multiple meshes.
  for(const mat of bindings.keys())mat.map=mat.roughnessMap=mat.bumpMap=null;
  return {bindings,files:[...files.keys()]};
}

async function serialize(scenes,bindings,animations){
  const exporter=new GLTFExporter();
  exporter.register(()=>({writeMaterial(mat,def){
    const pbr=bindings.get(mat);
    Object.assign(def.pbrMetallicRoughness,pbr);
    // Three supports the optional bump extension. Core viewers retain the
    // packed texture for roughness and ignore the red-channel relief.
    if(mat.userData.relief){
      const ext=def.extensions.EXT_materials_bump;
      assert.equal(ext.bumpFactor,mat.bumpScale);
      ext.bumpTexture={index:pbr.metallicRoughnessTexture.index};
    }
  }}));
  // Only the final geometry Blob passes through FileReader in this path.
  const old=globalThis.FileReader;
  globalThis.FileReader=class {
    async readAsDataURL(blob){
      this.result='data:application/octet-stream;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');
      this.onloadend();
    }
  };
  try{return await exporter.parseAsync(scenes,{animations,binary:false})}
  finally{if(old)globalThis.FileReader=old;else delete globalThis.FileReader}
}

const pad=(n,fill=0)=>Buffer.alloc((4-n%4)%4,fill);
const words=(...numbers)=>{
  const data=Buffer.alloc(numbers.length*4);
  numbers.forEach((n,i)=>data.writeUInt32LE(n,i*4));
  return data;
};
function pack(json,files){
  assert.equal(json.buffers.length,1);
  const buffer=json.buffers[0];
  const mesh=Buffer.from(buffer.uri.split(',')[1],'base64');
  assert.equal(mesh.length,buffer.byteLength);
  delete buffer.uri;
  const parts=[mesh,pad(mesh.length)];
  let length=mesh.length+parts[1].length;
  assert(!json.images&&!json.textures&&!json.samplers);
  json.samplers=[{wrapS:33071,wrapT:33071,magFilter:9729,minFilter:9987}];
  json.images=[];
  json.textures=[];
  json.extensionsUsed=[...new Set([...(json.extensionsUsed??[]),'EXT_texture_webp'])];
  function image(name,mimeType,data){
    const bufferView=json.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.length})-1;
    const align=pad(data.length);
    parts.push(data,align);
    length+=data.length+align.length;
    return json.images.push({name,mimeType,bufferView})-1;
  }
  for(const file of files){
    const name=basename(file,'.webp'),source=readFileSync(file);
    // A core glTF reader can use JPEG. Extension-aware readers receive
    // the exact WebP bytes used by the game, including packed roughness.
    const jpeg=execFileSync('magick',['-limit','thread','1',file,'-strip','-sampling-factor','4:2:0','-quality','75','jpeg:-'],
      {stdio:['ignore','pipe','pipe'],maxBuffer:16*1024*1024});
    const fallback=image(name+' fallback','image/jpeg',jpeg);
    const original=image(name,'image/webp',source);
    json.textures.push({name,sampler:0,source:fallback,extensions:{EXT_texture_webp:{source:original}}});
  }
  buffer.byteLength=length;
  const text=Buffer.from(JSON.stringify(json)),spaces=pad(text.length,32);
  const size=text.length+spaces.length;
  return Buffer.concat([words(0x46546c67,2,28+size+length,size,0x4e4f534a),text,spaces,words(length,0x004e4942),...parts]);
}

export async function exportScenes(scenes,animations=[]){
  const {bindings,files}=prepare(scenes);
  const json=await serialize(scenes,bindings,animations);
  return pack(json,files);
}

// Check the serialized file independently of Three's in-memory scene graph.
// This is a local sanity check, not a substitute for Khronos glTF Validator.
function check(glb,scenes){
  const u=i=>glb.readUInt32LE(i);
  assert.equal(u(0),0x46546c67);assert.equal(u(4),2);assert.equal(u(8),glb.length);
  assert.equal(u(16),0x4e4f534a);
  const end=20+u(12),doc=JSON.parse(glb.subarray(20,end)),bin=glb.subarray(end+8);
  assert.equal(u(end+4),0x004e4942);assert.equal(u(end),bin.length);
  assert.deepEqual(doc.buffers,[{byteLength:bin.length}]);
  assert.equal(doc.scene,0);
  assert.deepEqual(doc.scenes.map(s=>s.name),scenes.map(s=>s.name));
  function view(index){
    const v=doc.bufferViews[index],start=v.byteOffset??0;
    assert(v.buffer===0&&start%4===0&&start+v.byteLength<=bin.length);
    return bin.subarray(start,start+v.byteLength);
  }
  function values(index){
    const a=doc.accessors[index],v=view(a.bufferView),size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
    const ArrayType={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    const bytes=ArrayType.BYTES_PER_ELEMENT,width=bytes*size;
    const stride=doc.bufferViews[a.bufferView].byteStride??width;
    const offset=a.byteOffset??0,count=a.count*size;
    assert(stride>=width && offset+(a.count-1)*stride+width<=v.length);
    if(stride===width)return new ArrayType(v.buffer,v.byteOffset+offset,count);
    const result=new ArrayType(count);
    for(let i=0;i<a.count;i++)result.set(new ArrayType(v.buffer,v.byteOffset+offset+i*stride,size),i*size);
    return result;
  }
  let sourceBytes=0,fallbackBytes=0;
  for(const tex of doc.textures){
    const orig=doc.images[tex.extensions.EXT_texture_webp.source],jpg=doc.images[tex.source];
    assert.equal(jpg.mimeType,'image/jpeg');assert.equal(view(jpg.bufferView).readUInt16BE(),0xffd8);
    assert.equal(orig.mimeType,'image/webp');
    assert(view(orig.bufferView).equals(readFileSync('public/od-chad/'+orig.name+'.webp')));
    sourceBytes+=view(orig.bufferView).length;
    fallbackBytes+=view(jpg.bufferView).length;
  }
  if(sourceBytes)console.log('Source WebPs',sourceBytes,'bytes, review JPEGs',fallbackBytes,'bytes. App download not measured here.');
  function checkSkin(node,attrs,count){
    const skin=doc.skins[node.skin];
    assert(Number.isInteger(skin.skeleton) && doc.nodes[skin.skeleton]);
    assert(skin.joints.every(i=>Number.isInteger(i)&&doc.nodes[i]));
    const joints=values(attrs.JOINTS_0),weights=values(attrs.WEIGHTS_0),bind=values(skin.inverseBindMatrices);
    assert.equal(bind.length,16*skin.joints.length);
    assert(bind.every(Number.isFinite));
    assert.equal(joints.length,count*4);
    assert.equal(weights.length,count*4);
    assert(joints.every(i=>i<skin.joints.length));
    const scale=doc.accessors[attrs.WEIGHTS_0].normalized?2**(8*weights.BYTES_PER_ELEMENT)-1:1;
    assert(weights.every((w,i)=>w>=0&&w<=scale&&(w!==0||joints[i]===0)));
    for(let i=0;i<weights.length;i+=4){
      const sum=weights[i]+weights[i+1]+weights[i+2]+weights[i+3];
      assert(Math.abs(sum/scale-1)<.0001,'Invalid skin weight at vertex '+i/4);
    }
  }
  for(const [idx,scene] of scenes.entries()){
    let triangles=0,draws=0,skinned=0;
    function visit(id,original){
      const node=doc.nodes[id],children=original.children.filter(o=>o.visible);
      assert.equal(node.children?.length??0,children.length);
      for(const [i,child] of children.entries())visit(node.children[i],child);
      if(node.mesh==null)return;
      assert(original.isMesh);
      const source=original.geometry;
      const primitives=doc.meshes[node.mesh].primitives;
      for(const [group,p] of primitives.entries()){
        const {POSITION,NORMAL,TEXCOORD_0,COLOR_0}=p.attributes;
        const n=values(NORMAL),pos=values(POSITION);
        const index=p.indices!=null?values(p.indices):null;
        const count=index?.length??pos.length/3;
        assert(count%3===0&&(!index||index.every(i=>i<pos.length/3)));
        assert(pos.every(Number.isFinite));
        if(COLOR_0!=null)assert(values(COLOR_0).every(Number.isFinite));
        if(TEXCOORD_0!=null){
          const uv=values(TEXCOORD_0);
          assert(uv.every(Number.isFinite));
          assert.deepEqual(uv,source.getAttribute('uv').array);
        }
        if(original.isSkinnedMesh){
          checkSkin(node,p.attributes,pos.length/3);
          skinned++;
        }
        assert.equal(pos.length,n.length);
        const srcNormal=source.getAttribute('normal').array;
        let fixed=0;
        for(let i=0;i<n.length;i+=3)
          if(Math.abs(Math.hypot(srcNormal[i],srcNormal[i+1],srcNormal[i+2])-1)>.0005)fixed++;
        if(fixed)console.warn(scene.name,node.name,fixed,'source normals normalized by Three');
        for(let i=0;i<n.length;i+=3)assert(Math.abs(Math.hypot(n[i],n[i+1],n[i+2])-1)<.0005);
        assert.deepEqual(pos,source.getAttribute('position').array);
        if(source.index){
          const range=primitives.length>1?source.groups[group]:null;
          const expected=range?source.index.array.subarray(range.start,range.start+range.count):source.index.array;
          assert.deepEqual(index,expected);
        }
        const m=doc.materials[p.material].pbrMetallicRoughness;
        if(node.name==='Portrait'){
          const suffix=idx===0?'':'-lite';
          assert.equal(doc.textures[m.baseColorTexture.index].name,'portrait'+suffix);
          assert.equal(doc.textures[m.metallicRoughnessTexture.index].name,'surface'+suffix);
          assert.equal(m.metallicFactor,0);
        }
        triangles+=count/3;
        draws++;
      }
    }
    assert.equal(doc.scenes[idx].nodes.length,scene.children.length);
    doc.scenes[idx].nodes.forEach((id,i)=>visit(id,scene.children[i]));
    assert(triangles>0&&draws>0);
    console.log(scene.name,triangles,'triangles,',draws,draws===1?'primitive,':'primitives,',skinned,'skinned');
  }
}

if(resolve(process.argv[1]??'')===fileURLToPath(import.meta.url)){
  const {values:{body}}=parseArgs({options:{body:{type:'boolean',default:false}}});
  const scenes=await buildModels(body);
  const glb=await exportScenes(scenes);
  check(glb,scenes);
  mkdirSync('tests/out/chad',{recursive:true});
  const out=body?'tests/out/chad/chad.glb':'tests/out/chad/head-study.glb';
  writeFileSync(out,glb);
  console.log(out,glb.length,'bytes including all scenes and JPEG fallback maps.',body?'Full figure.':'Head study only.');
}

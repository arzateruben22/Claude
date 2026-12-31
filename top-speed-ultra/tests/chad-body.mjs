// node tests/chad-body.mjs                 inspect all four real bind meshes
// node tests/chad-body.mjs --self-test     inject faults in memory and check detection
// Optional ImageMagick CLI reads the two baked portrait maps. No browser or files written.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {build} from 'esbuild';
import {Box3,BufferGeometry,Float32BufferAttribute,Texture,TextureLoader,Vector3} from 'three';

const self=process.argv.includes('--self-test');
const pack=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export {chadBody} from './src/onfoot/chad/body';
    export {Surface} from './src/onfoot/chad/mesh';
    export {partAt} from './src/onfoot/chad/sculpt';`},
  platform:'node',format:'esm',bundle:true,write:false,
  plugins:[{name:'local-model',setup(b){
    b.onResolve({filter:/^three$/},()=>({path:import.meta.resolve('three'),external:true}));
    b.onResolve({filter:/\.webp\?inline$/},a=>({path:resolve(a.resolveDir,a.path.split('?')[0]),namespace:'map'}));
    b.onLoad({filter:/.*/,namespace:'map'},a=>({contents:'export default '+JSON.stringify(a.path)}));
  }}]
});
const {chadBody,Surface,partAt}=await import('data:text/javascript;base64,'+Buffer.from(pack.outputFiles[0].contents).toString('base64'));

// Keep a copy of each source range table because mergeGeometries discards it
// when the distant figure combines its torso and head for a single draw.
function model(level){
  const source=new Map(),finish=Surface.prototype.finish,load=TextureLoader.prototype.load;
  try {
    TextureLoader.prototype.load=function(file,ready){
      const t=new Texture();t.name=file;ready?.(t);return t;
    };
    Surface.prototype.finish=function(name,material){
      const obj=finish.call(this,name,material);
      source.set(name,obj.geometry);
      return obj;
    };
    const actor=chadBody(level);
    actor.updateMatrixWorld(true);
    const meshes=[];
    actor.traverse(m=>{
      if(!m.isMesh)return;
      const geo=m.geometry;
      let ranges=geo.userData.ranges;
      if(!ranges?.length && level==='far'){
        const a=source.get('Suit'),b=source.get('Portrait'),n=a.attributes.position.count;
        assert.equal(n+b.attributes.position.count,geo.attributes.position.count,'Unexpected distant mesh order');
        ranges=[...a.userData.ranges,...b.userData.ranges.map(r=>({...r,start:r.start+n,end:r.end+n}))];
      }
      const tags=new Array(geo.attributes.position.count).fill(m.name);
      for(const {part,start,end} of ranges||[])tags.fill(part,start,end);
      // Surface.cap adds one untagged centre. Inherit its actual rim's
      // component only when both adjacent vertices agree on that part.
      const idx=geo.index.array;
      for(let i=0;i<idx.length;i+=3){
        const [a,b,c]=[idx[i],idx[i+1],idx[i+2]];
        if(tags[a]===m.name&&tags[b]===tags[c])tags[a]=tags[b];
      }
      meshes.push({m,geo,tags});
    });
    assert(meshes.length);
    return {actor,meshes};
  } finally {Surface.prototype.finish=finish;TextureLoader.prototype.load=load}
}

const mm=n=>+(n*1000).toFixed(2);
const ok=(a,min,max)=>a>=min&&a<=max;
const side=s=>s==='L'?1:-1;
const stud=/ear[ \-_]?(ring|stud|jewel)|stud|pierc/i;
const levels=['ultra','retro','mid','far'];
const imageCache=new Map();
function pixels(file){
  if(!imageCache.has(file)){
    const p=spawnSync('magick',['-limit','thread','1',file,'-resize','1024x512!','-depth','8','rgb:-'],{maxBuffer:2**22});
    if(p.error?.code==='ENOENT')imageCache.set(file,null);
    else {
      assert.ifError(p.error);
      assert.equal(p.status,0,p.stderr?.toString());
      assert.equal(p.stdout.length,1024*512*3);
      imageCache.set(file,p.stdout);
    }
  }
  return imageCache.get(file);
}

// The scalp uses longitude and skull height as UV, with the skin part
// curving from +X at the front toward the crown. Sample the actual bound map.
function part(meshes,curve=partAt){
  const {m,geo,tags}=meshes.find(o=>o.tags.includes('skin'));
  const {uv,position}=geo.attributes, tex=pixels(m.material.map.name);
  const x=[],contrast=[];
  for(const z of [.12,.24,.34,.44,.54,.64,.73]){
    const a=curve(z),h=226-50*(a*a+z*z);
    const u=.5+Math.atan2(a,z)/(2*Math.PI),v=h/226;
    let d=Infinity,index=-1;
    for(let i=0;i<tags.length;i++)if(tags[i]==='skin'){
      const gap=(uv.getX(i)-u)**2+(uv.getY(i)-v)**2;
      if(gap<d){d=gap;index=i}
    }
    assert(index>=0);
    x.push(mm(position.getX(index)));
    if(tex){
      const red=(off)=>{
        const b=a+off,Y=Math.floor(50*(b*b+z*z)/226*512);
        const X=Math.floor((.5+Math.atan2(b,z)/(2*Math.PI))*1024);
        return tex[3*(Y*1024+X)];
      };
      contrast.push(red(0)-(red(-.055)+red(.055))/2);
    }
  }
  return {leftPartMm:x,brightSamples:tex?contrast.filter(v=>v>20).length:null};
}

function anatomy({actor,meshes}){
  const watch=new Box3(), hands={L:new Box3(),R:new Box3()}, body=new Box3(), skin=new Box3();
  const named=new Set(),lobeExtra=new Set(),v=new Vector3();
  actor.traverse(o=>{if(stud.test(o.name))named.add(o.name)});
  const joints=Object.fromEntries(['armL','armR','handL','handR','thighL','thighR','shinL','shinR'].map(name=>
    [name,actor.getObjectByName(name).getWorldPosition(new Vector3())]));
  for(const {m,geo,tags} of meshes){
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      body.expandByPoint(v);
      const t=tags[i];
      if(t==='skin')skin.expandByPoint(v);
      if(/^watch/.test(t))watch.expandByPoint(v);
      if(/^hand[LR]/.test(t))hands[t[4]].expandByPoint(v);
      if(stud.test(t))named.add(t);
      // The earlobes are the only permitted geometry outboard of the jaw
      // here, apart from the ear itself and the adjacent cheek and beard.
      if(ok(Math.abs(v.x),.073,.1)&&ok(v.y,1.698,1.716)&&ok(v.z,.002,.032)
        && !['skin','pinna','lobe','fold','helix','concha','whiskers','tragus'].includes(t))lobeExtra.add(t);
    }
  }
  const H=body.max.y-body.min.y;
  return {
    heightMm:mm(H),soleMm:mm(body.min.y),heads:+(H/(skin.max.y-skin.min.y)).toFixed(3),
    shoulderSpanMm:mm(joints.armL.x-joints.armR.x),watchX:[mm(watch.min.x),mm(watch.max.x)],
    watchCentreMm:watch.isEmpty()?null:mm(watch.getCenter(new Vector3()).distanceTo(joints.handL)),
    fingers:['L','R'].map(s=>({
      side:s,reachMm:mm(joints['hand'+s].y-hands[s].min.y),
      thighFraction:+((joints['thigh'+s].y-hands[s].min.y)/(joints['thigh'+s].y-joints['shin'+s].y)).toFixed(3),
      innerXmm:mm(s==='L'?hands[s].min.x:-hands[s].max.x),wristXmm:mm(side(s)*joints['hand'+s].x)
    })),
    studs:[...named],unexpectedAtEar:[...lobeExtra],...part(meshes)
  };
}
function dimensions(a){
  assert(ok(a.heightMm,1874,1886) && Math.abs(a.soleMm)<2,'Height or floor contact');
  assert(ok(a.heads,7.5,8),'Head proportion');
  assert(ok(a.shoulderSpanMm,385,525),'Shoulder spacing');
  for(const f of a.fingers){
    assert(f.innerXmm>150 && f.wristXmm>185 && ok(f.reachMm,160,221) && ok(f.thighFraction,.35,.7),'Hand or fingertip position');
  }
  assert(a.watchX[0]>0 && a.watchCentreMm!==null && a.watchCentreMm<32,'Left watch');
  assert(!a.studs.length&&!a.unexpectedAtEar.length,'Ear accessory');
  assert(a.leftPartMm.every(v=>v>0),'Hair part must be on his left');
  if(a.brightSamples!==null)assert(a.brightSamples>=5,'Baked part missing');
}

function increment(obj,key){obj[key]=(obj[key]||0)+1}
// Position-weld across UV cuts within one draw at one micrometre precision.
// Count all exposed edges, including decorative strips. Opposing smooth
// normals are flagged separately from unambiguous adjacency winding errors.
function topology(geo,tags){
  const p=geo.attributes.position,n=geo.attributes.normal,idx=geo.index;
  assert(idx&&idx.count%3===0&&p.count===n.count);
  const owner=Int32Array.from({length:idx.count/3},(_,i)=>i),vol=new Float64Array(owner.length);
  function root(i){
    while(owner[i]!==i){owner[i]=owner[owner[i]];i=owner[i]}
    return i;
  }
  const canonical=[],ids=new Map(),edges=new Map(),labels=new Set();
  const t={triangles:idx.count/3,invalidPositions:0,invalidNormals:0,degenerate:0,
    boundary:0,nonManifold:0,sameDirection:0,windingFaces:0,opposedNormals:0,invertedIslands:0,invertedFaces:0,
    byPart:{boundary:{},sameDirection:{},opposedNormals:{},invertedFaces:{}}};
  for(let i=0;i<p.count;i++){
    const position=[p.getX(i),p.getY(i),p.getZ(i)];
    if(!position.every(Number.isFinite))t.invalidPositions++;
    if(!ok(Math.hypot(n.getX(i),n.getY(i),n.getZ(i)),.999,1.001))t.invalidNormals++;
    const key=position.map(x=>Math.round(x*1e6)).join(',');
    if(!ids.has(key))ids.set(key,ids.size);
    canonical.push(ids.get(key));
  }
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),face=new Vector3(),dir=new Vector3();
  for(let k=0;k<idx.count;k+=3){
    const index=[idx.getX(k),idx.getX(k+1),idx.getX(k+2)],tag=tags[index[0]];
    assert(index.every(v=>Number.isInteger(v)&&v>=0&&v<p.count),'Vertex index');
    a.fromBufferAttribute(p,index[0]); b.fromBufferAttribute(p,index[1]); c.fromBufferAttribute(p,index[2]);
    face.crossVectors(b.sub(a),c.sub(a));
    vol[k/3]=a.dot(face)/6;
    if(face.lengthSq()<1e-24)t.degenerate++;
    else {
      face.normalize();
      const dots=index.map(i=>face.dot(dir.fromBufferAttribute(n,i)));
      if(dots.every(x=>x<0)){t.opposedNormals++;increment(t.byPart.opposedNormals,tag)}
    }
    for(let i=0;i<3;i++){
      const u=canonical[index[i]],v=canonical[index[(i+1)%3]];
      const key=Math.min(u,v)*p.count+Math.max(u,v);
      const hit=edges.get(key);
      if(hit){owner[root(k/3)]=root(hit.first/3);hit.count++;hit.sum+=Math.sign(u-v);hit.other=k}
      else edges.set(key,{count:1,sum:Math.sign(u-v),first:k,tag});
    }
  }
  const open=new Set();
  for(const {count,sum,first,other,tag} of edges.values()){
    if(count!==2||sum!==0)open.add(root(first/3));
    if(count===1){t.boundary++;increment(t.byPart.boundary,tag)}
    else if(count>2)t.nonManifold++;
    else if(sum!==0){t.sameDirection++;labels.add(first);labels.add(other);increment(t.byPart.sameDirection,tag)}
  }
  // A consistently reversed shell passes the local edge test. Its signed
  // volume is only meaningful on closed, consistently oriented islands.
  t.windingFaces=labels.size;
  const islands=new Map();
  for(let i=0;i<owner.length;i++){
    const island=root(i);
    if(!open.has(island))islands.set(island,(islands.get(island)||0)+vol[i]);
  }
  for(const volume of islands.values())if(volume< -1e-15)t.invertedIslands++;
  for(let i=0;i<owner.length;i++)if(islands.get(root(i))< -1e-15){
    t.invertedFaces++;increment(t.byPart.invertedFaces,tags[idx.getX(i*3)]);
  }
  return t;
}

function geometry(t){
  assert.equal(t.invalidPositions,0,'Invalid position');
  assert.equal(t.invalidNormals,0,'Invalid normal');
  assert.equal(t.degenerate,0,'Degenerate face');
  assert.equal(t.sameDirection,0,'Inconsistent winding');
  assert.equal(t.nonManifold,0,'Nonmanifold edge');
  assert.equal(t.opposedNormals,0,'Reversed face normal');
  assert.equal(t.invertedIslands,0,'Inside-out shell');
  assert.equal(t.boundary,0,'Exposed edges, watertightness not established');
}

function inject(){
  const data=model('ultra'),a=anatomy(data);
  dimensions(a);
  let count=0;
  function rejects(fn,reason){assert.throws(fn,reason);count++}
  rejects(()=>dimensions({...a,heightMm:1520}),/Height/);
  rejects(()=>dimensions({...a,heads:6.9}),/Head/);
  rejects(()=>dimensions({...a,watchX:[-300,-240]}),/watch/);
  rejects(()=>dimensions({...a,studs:['stud']}),/Ear/);
  rejects(()=>dimensions({...a,...part(data.meshes,z=>-partAt(z))}),/Hair part/);
  rejects(()=>dimensions({...a,brightSamples:0}),/Baked part/);
  const f=new BufferGeometry();
  f.setAttribute('position',new Float32BufferAttribute([1,1,1,1,-1,-1,-1,1,-1,-1,-1,1],3));
  const index=[0,1,2,0,3,1,0,2,3,1,3,2];
  const check=()=>geometry(topology(f,['probe','probe','probe','probe']));
  f.setIndex(index);f.computeVertexNormals();check();
  f.setIndex(index.slice(3));rejects(check,/Exposed/);
  f.setIndex([1,0,...index.slice(2)]);rejects(check,/winding/);
  f.setIndex([...index,0,1,2]);rejects(check,/Nonmanifold/);
  f.setIndex([0,0,1,...index.slice(3)]);rejects(check,/Degenerate/);
  f.setIndex(index.slice().reverse());f.computeVertexNormals();rejects(check,/Inside-out/);
  f.setIndex(index);f.computeVertexNormals();
  for(let i=0;i<f.attributes.normal.array.length;i++)f.attributes.normal.array[i]*=-1;
  rejects(check,/Reversed/);
  f.attributes.normal.setX(0,NaN);rejects(check,/Invalid normal/);
  f.attributes.position.setY(2,Infinity);rejects(check,/Invalid position/);
  console.log('SELF-TEST',count,'deliberate faults detected. This does not certify the body.');
}

if(self)inject();
else {
  let failures=0;
  for(const level of levels){
    const rig=model(level),a=anatomy(rig);
    console.log(level,JSON.stringify(a));
    try{dimensions(a)}catch(e){console.error(level,e.message);failures++}
    for(const {m,geo,tags} of rig.meshes){
      const t=topology(geo,tags);
      console.log(level,m.name,JSON.stringify(t));
      try{geometry(t)}catch(e){console.error(level,m.name,e.message);failures++}
    }
  }
  console.log('Boundary counts include open trims and hair cards. A boundary alone does not prove a visible gap.');
  console.log('Signed adjacency examines local winding. The ear check covers named fittings and nearby geometry, excluding texture-only paint.');
  if(failures){console.error('FAIL',failures,'body or mesh checks');process.exitCode=1}
  else console.log('PASS measured proportions and bind geometry');
}

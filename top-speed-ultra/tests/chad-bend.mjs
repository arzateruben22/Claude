// GOMAXPROCS=1 nice -n 8 node tests/chad-bend.mjs [--self-test] [--trace]
// Run in top-speed-ultra. No build, browser, texture reads or files written.
// Ultra, original suit, full-size driver. Tracking the deformed cloth itself
// catches failures which a check of the skeleton alone would miss.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {TextureLoader,Texture,Vector3,Matrix4,Triangle,Box3} from 'three';

const inject=process.argv.includes('--self-test'),trace=process.argv.includes('--trace');
const pack=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export {realDriver} from './src/onfoot/chad/actor';
    export {castPerson} from './src/onfoot/cast';
    export {ClipLayer} from './src/onfoot/engine/sim/clips';
  `},
  platform:'node',format:'esm',bundle:true,write:false,loader:{'.glb':'empty','.webp':'empty','.png':'empty','.jpg':'empty'},
  plugins:[{name:'shared-three',setup(b){
    b.onResolve({filter:/^three(\/.*)?$/},a=>({path:import.meta.resolve(a.path),external:true}));
  }}],
});
const {realDriver,castPerson,ClipLayer}=await import('data:text/javascript;base64,'+Buffer.from(pack.outputFiles[0].contents).toString('base64'));
const read=TextureLoader.prototype.load;
let actor;
try{
  TextureLoader.prototype.load=function(src,ready){const t=new Texture();t.name=src;ready?.(t);return t};
  actor=realDriver({...castPerson('chad'),lod:0},'ultra');
}finally{TextureLoader.prototype.load=read}
const root=actor.group,body=root.getObjectByName('Tailoring');
assert(body?.isSkinnedMesh&&root.userData.realChad,'The candidate full driver must load');
const geometry=body.geometry,{position}=geometry.attributes,indices=geometry.index.array;
const ranges=geometry.userData.ranges;
const initial=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i));
const current=initial.map(p=>p.clone());
const get=name=>{
  const r=ranges.find(v=>v.part===name);
  assert(r,'Missing '+name);
  return Array.from({length:r.end-r.start},(_,i)=>r.start+i);
};
const needed=new Set();
const use=ids=>{for(const i of ids)needed.add(i);return ids};
const sk=body.skeleton;
const rest=sk.bones.map((b,i)=>new Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert()));
const lengths=sk.bones.map((b,i)=>b.parent?.isBone?rest[i].distanceTo(rest[sk.bones.indexOf(b.parent)]):0);

const bone=name=>{const b=sk.getBoneByName(name);assert(b,'Missing '+name);return b};
const center=name=>new Vector3().setFromMatrixPosition(bone(name).matrixWorld);
function toBind(name){
  const b=bone(name),i=sk.bones.indexOf(b);
  return new Matrix4().multiplyMatrices(b.matrixWorld,sk.boneInverses[i]).invert();
}
function sample(){
  root.updateMatrixWorld(true);
  sk.update();
  for(const i of needed){
    const p=body.getVertexPosition(i,current[i]).applyMatrix4(body.matrixWorld);
    assert(Number.isFinite(p.x+p.y+p.z),'Non-finite skinned vertex '+i);
  }
}
const mm=n=>+(n*1000).toFixed(2);
const degrees=n=>+(n*180/Math.PI).toFixed(1);
const side=['L','R'];
const v=new Vector3(),w=new Vector3(),normal=new Vector3();
// Each actual closed cross section has a duplicate UV seam point. Locate
// that point on the mesh, not by guessing its tessellation or using a rig radius.
function loops(part){
  const ids=get(part),n=ids.findIndex((i,j)=>j>1&&initial[i].distanceToSquared(initial[ids[0]])<1e-15);
  assert(n>=6&&ids.length%(n+1)===0,'Expected closed loops on '+part);
  const rings=[];
  for(let j=0;j<ids.length;j+=n+1)rings.push(ids.slice(j,j+n));
  return rings;
}
function crossSection(ring,pts){
  const origin=pts[ring[0]],N=ring.length;
  normal.set(0,0,0);
  let diameter=Infinity;
  for(let i=0;i<N;i++){
    const a=pts[ring[i]],b=pts[ring[(i+1)%N]];
    normal.add(v.subVectors(a,origin).cross(w.subVectors(b,origin)));
    diameter=Math.min(diameter,a.distanceTo(pts[ring[(i+(N>>1))%N]]));
  }
  return {area:.5*normal.length(),diameter};
}
const sections=[],soles={},wrists=[];
for(const d of side){
  for(const [part,label,y] of [['sleeve','shoulder',1.49],['sleeve','elbow',1.19],['cuff','wrist',.924],
    ['trouser','hip',.94],['trouser','knee',.519],['trouser','ankle',.12]]){
    const gap=r=>Math.abs(initial[r[0]].y-y);
    const ring=use(loops(part+d).sort((a,b)=>gap(a)-gap(b))[0]);
    const rest=crossSection(ring,initial);
    assert(rest.area>1e-4&&rest.diameter>.03,label+' rest shape');
    sections.push({label:label+d,ring,rest});
  }
  soles[d]=use(get('shoe'+d).filter(i=>initial[i].y<.004));
  assert(soles[d].length>=12);
  const skin=use(get('hand'+d).filter(i=>initial[i].y>.916));
  const cuff=loops('cuff'+d).map(use);
  wrists.push({d,skin,cuff});
}
function shape(points){
  let ratio=Infinity,at='';
  for(const {label,ring,rest} of sections){
    const r=crossSection(ring,points);
    for(const k of ['area','diameter']){
      const value=r[k]/rest[k];
      if(value<ratio){ratio=value;at=label+' '+k}
    }
  }
  return {ratio,at};
}
// A joint is severely pinched if it loses more than half the initial
// cross-sectional area or minimum opposed width. Report the worst ratio.
function shapeLimit(m){assert(m.ratio>=.5,'collapsed '+m.at+' retained '+(100*m.ratio).toFixed(1)+'%')}

const tag=new Array(position.count);
for(const {part,start,end} of ranges)tag.fill(part,start,end);
const cloth=[];
for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];
  if(!['shirt','collar','lapel','placket'].includes(tag[a]))continue;
  if(Math.max(initial[a].y,initial[b].y,initial[c].y)<1.43)continue;
  cloth.push(use([a,b,c]));
}
const lining=use(get('neck').filter(i=>initial[i].z>.03&&initial[i].y>=1.44&&initial[i].y<1.58));
const clothPts=[...new Set(cloth.flat().concat(lining))],local=initial.map(p=>p.clone());
// Project the skin against the actual, frontmost triangle of each garment,
// in the chest's own frame. Test only skin covered by the shirt in bind and
// still within the projected garment. The exposed V is intentional.
function clothZ(p,pts,shirtOnly=false){
  let z=-Infinity;
  for(const [i,j,k] of cloth){
    if(shirtOnly&&tag[i]!=='shirt')continue;
    const a=pts[i],b=pts[j],c=pts[k];
    if(p.x<Math.min(a.x,b.x,c.x)||p.x>Math.max(a.x,b.x,c.x)||p.y<Math.min(a.y,b.y,c.y)||p.y>Math.max(a.y,b.y,c.y))continue;
    const x=b.x-a.x,y=b.y-a.y,X=c.x-a.x,Y=c.y-a.y,det=x*Y-X*y;
    if(det<=1e-12)continue;
    const dx=p.x-a.x,dy=p.y-a.y,u=(dx*Y-dy*X)/det,t=(dy*x-dx*y)/det;
    if(u>=0&&t>=0&&t+u<=1)z=Math.max(z,a.z+u*(b.z-a.z)+t*(c.z-a.z));
  }
  return z;
}
const under=lining.filter(i=>clothZ(initial[i],initial,true)>=initial[i].z);
assert(under.length>=12,'No testable shirt lining');
function skin(points){
  const matrix=toBind('chest');
  let depth=-Infinity,where='',covered=0,cuffs=0;
  for(const i of clothPts)local[i].copy(points[i]).applyMatrix4(matrix);
  for(const i of under){
    const z=clothZ(local[i],local);
    if(!Number.isFinite(z))continue;
    covered++;
    const gap=local[i].z-z;
    if(gap>depth){depth=gap;where='neck under shirt '+i}
  }
  for(const {d,cuff,skin} of wrists){
    const m=toBind('fore'+d);
    for(const ring of cuff)for(const i of ring)local[i].copy(points[i]).applyMatrix4(m);
    // Wrist skin at the overlap of the shirt and hand. Interpolate each
    // moving cuff edge at the sample's height, then measure signed distance
    // from the convex polygon in the forearm frame.
    for(const i of skin){
      const p=local[i].copy(points[i]).applyMatrix4(m);
      for(let r=0;r<cuff.length-1;r++){
        const A=cuff[r],B=cuff[r+1],lo=local[A[0]].y,hi=local[B[0]].y;
        if(p.y<lo||p.y>hi)continue;
        cuffs++;
        const f=(p.y-lo)/(hi-lo);
        for(let k=0;k<A.length;k++){
          const n=(k+1)%A.length;
          const a=v.lerpVectors(local[A[k]],local[B[k]],f),b=w.lerpVectors(local[A[n]],local[B[n]],f);
          const dx=b.x-a.x,dz=b.z-a.z;
          const gap=(dx*(p.z-a.z)-dz*(p.x-a.x))/Math.hypot(dx,dz);
          if(gap>depth){depth=gap;where='wrist '+d+' under cuff '+i}
        }
        break;
      }
    }
  }
  return {depth,where,covered,cuffs};
}
function skinLimit(m){
  assert(m.covered>0&&m.cuffs>0,'Lost garment coverage');
  assert(m.depth<=.005,'skin through cloth '+mm(m.depth)+' mm at '+m.where);
}
// Exposed hands can enter a closed trouser leg or the body of the coat.
// A ray crossing an odd number of faces finds a point inside the shell.
// Measure its closest 3D surface point rather than reporting a view-axis
// distance, which can greatly exaggerate small contacts near a silhouette.
const exposed=use(tag.map((t,i)=>/^hand[LR]/.test(t)&&initial[i].y<.91?i:-1).filter(i=>i>=0));
assert(exposed.length>100);
const shells=['jacket','trouserL','trouserR'].map(part=>{
  const faces=[],ids=new Set();
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(tag[b]!==part||tag[c]!==part)continue; // includes both end caps
    ids.add(a);ids.add(b);ids.add(c);faces.push([a,b,c]);
  }
  assert(faces.length>200,'Missing garment shell '+part);
  return {part,ids:use([...ids]),faces};
});
const point=new Vector3(),triangle=new Triangle();
function fingers(pts){
  let depth=0,where='',touches=0,hit=0;
  for(const shell of shells){
    const box=new Box3();
    for(const i of shell.ids)box.expandByPoint(pts[i]);
    const atRisk=exposed.filter(i=>box.containsPoint(pts[i]));
    if(!atRisk.length)continue;
    // Index projected faces in horizontal strips in the measured pose.
    const bins=new Map(),key=y=>Math.floor((y-box.min.y)*60);
    for(const f of shell.faces){
      const a=pts[f[0]],b=pts[f[1]],c=pts[f[2]];
      const lo=key(Math.min(a.y,b.y,c.y)),hi=key(Math.max(a.y,b.y,c.y));
      for(let j=lo;j<=hi;j++){
        if(!bins.has(j))bins.set(j,[]);
        bins.get(j).push(f);
      }
    }
    for(const i of atRisk){
      const p=pts[i],hits=[];
      for(const [j,k,l] of bins.get(key(p.y))??[]){
        const a=pts[j],b=pts[k],c=pts[l];
        if(p.x<Math.min(a.x,b.x,c.x)||p.x>Math.max(a.x,b.x,c.x))continue;
        const x=b.x-a.x,y=b.y-a.y,X=c.x-a.x,Y=c.y-a.y,det=x*Y-X*y;
        if(Math.abs(det)<1e-13)continue;
        const dx=p.x-a.x,dy=p.y-a.y,u=(dx*Y-dy*X)/det,t=(dy*x-dx*y)/det;
        if(u<0||t<0||u+t>1)continue;
        const z=a.z+u*(b.z-a.z)+t*(c.z-a.z);
        if(z>p.z&&!hits.some(z0=>Math.abs(z0-z)<1e-8))hits.push(z);
      }
      if(!(hits.length%2))continue;
      touches++;
      let distance=Infinity;
      for(const [j,k,l] of shell.faces){
        triangle.set(pts[j],pts[k],pts[l]).closestPointToPoint(p,point);
        distance=Math.min(distance,p.distanceToSquared(point));
        if(distance<=depth*depth)break;
      }
      if(distance>depth*depth){depth=Math.sqrt(distance);hit=i;where=tag[i]+' vertex '+i+' in '+shell.part}
    }
  }
  return {depth,where,touches,hit};
}
function fingerLimit(m){assert(m.depth<=.005,'hand inside cloth '+mm(m.depth)+' mm '+m.where)}
function floorLimit(h){assert(h>=-.01,'sole below floor by '+mm(-h)+' mm')}
const flat=side.map(d=>{
  const ids=soles[d].slice().sort((a,b)=>initial[a].z-initial[b].z);
  return {d,heel:ids[0],toe:ids.at(-1),start:null,ticks:0,now:new Vector3()};
});
const shoeA=new Vector3(),shoeB=new Vector3();
function ground(rec,t){
  root.updateMatrixWorld(true);
  for(const f of flat){
    for(const i of soles[f.d]){
      const y=body.getVertexPosition(i,v).applyMatrix4(body.matrixWorld).y;
      if(y<minY){
        lowPose=rec.label+' frame '+t+' '+f.d;
        minY=y;check(floorLimit,y,lowPose);
      }
      rec.sole=Math.min(rec.sole,y);
    }
    body.getVertexPosition(f.heel,shoeA).applyMatrix4(body.matrixWorld);
    body.getVertexPosition(f.toe,shoeB).applyMatrix4(body.matrixWorld);
    if(Math.max(shoeA.y,shoeB.y)>.005){f.start=null;f.ticks=0;continue}
    f.now.lerpVectors(shoeA,shoeB,.5);f.now.y=0;
    f.start??=f.now.clone();
    if(++f.ticks<4)continue; // heel and toe low for at least 50 ms
    rec.low++;
    const drift=f.now.distanceTo(f.start);
    if(drift>rec.flat){
      rec.flat=drift;rec.when=t+' '+f.d;
      if(trace&&drift>.01)console.log('Low heel and toe',rec.label,f.d,'frames',t-f.ticks+1,t,'midpoints mm',f.start.toArray().map(mm),f.now.toArray().map(mm));
    }
  }
}
const limits=new Map();
function check(fn,m,pose){
  try{fn(m)}catch(e){if(!limits.has(fn))limits.set(fn,pose+': '+e.message)}
}
const dt=1/60,layer=new ClipLayer(),summary=[];
let frames=0,poses=0,worstShape={ratio:Infinity},worstSkin={depth:-Infinity},minY=Infinity,shirt=0,cuffs=0;
let digits={depth:0},hits=0,maxBoneError=0;
let delta=0,heightStep=0,previousHead=null,lowPose='';
const lastFeet=new Map();
function angle(a,b,c){
  const p=center(b);
  return Math.PI-v.subVectors(center(a),p).angleTo(w.subVectors(center(c),p));
}
function phase(label,anim,n,advance=()=>{}){
  actor.play(anim);
  const rec={label,count:0,worstHand:0,flat:0,low:0,headLow:Infinity,headHigh:-Infinity,elbowLow:Infinity,elbowHigh:-Infinity,knee:0,sole:Infinity,contact:0};
  for(const f of flat){f.start=null;f.ticks=0}
  for(let t=0;t<n;t++){
    advance(t/n,t);actor.update(dt);layer.apply(actor,dt);frames++;
    ground(rec,t);
    // Densely sample seat transfer. A hand can sweep through a thigh
    // between two ordinary checks while the torso pitches forward.
    const transfer=label==='sprint'||label==='brake'||(label==='rise'&&t<20)||(label==='sit'&&t>=48&&t<88);
    if(t%4!==0&&!transfer)continue;
    sample();poses++;rec.count++;
    const pose=label+' frame '+t;
    const a=shape(current),b=skin(current),hands=fingers(current);
    if(hands.depth>digits.depth)digits={...hands,pose};
    rec.worstHand=Math.max(rec.worstHand,hands.depth);
    if(trace&&hands.depth>.005){
      const hp=current[hands.hit].clone().applyMatrix4(toBind('hips'));
      console.log(pose,hands.where,mm(hands.depth),'mm. Relative to standing hip frame',hp.toArray().map(mm));
    }
    hits+=hands.touches;check(fingerLimit,hands,pose);
    for(const j of sk.bones){
      if(!j.parent?.isBone)continue;
      const segment=center(j.name).distanceTo(center(j.parent.name));
      const error=Math.abs(segment-lengths[sk.bones.indexOf(j)]);
      maxBoneError=Math.max(maxBoneError,error);
    }
    if(a.ratio<worstShape.ratio)worstShape={...a,pose};
    if(b.depth>worstSkin.depth)worstSkin={...b,pose};
    check(shapeLimit,a,pose);check(skinLimit,b,pose);
    shirt+=b.covered;cuffs+=b.cuffs;
    const head=center('head');
    rec.headLow=Math.min(rec.headLow,head.y);rec.headHigh=Math.max(rec.headHigh,head.y);
    if(previousHead)heightStep=Math.max(heightStep,Math.abs(head.y-previousHead.y));
    previousHead=head;
    for(const d of side){
      const elbow=angle('arm'+d,'fore'+d,'hand'+d);
      rec.elbowLow=Math.min(rec.elbowLow,elbow);rec.elbowHigh=Math.max(rec.elbowHigh,elbow);
      rec.knee=Math.max(rec.knee,angle('thigh'+d,'shin'+d,'foot'+d));
      for(const i of soles[d]){
        const p=current[i];
        const last=lastFeet.get(i);
        if(last&&p.y<.004&&last.y<.004)rec.contact=Math.max(rec.contact,Math.hypot(p.x-last.x,p.z-last.z));
        if(!last)lastFeet.set(i,p.clone());else last.copy(p);
      }
    }
    delta=Math.max(delta,rec.contact);
  }
  summary.push({action:label,poses:rec.count,headMm:[mm(rec.headLow),mm(rec.headHigh)],
    elbowDeg:[degrees(rec.elbowLow),degrees(rec.elbowHigh)],kneeDeg:degrees(rec.knee),soleMinMm:mm(rec.sole),nearFloorTravelMm:mm(rec.contact),flatTicks:rec.low,flatMm:mm(rec.flat),at:rec.when,handMm:mm(rec.worstHand)});
}
const drive=speed=>root.position.z+=speed*dt;
try{
  root.userData.floor=0;
  phase('idle','idle',36);
  const portrait=root.getObjectByName('Portrait'),skinRange=portrait.geometry.userData.ranges.find(r=>r.part==='skin');
  const headBox=new Box3();
  for(let i=skinRange.start;i<skinRange.end;i++)headBox.expandByPoint(portrait.getVertexPosition(i,v).applyMatrix4(portrait.matrixWorld));
  const H=headBox.max.y-minY;
  console.log('Idle pose, skull to floor',mm(H),'mm, heads high',+(H/(headBox.max.y-headBox.min.y)).toFixed(2),
    'shoulder joint spacing',mm(center('armL').distanceTo(center('armR'))),'mm');
  for(const d of side){
    const tip=Math.min(...get('hand'+d+' middle').map(i=>current[i].y));
    const hip=center('thigh'+d).y,knee=center('shin'+d).y;
    console.log(d,'idle fingertip',mm(tip),'mm, fraction down thigh',+((hip-tip)/(hip-knee)).toFixed(3));
  }
  phase('start','walk',32,u=>drive(1.3*u));
  phase('walk','walk',124,()=>drive(1.3));
  phase('accelerate','walk',36,u=>drive(1.3+1.9*u));
  phase('jog','walk',128,()=>drive(3.2));
  phase('stop','walk',44,u=>drive(3.2*(1-u)));
  phase('settle','idle',48);
  phase('turn','turn',80,u=>{root.rotation.y=Math.PI*.5*u});
  root.rotation.y=Math.PI*.5;
  root.userData.seatKind='chair';root.position.x-=.55;
  phase('sit','sit',96);
  phase('seated','sit',56);
  root.position.x+=.55;
  phase('rise','idle',104);
  phase('counter lean','counter',72);
  layer.play(actor,'pool-stance');
  phase('pool bend','idle',104);
  layer.stop(actor);
  phase('recover','idle',36);
  actor.say('Ready?',1.4);
  phase('talk','talk',92);
  // Keep the original circuit intact. Repeat the full speed progression in
  // the two-camera reel and check every tick at its fastest point.
  root.rotation.y=0;
  phase('reset','idle',60);
  const ease=(t,start,d)=>{
    const u=Math.max(0,Math.min(1,(t-start)/d));
    return u*u*(3-2*u);
  };
  let time=0;
  const reel=()=>{
    time+=dt;
    drive((1.3*ease(time,.35,.53)+1.4*ease(time,3.72,.71)+1.4*ease(time,6.67,.85))*(1-ease(time,9.78,1.16)));
  };
  phase('reel walk','walk',228,reel);
  phase('light jog','walk',174,reel);
  phase('sprint','walk',186,reel);
  phase('brake','walk',69,reel);
  phase('finish','idle',63,reel);
  for(const rec of summary)console.log(JSON.stringify(rec));
  console.log('Ultra in original suit.',frames,'ticks at 60 Hz,',poses,'actual skinned poses. Worst section',worstShape.at,(100*worstShape.ratio).toFixed(1)+'% at',worstShape.pose);
  console.log('Neck / shirt projected checks',shirt,'of',under.length*poses,'and wrist / cuff checks',cuffs,'worst signed gap',mm(worstSkin.depth),'mm at',worstSkin.pose,worstSkin.where);
  console.log('Lowest sole',mm(minY),'mm at',lowPose,'largest near-floor vertex travel',mm(delta),'mm, head vertical step',mm(heightStep),'mm between samples (1 to 4 ticks).');
  console.log('Near-floor means same vertex below 4 mm at adjacent samples. Heel roll can count. No contact classification, no claim of planted drift.');
  console.log('Heel and toe held below 5 mm for at least four ticks. Flat travel is midpoint displacement from entry, including pivots and slides. A count of zero gives no flat-foot result.');
  console.log(exposed.length,'exposed hand vertices per pose,',hits,'inside coat/trousers. Worst depth',mm(digits.depth),'mm',digits.where??'',digits.pose??'');
  console.log('Flat readings include landing. Ground checked at 60 Hz. Clothing and sections every fourth frame plus every tick during sprint, braking and the seat transfer windows. No occlusion or continuous collision tests.');
  console.log('Bone length error from bind position',mm(maxBoneError),'mm. No test of unseen skin beneath solid sleeve/leg geometry, accessories, other clothes or lower detail.');
  assert(maxBoneError<.0001,'Scaled joint length');
  assert(poses>=200&&summary.find(r=>r.action==='seated').kneeDeg>65,'Incomplete bends or seating');
  assert(summary.find(r=>r.action==='pool bend').headMm[0]<summary[0].headMm[0]-75,'Missing trunk bend');
  assert(summary.find(r=>r.action==='jog').elbowDeg[1]>55,'Missing arm flexion during jog');
  if(inject){
    const ring=sections.find(r=>r.label==='elbowL').ring;
    const broken=current.map(x=>x.clone());
    for(const i of ring)broken[i].copy(current[ring[0]]);
    assert.throws(()=>shapeLimit(shape(broken)),/collapsed/);
    const shirtFault=current.map(x=>x.clone());
    const inv=toBind('chest').invert();
    const i=under.find(i=>Number.isFinite(clothZ(local[i],local)));
    shirtFault[i].copy(local[i]);shirtFault[i].z=clothZ(local[i],local)+.006;shirtFault[i].applyMatrix4(inv);
    assert.throws(()=>skinLimit(skin(shirtFault)),/skin through cloth/);
    const trapped=current.slice(),leg=sections.find(r=>r.label==='kneeL').ring;
    trapped[exposed[0]]=leg.reduce((sum,i)=>sum.add(current[i]),new Vector3()).multiplyScalar(1/leg.length);
    assert.throws(()=>fingerLimit(fingers(trapped)),/hand inside cloth/);
    assert.throws(()=>floorLimit(-.011),/sole below floor/);
    console.log('Self-test rejected elbow collapse, 6 mm shirt breach, trapped hand vertex and 11 mm floor breach.');
  }
  for(const issue of limits.values())console.error('FAIL',issue);
  if(limits.size)process.exitCode=1;
}finally{layer.forget(actor);actor.dispose()}

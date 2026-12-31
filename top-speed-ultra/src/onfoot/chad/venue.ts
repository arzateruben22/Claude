// On Low the venues have no sun map or ambient occlusion. Put the driver
// in the existing people shadow batch, after the crowd's own entries. A
// repeated render (photo, custom camera) must replace, never append, them.
import {Matrix4,Vector3,type Group,type Mesh,type InstancedMesh} from 'three';

const stamp=new Matrix4(),size=new Vector3(),sole=new Vector3();
export function groundChad(root:Group|undefined,batch:InstancedMesh|undefined,count:number,low:boolean){
  if(!batch)return;
  const real=root?.userData.realChad;
  if(!real&&!batch.userData.chadPatches)return;
  const limit=batch.instanceMatrix.count;
  const lift=batch.name==='crowd-blobs' ? .035 : .02;
  let at=count;
  function patch(x:number,y:number,z:number,angle:number,w:number,d:number){
    if(at>=limit)return;
    stamp.makeRotationY(angle).scale(size.set(w,1,d)).setPosition(x,y+lift,z);
    batch!.setMatrixAt(at++,stamp);
  }
  if(low&&real&&root?.visible){
    const body=root.getObjectByName('Tailoring') as Mesh|undefined;
    if(body?.visible&&body.layers.isEnabled(0)){
      const floor=root.userData.floor??root.position.y;
      const yaw=root.rotation.y;
      patch(root.position.x,floor,root.position.z,yaw,.71,.57);
      // A foot aloft cannot have a dark contact directly underneath it.
      // Sample the heel and toe from the actual ankle through toe-off.
      for(const name of ['footL','footR']){
        const foot=root.getObjectByName(name);
        if(!foot)continue;
        foot.updateWorldMatrix(true,false);
        const m=foot.matrixWorld,e=m.elements;
        sole.set(0,-.091,.063).applyMatrix4(m);
        const gap=sole.y-floor-.144*Math.abs(e[9]);
        if(gap>=.096||gap<-.06)continue;
        const s=1-Math.max(0,gap)/.096;
        patch(sole.x,floor,sole.z,Math.atan2(e[8],e[10]),.23*s,.44*s);
      }
    }
  }
  batch.userData.chadPatches=at-count;
  batch.count=at;batch.visible=at>0;
  if(at>count)batch.instanceMatrix.needsUpdate=true;
}

// The low preset's stepped palette crushes deep wool and turns the shirt
// white at sunset. Remap its vertex colours once per preset change, keeping
// skin, wristwatch, buttons and vivid outfit colours in their original range.
const original=new WeakMap<Mesh,Float32Array>();
export function dressForVenue(root:Group,low:boolean){
  if(!root.userData.realChad)return;
  const m=root.getObjectByName('Tailoring') as Mesh|undefined;
  if(!m)return;
  const attr=m.geometry.getAttribute('color'),prior=original.get(m);
  if(!low){
    if(prior){attr.array.set(prior);attr.needsUpdate=true;original.delete(m)}
    return;
  }
  if(prior)return;
  original.set(m,new Float32Array(attr.array));
  for(const {part,start,end} of m.geometry.userData.ranges){
    const lapel=part==='lapel';
    const wool=lapel||part==='jacket'||part.startsWith('sleeve')||part.startsWith('trouser');
    const cotton=part==='shirt'||part==='collar'||part.startsWith('cuff');
    if(!wool&&!cotton)continue;
    for(let i=start;i<end;i++){
      const r=attr.getX(i),g=attr.getY(i),b=attr.getZ(i);
      if(wool&&b>r&&b>=g&&b<.09){
        const k=lapel?1.78:1.34;
        attr.setXYZ(i,r*k,g*k*1.1,b*k*1.27);
      }else if(cotton&&Math.min(r,g,b)>.44)attr.setXYZ(i,r*.71,g*.73,b*.76);
    }
  }
  attr.needsUpdate=true;
}

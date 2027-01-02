import * as T from 'three';
import {type Point,tau} from './sculpt';

export type Level = 'ultra'|'retro'|'mid'|'far';
export const budget=(q:Level,a:number,b:number,c:number,d:number)=>q==='ultra'?a:q==='retro'?b:q==='mid'?c:d;
type UV=[number,number];
type Tint=number|((u:number,v:number)=>number);
// A surface in real space. Duplicating seam vertices allows unequal texture
// coordinates while sharing the geometric normal across the cut.
export class Surface {
  p:number[]=[];uv:number[]=[];c:number[]=[];i:number[]=[];weld:[number,number][]=[];
  ranges:{part:string;start:number;end:number}[]=[];
  color=new T.Color();
  point([x,y,z]:Point,tint:number,uv:UV=[.011,.012]){
    this.p.push(x*.001,y*.001,z*.001);
    this.color.setHex(tint);this.c.push(this.color.r,this.color.g,this.color.b);
    this.uv.push(...uv);return this.p.length/3-1;
  }
  mark(part:string,first:number){
    this.ranges.push({part,start:first,end:this.p.length/3});
  }
  patch(part:string,n:number,m:number,pos:(u:number,v:number)=>Point,tint:Tint,
    rev=false,loop=true,tex?:(u:number,v:number)=>UV){
    const start=this.p.length/3;
    for(let j=0;j<=m;j++)for(let k=0;k<=n;k++){
      const u=k/n,v=j/m;
      const a=this.point(pos(u,v),typeof tint==='function'?tint(u,v):tint,tex?.(u,v));
      if(loop&&k===n)this.weld.push([a,a-n]);
      if(!j||!k)continue;
      const b=a-n-1;
      // At a pole the two end positions coincide. Emit a fan, no zero area faces.
      const apart=(k:number,l:number)=>Math.abs(this.p[3*k]-this.p[3*l])+Math.abs(this.p[3*k+1]-this.p[3*l+1])+Math.abs(this.p[3*k+2]-this.p[3*l+2])>1e-10;
      if(apart(b-1,b)&&apart(b,a))this.i.push(b-1,rev?a:b,rev?b:a);
      if(apart(a,a-1)&&apart(a-1,b-1))this.i.push(a,rev?b-1:a-1,rev?a-1:b-1);
    }
    this.mark(part,start);
    return start;
  }
  cap(first:number,n:number,center:Point,tint:number,flip=false){
    const end=this.point(center,tint);
    for(let j=first;j<first+n;j++)this.i.push(end,flip?j+1:j,flip?j:j+1);
  }
  oval(part:string,center:Point,r:Point,tint:Tint,n=12,m=8,tilt=0){
    const [x,y,z]=center;
    this.patch(part,n,m,(u,v)=>{
      const a=(v-.5)*Math.PI,d=Math.cos(a), yy=r[1]*Math.sin(a),zz=r[2]*Math.cos(u*tau)*d;
      return [x+r[0]*Math.sin(u*tau)*d,y+yy*Math.cos(tilt)-zz*Math.sin(tilt),z+zz*Math.cos(tilt)+yy*Math.sin(tilt)];
    },tint);
  }
  // Cross sections normal to the path. Parallel transport prevents section flips.
  cord(part:string,points:Point[],width:number,height:number,tint:number,n=8){
    const path=points.map(p=>new T.Vector3(...p)),tangents=path.map((_,i)=>path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(0,i-1)]).normalize());
    let up=new T.Vector3(0,1,0);
    if(Math.abs(up.dot(tangents[0]))>.95)up.set(0,0,1);
    const axes=tangents.map(d=>{
      const a=up.clone().cross(d).normalize();
      up=d.clone().cross(a);
      return {a,b:up};
    });
    const base=this.patch(part,n,path.length-1,(u,v)=>{
      const j=Math.round(v*(path.length-1)), {a,b}=axes[j];
      return path[j].clone().addScaledVector(a,Math.cos(u*tau)*width).addScaledVector(b,Math.sin(u*tau)*height).toArray() as Point;
    },tint);
    this.cap(base,n,points[0],tint,true);
    this.cap(base+(path.length-1)*(n+1),n,points[points.length-1],tint);
  }
  finish(name:string,mat:T.Material){
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    geom.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    geom.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    geom.setIndex(this.i);
    geom.computeVertexNormals();
    const normal=geom.attributes.normal;
    for(const [a,b] of this.weld){
      const v=new T.Vector3().fromBufferAttribute(normal,a).add(new T.Vector3().fromBufferAttribute(normal,b)).normalize();
      for(const i of [a,b])normal.setXYZ(i,v.x,v.y,v.z);
    }
    // Fine hair scatters across a group of strands. Bias the lit face
    // of each raised wave toward the skull so the crown reads as one mass.
    const radial=new T.Vector3(),dir=new T.Vector3();
    for(const part of this.ranges)if(part.part==='wave'){
      for(let i=part.start;i<part.end;i++){
        radial.fromBufferAttribute(geom.attributes.position,i);
        radial.y-=.13;radial.normalize();
        dir.fromBufferAttribute(normal,i);
        const incidence=dir.dot(radial);
        if(incidence>-.13){
          // Spread the specular lobe across neighbouring fibres. Fade
          // smoothly to the underside instead of a hard normal break.
          const soft=.61*T.MathUtils.smoothstep(incidence,-.13,.35);
          dir.lerp(radial,soft).normalize();
          normal.setXYZ(i,dir.x,dir.y,dir.z);
        }
      }
    }
    // Skin above the lash line follows the brow plane. Blend the visible
    // slope into the orbit so the light does not trace a bright ring.
    for(const part of this.ranges)if(part.part==='lid'){
      for(let i=part.start;i<part.end;i++){
        const edge=(i-part.start)%9;
        if(edge<2||edge>6)continue;
        dir.fromBufferAttribute(normal,i);
        radial.fromBufferAttribute(geom.attributes.position,i);
        radial.set(.46*radial.x/.047,-.08,1).normalize();
        if(dir.z>-.05){
          dir.lerp(radial,.71).normalize();
          normal.setXYZ(i,dir.x,dir.y,dir.z);
        }
      }
    }
    // The collapsed ends of an eye patch have unused vertices where both
    // lid margins meet. Keep valid glTF normals even on those unused points.
    for(let i=0;i<normal.count;i++)if(!normal.getX(i)&&!normal.getY(i)&&!normal.getZ(i))normal.setXYZ(i,0,0,1);
    geom.userData.ranges=this.ranges;
    const obj=new T.Mesh(geom,mat);
    obj.name=name;return obj;
  }
}

import {ShapeUtils,Vector2} from 'three';
import type {Surface} from './mesh';

// The inside of each turned facing, shirt inset, neck opening and metal
// button. Find connected perimeter loops AFTER joining adjacent pattern
// pieces. Sewing patches separately would put two hidden walls at each join.
export function lining(s:Surface){
  const eligible=/^(neck|collar|shirt|lapel|silver|cuff|square)/;
  const ids=new Map<string,number>(),canonical=new Int32Array(s.p.length/3);
  const part=new Map<number,string>();
  for(let k=0;k<s.ranges.length;k++){
    const range=s.ranges[k];
    if(!eligible.test(range.part))continue;
    for(let i=range.start;i<(s.ranges[k+1]?.start??s.p.length/3);i++){
      const k=i*3,key=[s.p[k],s.p[k+1],s.p[k+2]].map(z=>Math.round(z*1e6)).join(',');
      if(!ids.has(key))ids.set(key,i+1);
      canonical[i]=ids.get(key)!;part.set(i,range.part);
    }
  }
  const edges=new Map<number,[number,number]>(),base=s.p.length/3+1;
  for(let k=0;k<s.i.length;k+=3){
    for(let j=0;j<3;j++){
      const a=s.i[k+j],b=s.i[k+(j+1)%3];
      const x=canonical[a],y=canonical[b];
      if(!x||!y)continue;
      const id=Math.min(x,y)*base+Math.max(x,y);
      if(!edges.delete(id))edges.set(id,[a,b]);
    }
  }
  const next=new Map<number,number[]>();
  for(const [a,b] of edges.values()){
    const from=canonical[a]-1;
    if(!next.has(from))next.set(from,[]);
    next.get(from)!.push(canonical[b]-1);
  }
  const loops:number[][]=[];
  while(next.size){
    const start=next.keys().next().value!;
    const loop:number[]=[];
    let at=start;
    do{
      loop.push(at);
      if(!next.has(at))throw Error('Broken seam '+part.get(start));
      const options=next.get(at)!;
      const b=options.pop()!;
      if(!options.length)next.delete(at);
      at=b;
    }while(at!==start);
    // Two facing pieces can meet at one tip. Give each its own backing
    // instead of extending the same seam four times from that tip.
    loops.push(loop);
  }
  while(loops.length){
    const loop=loops.pop()!;
    const repeat=loop.findIndex((v,i)=>loop.indexOf(v)!==i);
    if(repeat>=0){
      const a=loop.indexOf(loop[repeat]);
      loops.push(loop.splice(a,repeat-a),loop);
      continue;
    }
    const tag=part.get(loop[0])!;
    let x=0,y=0,z=0;
    const first=s.p.length/3;
    const tint=tag==='neck'?0xa66754:tag==='silver'?0x3c3e49:tag==='square'?0x4d1122:
      tag==='shirt'||tag==='collar'||tag.startsWith('cuff')?0xbfc0c4:0x1c1c23;
    for(const i of loop){
      const a=s.p[i*3]*1000,b=s.p[i*3+1]*1000,c=s.p[i*3+2]*1000;
      x+=a;y+=b;z+=c;s.point([a,b,c],tint);
    }
    x/=loop.length;y/=loop.length;z/=loop.length;
    if(tag==='collar')z=Math.abs(x)<25?-2:z-14;
    else if(tag==='lapel'||tag==='shirt')z-=tag==='lapel'?21:13;
    else if(tag==='silver'||tag==='square')z-=1.6;
    if(tag==='shirt'){
      // The shirt is concave. Keep the backs inside the two leaves of
      // its V, all the way down to the placket.
      const outline=loop.map(j=>new Vector2(s.p[3*j],s.p[3*j+1]));
      const rear=s.p.length/3;
      // At the placket the two inner edges meet at the base of the V.
      // The folded leaf has a second layer of fabric behind that point.
      const thickness=1.55+(x<-.05?.48:x>.05?.22:0);
      for(const j of loop)s.point([1000*s.p[j*3],1000*s.p[j*3+1],1000*s.p[j*3+2]-thickness],tint);
      for(let j=0;j<loop.length;j++){
        const k=(j+1)%loop.length;
        s.i.push(first+k,first+j,rear+j, first+k,rear+j,rear+k);
      }
      for(const [a,b,c] of ShapeUtils.triangulateShape(outline,[])){
        s.i.push(rear+a,rear+c,rear+b);
      }
    }else if(tag==='collar'){
      // A turned collar has a hard crease against the dark underside.
      // Split the inside fan at its folds to keep each facing flat.
      const duplicate=(j:number)=>{
        const k=loop[j]*3;
        return s.point([s.p[k]*1000,s.p[k+1]*1000,s.p[k+2]*1000],tint);
      };
      for(let j=0;j<loop.length;j++)
        s.i.push(duplicate((j+1)%loop.length),first+j,s.point([x,y,z],tint));
    }else{
      const inside=s.point([x,y,z],tint);
      for(let j=0;j<loop.length;j++)s.i.push(first+(j+1)%loop.length,first+j,inside);
    }
    s.mark(tag,first);
  }
}

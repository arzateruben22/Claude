// Sparse corrections in bind space. Precompute the bend around each finger's
// middle knuckle, including its nail. The wrist and large knuckles still use
// the skeleton. Hair roots, collar, coat fastening and cuffs stay put.
import type {BufferAttribute,Group,Mesh} from 'three';
import type {Surface} from './mesh';
import {step} from './sculpt';
import type {ChadStride} from './stride';

function attributes(group:Group,name:string){
  const geo=(group.getObjectByName(name) as Mesh).geometry;
  return {pos:geo.attributes.position as BufferAttribute,norm:geo.attributes.normal as BufferAttribute,
    pieces:geo.userData.ranges as Surface['ranges']};
}
export function followThrough(group:Group){
  const suit=attributes(group,'Tailoring'),head=attributes(group,'Portrait');
  const p=suit.pos.array,n=suit.norm.array,h=head.pos.array;
  const fingers:number[]=[],edge:number[]=[],waves:number[]=[];
  const axis:Record<string,number>={index:.762,middle:.755,ring:.761,little:.773};
  for(const {part,start,end} of suit.pieces){
    if(part==='jacket'){
      for(let j=start*3;j<(end+2)*3;j+=3){
        const w=step(1.025,.9,p[j+1])*step(.085,-.055,p[j+2]);
        if(w>0)edge.push(j,p[j],p[j+1],p[j+2],w);
      }
    }
    if(!part.startsWith('hand'))continue;
    const finger=part.split(' ')[1],joint=axis[finger];
    if(!joint)continue;
    const sd=part[4]==='L'?1:-1;
    for(let j=start*3;j<end*3;j+=3){
      const a=step(joint+.012,joint-.011,p[j+1])*(finger==='index'?.84:finger==='little'?1.04:.97);
      if(!a)continue;
      const sn=Math.sin(a)*sd,cs=Math.cos(a)-1,x=p[j]-sd*.257,y=p[j+1]-joint;
      fingers.push(j,p[j],p[j+1],n[j],n[j+1],cs*x+sn*y,cs*y-sn*x,cs*n[j]+sn*n[j+1],cs*n[j+1]-sn*n[j]);
    }
  }
  for(const {part,start,end} of head.pieces){
    if(part!=='wave')continue;
    for(let j=start*3;j<end*3;j+=3){
      const w=step(.17,.224,h[j+1])*step(-.071,.063,h[j+2]);
      if(w>0)waves.push(j,h[j+1],h[j+2],w);
    }
  }
  const hand=new Float32Array(fingers),hem=new Float32Array(edge),hair=new Float32Array(waves);
  let wind=0,lag=0,grip=-1;
  return (dt:number,stride:ChadStride)=>{
    const pace=stride.effort;
    if(!pace&&wind===0&&grip===.19)return;
    const next=.19+.81*pace;
    if(Math.abs(next-grip)>.0005||next===.19&&grip!==next){
      grip=next;
      for(let k=0;k<hand.length;k+=9){
        const j=hand[k];
        p[j]=hand[k+1]+grip*hand[k+5];p[j+1]=hand[k+2]+grip*hand[k+6];
        n[j]=hand[k+3]+grip*hand[k+7];n[j+1]=hand[k+4]+grip*hand[k+8];
      }
      suit.norm.needsUpdate=true;
    }
    // The heavier vent trails the turn of the shoulders. Let the front
    // locks rebound just a little as he comes off each foot.
    wind+=(pace-wind)*(1-Math.exp(-dt/.145));
    lag+=(wind*stride.swing-lag)*(1-Math.exp(-dt/.081));
    if(!pace&&wind<.001)wind=lag=0;
    const pulse=wind*stride.impact;
    for(let k=0;k<hem.length;k+=5){
      const j=hem[k],x=hem[k+1],w=hem[k+4],lift=w*(wind+1.46*x*lag+.17*pulse);
      p[j]=x+.004*w*lag;
      p[j+1]=hem[k+2]+.009*lift;
      p[j+2]=hem[k+3]-.031*lift;
    }
    for(let k=0;k<hair.length;k+=4){
      const j=hair[k],w=hair[k+3];
      h[j+1]=hair[k+1]+w*(.0018*wind+.0012*pulse);
      h[j+2]=hair[k+2]-w*(.0032*wind+.0008*lag);
    }
    suit.pos.needsUpdate=true;head.pos.needsUpdate=true;
  };
}

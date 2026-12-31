import type { Batch } from '../StreetMesh';
import { finishOf } from './Harbor';
import survey from '../../../data/anaheim/harbor-v2.json';
import type { Legend } from '../HarborPanels';
import { edge, type Lot, Wall } from './Wall';

type Style=ReturnType<typeof finishOf>;
let legends:Legend[]|undefined;

// A single recessed shop bay. Leave the opening clear behind both glass
// panels. The existing glazing coordinates divide the long pane into bays.
function shop(w:Wall,lot:Lot,style:Style) {
  const W=w.width,b=w.b,h=lot.h*.1;
  const left=Math.min(.82,W*.1),right=W-left,door=left+.9;
  w.face(0,left,-.12,h,0,style.paint);
  w.face(right,W,-.12,h,0,style.paint);
  w.face(left,right,2.2,h,0,style.paint);
  b.tone(.64,.64,1,1);
  w.face(left,door,-.12,.1,0,0x958171);
  w.face(door,right,-.12,.51,0,style.trim);
  w.pane(left,door,.1,2.2,0,lot.id,true,true);
  w.pane(door,right,.51,2.2,0,lot.id+1,!!style.legend,true);
  w.face(door-.05,door+.05,.1,2.2,-.061,style.trim);
  for(const u of [left,right]){
    b.quad(0x826552,w.X(u,0),.1,w.Z(u,0),w.X(u,0),2.2,w.Z(u,0),
      w.X(u,-.12),2.2,w.Z(u,-.12),w.X(u,-.12),.1,w.Z(u,-.12));
  }
  w.face(left,right,2.2,2.2,0,0x735743,-.12);
  w.face(door,right,.51,.51,-.12,0xd6b799,0);
  w.face(left,door,.1,.1,-.12,0xc3b09c,0);
}

// Keep each roof's silhouette and the solid marquee in the far batch.
function crown(w:Wall,lot:Lot,style:Style) {
  const W=w.width,m=W*.5,h=lot.h*.1,{trim,top}=style;
  if(top==='tile'){
    w.face(0,W,h-.57,h-.02,.51,0xb85934,0);
    w.face(0,W,h-.69,h-.57,.51,trim);
    for(const u of [0,W])w.b.triangle(0x905535,w.X(u,0),h-.02,w.Z(u,0),
      w.X(u,.51),h-.57,w.Z(u,.51),w.X(u,0),h-.69,w.Z(u,0));
  }else if(top==='visor'){
    // The tire bays open directly onto service lane 3769.
    const reach=lot.id===2544?.14:1.13;
    w.face(0,W,2.66,2.73,0,0xb2876b,reach);
    w.face(0,W,2.73,2.98,reach,trim);
  }else if(top==='zigzag'){
    for(let i=0;i<5;i++){
      const u=i*W/5,v=(i+1)*W/5,a=w.X(u,.036),z=w.Z(u,.036);
      w.b.triangle(trim,a,h-.62,z,w.X(v,.036),h-.62,w.Z(v,.036),a,h+.38,z);
    }
  }else if(top==='stepped'){
    w.face(0,W,h-.47,h,.09,trim);
    w.face(W*.24,W*.76,h-.15,h+.33,.13,trim);
  }else w.face(0,W,h-.31,h,.074,trim);
  if(style.legend){
    const span=Math.min(W-.24,style.legend.length*.61+.94);
    const y=top==='visor'?3.49:2.99;
    w.face(m-span*.5,m+span*.5,y-.44,y+.44,.091,trim);
    legends??=survey.lots.map(finishOf).flatMap(s=>s.legend?[{legend:s.legend,trim:s.trim}]:[]);
    const slot=legends.findIndex(s=>s.legend===style.legend);
    const corner=(u:number,v:number)=>[w.X(u,.133),v,w.Z(u,.133)];
    const l=m-span*.5+.04,r=m+span*.5-.04;
    const points=[corner(l,y-.41),corner(r,y-.41),corner(r,y+.41),corner(l,y+.41)];
    w.b.harborPanels?.push({x:w.X(m,0),z:w.Z(m,0),h:w.a,ballpark:false,harbor:{slot,points,legends}});
  }
}

// The caller supplies the same triangulated roof deck at the survey height.
// One quad per ordinary edge, even on narrow returns in the measured outline.
export function retroFront(b:Batch,lot:Lot,style:ReturnType<typeof finishOf>) {
  const h=lot.h*.1;
  for(let i=0;i<lot.p.length/2;i++){
    let w=edge(b,lot,i);
    if(lot.id===5637&&(i===0||i===7)){
      // The corner is cut back below the lintel where the drive turns.
      const a=i===0?w.width-.65:.65,u=i===0?w.width:0;
      const x=w.X(u,0),z=w.Z(u,0),r=w.X(a,0),s=w.Z(a,0);
      const pier=new Wall(b,r,s,x,z+.158);
      pier.face(0,pier.width,-.12,3.18,0,0xb28053);
      w.face(Math.min(a,u),Math.max(a,u),3.18,h,0,style.paint);
      b.triangle(0x866247,x,3.18,z,r,3.18,s,x,3.18,z+.158);
      w=i===0?new Wall(b,w.x,w.z,r,s):new Wall(b,r,s,w.X(w.width,0),w.Z(w.width,0));
    }
    const W=w.width,front=i===lot.front;
    const passage=lot.id===2545&&i>=10&&i<=12;
    if(front&&!passage)shop(w,lot,style);
    else {
      const inset=lot.id===3883&&i===31?-.038:0;
      w.face(0,W,passage?3.62:-.12,h,inset,style.paint);
      b.tone(.70,.70,1,1);
      if(passage&&front)w.pane(.4,W-.4,3.94,5.29,.16,lot.id,false);
      else if(W>9&&!passage&&!inset)w.pane(.8,W-.8,.66,2.34,.17,lot.id+i,false);
    }
    if(front)crown(w,lot,style);
    if(lot.n>1&&W>6){
      for(let level=1;level<lot.n;level++){
        const y=h-.64-3.16*level;
        w.pane(.73,W-.73,y+.69,y+2.68,.175,lot.id+i+level,(level+i)%3!==0);
        if(W>12)w.face(.34,W-.34,y+.41,y+.69,.33,style.trim,.071);
      }
    }
  }
  if(lot.id===2545){
    // Continuous soffit and back wall above the service road.
    const p=(i:number,y=3.62)=>[(lot.x+lot.p[2*i])*.1,y,(lot.z+lot.p[2*i+1])*.1];
    b.quad(0x9f7053,...p(10),...p(11),...p(12),...p(13));
    b.quad(0xb98460,...p(10),...p(13),...p(13,h),...p(10,h));
  }
}

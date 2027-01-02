// The only surveyed kerb points here are the four ramp lips. Round each
// return to the neighbouring sidewalk estimate, shortening the tight axis
// where the road envelope comes closer. See docs/city-v2/SURVEY.md.
import harborSurvey from '../../data/anaheim/harbor-v2.json';
import { STREETS_CLOSED } from '../streets-open';
import { key, type StreetGraph } from './StreetGraph';
import { DOTS } from './HarborPanels';
import type { Batch } from './StreetMesh';

type P = [number,number,number];
export const harborTiles=new Set(harborSurvey.lots.map(l=>key(l.x/10,l.z/10)));
const mix=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];

export function harborReturns(b:Batch,id:number,g:StreetGraph) {
  if (STREETS_CLOSED) return;
  const {nodes,ramps}=harborSurvey.junctions[0], half=Math.SQRT1_2;
  const cx=(nodes[0].x+nodes[1].x)/20, cz=(nodes[0].z+nodes[1].z)/20;
  for(const {point,radius} of ramps) {
    const x=point[0]/10,z=point[1]/10;
    if (key(x,z)!==id) continue;
    const sx=Math.sign(x-cx), sz=Math.sign(z-cz);
    const ns=g.links[sx<0 ? sz<0?12:16 : sz<0?13:15], ew=g.links[sx<0?18:10];
    const rx=Math.min(radius,(ns.gap(x,z)-1.2)/(1-half)), rz=Math.min(radius,(ew.gap(x,z)-1.2)/(1-half));
    if (Math.min(rx,rz)<1.5) continue;
    const quad=(c:number,a:P,d:P,e:P,f:P)=>sx*sz>0 ? b.quad(c,...a,...d,...e,...f) : b.quad(c,...a,...f,...e,...d);
    const r=Math.hypot(rx,rz)*half, cut=.76/r, slabs=Math.max(3,Math.round((r*Math.PI/4-.76)/1.3)+1);
    function row(i:number) {
      const j=Math.abs(i), u=Math.min(1,(j-1)/(slabs-1)), angle=Math.PI/4+Math.sign(i)*(cut+(Math.PI/4-cut)*u);
      const nx=sx*Math.cos(angle),nz=sz*Math.sin(angle);
      let a=x+rx*(sx*half-nx), d=z+rz*(sz*half-nz);
      const end=Math.max(0,j-slabs);
      if (end) {
        // Two more slabs carry the return into the straight sidewalk.
        if(i<0) { d+=sz*end*1.35; a-=sx*(ns.gap(a,d)-.85)*end/2; }
        else { a+=sx*end*1.35; d-=sz*(ew.gap(a,d)-.85)*end/2; }
      }
      const lip=j<=1?.012:.15-end*.048;
      const at=(t:number,h=0):P=>[a+nx*t,lip+(.02+(j<=1?.138/1.85:0))*t+h,d+nz*t];
      return {at,foot:[a,-.10,d] as P,back:[a+nx*1.85,-.10,d+nz*1.85] as P};
    }
    b.near(()=>{
      let a=row(-slabs-2);
      for(let i=-slabs-2;i<slabs+2;i++) {
        const d=row(i+1);
        quad(0x897e73,a.foot,a.at(0),d.at(0),d.foot);
        quad(0xd3c9b5,a.at(0),a.at(.19),d.at(.19),d.at(0));
        quad(0xb7ac98,a.at(.19),a.at(1.85),d.at(1.85),d.at(.19));
        quad(0x918779,a.at(1.85),a.back,d.back,d.at(1.85));
        if(i===-1 || i===0) {
          // Flush warning field follows both halves of the lowered lip.
          const tile=(u:number,v:number,h:number)=>mix(a.at(v,h),d.at(v,h),u);
          quad(0xf0b62c,tile(0,.06,.005),tile(0,.68,.005),tile(1,.68,.005),tile(1,.06,.005));
          if(b.harborPanels){
            // Face upward in all four quadrants on the one-sided sign mesh.
            const points=[tile(0,.06,.011),tile(1,.06,.011),tile(1,.68,.011),tile(0,.68,.011)];
            const [p,q,r]=points;
            if((q[2]-p[2])*(r[0]-p[0])<(q[0]-p[0])*(r[2]-p[2]))points.reverse();
            b.harborPanels.push({x,z,h:0,ballpark:false,harbor:{slot:DOTS,points}});
          }else for(let k=0;k<5;k++) for(let l=0;l<4;l++) {
            const u=.06+k*.2,v=.11+l*.15;
            quad(0x9d6922,tile(u,v,.011),tile(u,v+.055,.011),tile(u+.08,v+.055,.011),tile(u+.08,v,.011));
          }
        } else if(!b.harborPanels) {
          // Score the slab at the joint and shade the narrow reveal.
          quad(0x918779,a.at(.2,.003),a.at(1.85,.003),mix(a.at(1.85,.003),d.at(1.85,.003),.018),
            mix(a.at(.2,.003),d.at(.2,.003),.018));
        }
        a=d;
      }
    });
  }
}

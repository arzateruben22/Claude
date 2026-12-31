import { visitor } from './Forecourt';
import type { Wall } from './Wall';

// One original packing-crate print on the warm stucco beside the entrance.
// The citrus stand is set against fixed glazing, clear of the double doors.
export function produce(w:Wall) {
  const b=w.b,W=w.width,c=W*.472;
  const point=(u:number,y:number,d:number)=>[w.X(u,d),y,w.Z(u,d)];
  // Concrete to the public walk, with a shaded edge under the shelf.
  const ground=(lo:number,hi:number,d:number,t:number,y:number,color:number)=>{
    b.quad(color,...point(lo,y,d),...point(lo,y,t),...point(hi,y,t),...point(hi,y,d));
  };
  ground(-.39,W+.39,-.06,1.28,-.021,0xd0b89a);
  ground(-.02,W+.02,-.03,.26,-.016,0x806647);
  ground(W*.75-1.449,W*.75+1.449,.05,.684,-.011,0x6f5642);
  for(let j=1;j<7;j++)ground(j*W/7-.013,j*W/7+.013,.265,1.27,-.014,0x8e775c);
  // One shopper facing the oranges and a companion at the free end.
  // The public path and both door leaves remain clear.
  const lamp:[number,number]=[w.X(W*.75,.37),w.Z(W*.75,.37)];
  visitor(b,w.X(W*.75+.31,1.12),w.Z(W*.75+.31,1.12),-.017,w.a+2.80,29,
    {bag:'tote',fairOnly:true,lamp});
  visitor(b,w.X(W*.75+1.87,.95),w.Z(W*.75+1.87,.95),-.017,w.a-1.35,10,
    {pose:'talk',fairOnly:true,lamp});
  w.face(.01,W-.01,.02,.125,.012,0x865235);
  // Stepped dark green skirting ends at each entry jamb.
  for(const [l,r] of [[.02,.25*W-.93],[.25*W+.93,W-.02]]){
    w.face(l,r,.12,.39,.019,0x356757);
    w.face(l,r,.34,.375,.023,0xffcb69);
  }
  w.face(c-.465,c+.465,.864,2.39,.016,0x996936);
  w.face(c-.43,c+.43,.91,2.36,.021,0xffebbb);
  w.face(c-.385,c+.385,.967,2.317,.026,0x1f655b);
  const fruit=(m:number,t:number,r:number,d:number,paint:number,n:number)=>{
    const corners=[],indices=[];
    for(let k=0;k<n;k++){
      const a=k*2*Math.PI/n;
      corners.push(...point(m+Math.cos(a)*r,t+Math.sin(a)*r,d));
      if(k>=2)indices.push(0,k-1,k);
    }
    b.patch(paint,indices,corners);
  };
  fruit(c,1.568,.312,.031,0xfe8f2c,14);
  fruit(c-.063,1.558,.201,.036,0xffc454,10);
  for(const s of [-1,1]){
    b.quad(s>0?0xc7cc57:0x9da942,...point(c,1.85,.034),...point(c+s*.11,2.04,.034),
      ...point(c+s*.339,2.119,.034),...point(c+s*.206,1.915,.034));
  }
  for(let j=0;j<3;j++)w.face(c-.3,c+.3,1.04+.066*j,1.066+.066*j,.031,j===2?0xfeb84c:0xdcde97);
  b.near(()=>{
    for(const u of [.387,c,W-.29]){
      b.quad(0x5d4e3a,...point(u,2.22,.0),...point(u,2.285,.0),...point(u,2.74,.841),...point(u,2.74,.936));
      w.box(u,2.764,.441,.062,.061,.883,0x695338);
    }
    const a=W*.75;
    for(const u of [a-1.36,a+1.36]) w.box(u,.413,.368,.095,.917,.54,0x68452c);
    w.box(a,.507,.351,2.89,.388,.58,0x9f5c33);
    for(let j=0;j<4;j++){
      const m=a+(j-1.5)*.712;
      w.face(m-.343,m+.343,.698,.983,.642,0x68432e,.09);
      for(let k=0;k<2;k++)w.face(m-.347,m+.347,.46+k*.148,.58+k*.148,.657,0xdc9756);
      // A grid of raised pyramids reads as separate pieces from the road.
      for(let k=0;k<8;k++) {
        const x=m+(k%4-1.5)*.159,y=.757+.135*(k>>2),d=.552-.257*(k>>2);
        const A=point(x-.08,y-.041,d+.079),B=point(x+.08,y-.041,d+.079);
        const C=point(x+.08,y+.041,d-.079),D=point(x-.08,y+.041,d-.079);
        const P=point(x+.019*Math.sin(k*3+j),y+.091,d+.035);
        const tone=[0xf69a2c,0x9fa836,0xb8402e,0xffcc57][j];
        b.patch(tone,[0,1,4,1,2,4,2,3,4,3,0,4],[...A,...B,...C,...D,...P],[.6,.76,.75,.69,1.37]);
      }
      w.face(m-.316,m+.316,.627,.741,.669,0xd89652);
      w.face(m-.078,m+.078,.633,.707,.673,0xf4dfbc);
    }
    for(const u of [a-1.43,a+1.43]){
      b.quad(0x9f6d39,...point(u,.51,.069),...point(u,.51,.671),...point(u,.752,.671),...point(u,1.02,.069));
    }
  });
}

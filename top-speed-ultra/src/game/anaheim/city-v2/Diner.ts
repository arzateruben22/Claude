import type { Batch } from '../StreetMesh';
import { edge, type Lot, Wall } from './Wall';
import { letters, stroke } from './Lettering';

const cream=0xf1d6a3, coral=0xc84428, enamel=0x186966, bronze=0x73513b;

// Lit folded blade. Local coordinates, metres. Two separate faces on a tapered
// cabinet, complete lettering readable approaching along either street.
function blade(b:Batch,x:number,z:number,ultra:boolean) {
  const a=-.77,s=Math.sin(a),c=Math.cos(a);
  const pt=(u:number,y:number,d:number)=>[x+c*u+s*d,y,z-s*u+c*d];
  const shape=[[-3.9,7.97],[-3.52,8.32],[3.55,6.98],[3.86,6.74],[3.58,6.32],[-2.82,4.83],[-3.14,5.0]];
  for(let i=0;i<shape.length;i++) {
    const [u,y]=shape[i],[v,k]=shape[(i+1)%shape.length];
    b.quad(0x915232,...pt(u,y,-.16),...pt(u,y,.16),...pt(v,k,.16),...pt(v,k,-.16));
  }
  for(const side of [1,-1]) {
    const h=side===1?a:a+Math.PI;
    const [cx,,cz]=pt(-.65,0,side*.20);
    for(let i=0;i<shape.length;i++) {
      const [u,y]=shape[i],[v,k]=shape[(i+1)%shape.length];
      b.triangle(enamel,...pt(0,6.52,side*.16),...pt(u,y,side*.16),...pt(v,k,side*.16));
      if(ultra) stroke(b,x+s*.175*side,0,z+c*.175*side,h,u*side,y,v*side,k,.065,0xffb046,.5);
    }
    // Hand-drawn looped C and rising baseline. Keep the counter of each letter open.
    const word=[
      [1.44,1.35,1.54,1.65,1.37,1.81,1.01,1.73,.61,1.45,.26,.94,.11,.51,.16,.23,.35,.1,.68,.17,1.24,.68],
      [1.95,.96,1.7,1.04,1.45,.86,1.31,.56,1.4,.37,1.65,.4,1.89,.67,1.95,.96,2.02,.79,2.26,.84],
      [2.38,1.06,2.16,.44,2.57,.98,2.74,1.05,2.78,.91,2.62,.48,3.01,1.03,3.2,1.07,3.22,.92,3.08,.58,3.2,.51,3.46,.75],
      [3.48,.77,3.9,.98,3.91,1.09,3.74,1.15,3.52,.95,3.45,.68,3.61,.54,3.89,.62,4.28,.94],
      [4.55,1.48,4.16,.72,4.22,.59,4.41,.65,4.69,.89],[4.04,1.23,4.87,1.29],
      [5.25,1.16,5.05,1.23,4.84,1.07,4.69,.79,4.78,.65,5.01,.75,5.32,1.22,5.17,.83,5.25,.71,5.6,.89],
    ];
    for(const line of word)for(let j=2;j<line.length;j+=2)
      stroke(b,cx,6.04,cz,h,line[j-2]*.88-2.58,line[j-1]*.75,line[j]*.88-2.58,line[j+1]*.75,.112,0xff7829,1.08);
    letters(b,'DINER',cx,5.87,cz,h,2.76,.39,0xffeebd);
  }
  // Tall tapered struts, bolted into the same planter as the star standard.
  for(const u of [-2.07,-.79]) {
    const [bx,,bz]=pt(u,0,0);
    b.box(bx,2.99,bz,.19,6,.25,a,cream);
  }
  const [sx,,sz]=pt(-.56,0,0);
  b.box(sx,8.1,sz,.067,1.82,.067,a,bronze);
  for(let i=0;i<8;i++){
    const angle=i*Math.PI*.25, r=i%2 ? .65 : 1, u=Math.sin(angle)*r,y=8.95+Math.cos(angle)*r;
    stroke(b,sx,0,sz,a,0,8.95,u,y,.066,0xffcb63,.84);
    if(ultra)b.box(sx+c*u,y,sz-s*u,.13,.13,.13,a,-0xffdf92);
  }
  b.box(sx,8.95,sz,.34,.34,.26,a,-0xffc252);
  b.glints.push({x,z,y:5.92,colour:0xff9037,width:.88,reach:16});
}

// The folded plate is continuous along the valley. The soffit follows the
// folds all the way to the high corner. No invisible underside in the car.
function roof(b:Batch,x:number,z:number,peak:number,ultra:boolean) {
  const coords=[[-14.2,-13.5,4.95],[-4,-13.5,4.26],[13.6,-13.5,4.72],
    [-16,14.3,peak],[-4,14.3,4.41],[13.6,14.3,4.87]];
  const v=(i:number,depth:number)=>[x+coords[i][0],coords[i][2]-depth,z+coords[i][1]];
  for(const i of [0,1]){
    b.quad(0x945644,...v(i,0),...v(i+3,0),...v(i+4,0),...v(i+1,0));
    b.quad(0xc28b58,...v(i,.29),...v(i+1,.29),...v(i+4,.29),...v(i+3,.29));
    b.code(1,2250);
  }
  const sides=[0,3,4,5,2,1,0];
  for(let i=0;i<6;i++){
    const j=sides[i],k=sides[i+1];
    b.quad(coral,...v(j,.29),...v(k,.29),...v(k,0),...v(j,0));
    b.code(1,2510);
    if(ultra) {
      b.quad(cream,...v(j,.316),...v(k,.316),...v(k,.29),...v(j,.29));
      b.quad(0x6e3726,...v(j,0),...v(k,0),...v(k,-.065),...v(j,-.065));
    }
  }
  // Oblique two-sided V supports carry the projecting nose.
  for(const q of [-10.9,2.2,11.74]) {
    const center=x-13.6;
    for(const side of [-1,1]){
      const end=side*1.76;
      // Height of the supporting roof triangle at the end of this strut.
      const t=(q+end+13.5)/27.8;
      const y=4.95+(peak-4.95)*t-.29+(-.6-1.8*t)*.12+.046;
      for(const dx of [-.094,.094])
        b.quad(cream,center+dx,0,z+q-.105,center+dx,0,z+q+.105,center+dx,y,z+q+end+.105,center+dx,y,z+q+end-.105);
      for(const dz of [-.105,.105])
        b.quad(0xdbba8c,center-.094,0,z+q+dz,center+.094,0,z+q+dz,center+.094,y,z+q+dz+end,center-.094,y,z+q+dz+end);
    }
  }
  if(ultra) for(let k=0;k<9;k++) {
    const u=-11.7+2.92*k;
    b.box(x-13.28,4.54+.029*(u+12),z+u,.32,.105,.32,0,-0xffdd98);
    const h=u<-4?4.065+(-4-u)*.134:4.065+(u+4)*.026;
    b.box(x+u,h,z+12.75,.24,.11,.24,0,-0xffe6b0);
  }
}

function pier(w:Wall,mid:number,ultra:boolean) {
  // Recessed mortar behind staggered rock. Only exposed faces need joints.
  w.box(mid,2.87,-.1,1.48,5.82,.78,0x765743);
  w.box(mid,5.8,-.1,1.61,.1,.87,0x946544);
  if(ultra) w.b.near(()=>{
    const tones=[0xc29068,0xa97955,0xb78561,0xd7ae86,0xb07650];
    for(let row=0;row<17;row++) {
      const n=row%3===0?2:3,cut=.5+Math.sin(row*27)*.13;
      for(let i=0;i<n;i++){
        const left=i===0?0:i===1?cut*2/n:2/n,right=i+1===n?1:i===0?cut*2/n:2/n;
        const lo=.34*row+.014,hi=lo+.318;
        const a=mid+(left-.5)*1.46+.01,r=mid+(right-.5)*1.46-.01;
        w.face(a,r,lo,hi,.3+((row+i)%3)*.008,tones[(row*3+i)%5]);
        w.b.tone(.73,.72,1,.96);
      }
    }
  });
}

// A walk-up window in Cometa's east return. Cut both openings out of
// the wall. The recessed glass sees the same room as the long panes.
function pickup(w:Wall,end:number) {
  const b=w.b, sand=0xdeb587, post=(u:number,y:number,h:number,d:number,t:number,color:number)=>
    b.quad(color,w.X(u,d),y,w.Z(u,d),w.X(u,t),y,w.Z(u,t),w.X(u,t),h,w.Z(u,t),w.X(u,d),h,w.Z(u,d));
  const shelf=(l:number,r:number,y:number,d:number,t:number,color:number)=>
    b.quad(color,w.X(l,d),y,w.Z(l,d),w.X(l,t),y,w.Z(l,t),w.X(r,t),y,w.Z(r,t),w.X(r,d),y,w.Z(r,d));
  for(const [l,r] of [[0,.53],[1.67,2.10],[4.54,end]])w.face(l,r,-.105,3.94,0,sand);
  for(const [l,r] of [[.53,1.67],[2.10,4.54]]){
    w.face(l,r,2.24,3.94,0,sand);
    for(const u of [l,r])post(u,l<1?-.08:.98,2.24,-.12,.057,bronze);
    shelf(l,r,2.24,-.12,.057,bronze);
  }
  w.face(2.10,4.54,-.105,.98,0,0xc25c38);
  // Continue the skirt up to each jamb, leaving the doorway clear.
  for(const [l,r] of [[0,.53],[1.67,w.width]]){
    w.face(l,r,-.06,.48,.057,0x916149);
    shelf(l,r,.48,0,.057,0xb5845d);
  }
  for(const u of [0,w.width])post(u,-.06,.48,0,.057,0x916149);
  w.face(.53,1.67,-.087,1.34,-.12,enamel);
  w.face(.53,1.67,2.04,2.24,-.12,enamel);
  for(const u of [.53,1.53])w.face(u,u+.14,1.34,2.04,-.12,enamel);
  w.pane(.67,1.53,1.34,2.04,0,15,true,true);
  w.face(.59,1.61,-.065,.31,-.109,0xac967a);
  w.face(1.46,1.51,.83,1.23,-.043,cream);
  for(const y of [.85,1.21])shelf(1.46,1.51,y,-.12,-.043,bronze);
  // Sliding sash and a folded metal counter with a deep return.
  w.pane(2.10,4.54,.98,2.24,0,18,true,true);
  w.face(3.24,3.30,.98,2.24,-.05,bronze);
  w.face(2.10,4.54,2.16,2.24,-.045,bronze);
  shelf(2.04,4.60,.98,-.12,.51,cream);
  w.face(2.04,4.60,.87,.98,.51,enamel);
  shelf(2.04,4.60,.87,0,.51,bronze);
  for(const u of [2.04,4.60])post(u,.87,.98,0,.51,enamel);
  // A slim upswept visor. Return the enamel around both tips.
  w.face(.19,4.84,2.59,2.89,0,coral,1.06);
  w.face(.19,4.84,2.43,2.73,0,0xa16638,1.06);
  w.face(.19,4.84,2.73,2.89,1.06,coral);
  b.code(1,2440);
  for(const u of [.19,4.84]){
    const p=(d:number,y:number)=>[w.X(u,d),y,w.Z(u,d)];
    b.quad(cream,...p(0,2.43),...p(1.06,2.73),...p(1.06,2.89),...p(0,2.59));
  }
  w.face(.19,4.84,2.723,2.759,1.071,cream);
  w.face(.27,4.76,2.671,2.713,.89,-0xffde97,1.035);
  for(const u of [.34,4.69]){
    // Fold each brace into an angle iron, from the wall to the soffit.
    w.face(u-.036,u+.036,2.04,2.698,0,enamel,.922);
    const x=u+(u<1 ? .036 : -.036), p=(d:number,y:number)=>[w.X(x,d),y,w.Z(x,d)];
    b.quad(bronze,...p(0,2.04),...p(0,1.97),...p(.922,2.628),...p(.922,2.698));
  }
  b.pad(w.X(.84,1.02),w.Z(.84,1.02),9.17,2.42,w.a,0xc6a982);
  b.uplight(10,24);
}

function windowRow(w:Wall,lo:number,hi:number,ultra:boolean) {
  const n=Math.max(1,Math.round((hi-lo)/3.15)), step=(hi-lo)/n, b=w.b;
  if(!ultra) {
    // One uninterrupted tilted ribbon on the outer low-cost shell.
    // Real reveals, tables and fittings belong to the Ultra interior.
    w.face(lo,hi,-.095,.55,0,0xcd9873);
    w.face(lo,hi,3.63,4.06,0,bronze);
    w.pane(lo,hi,.55,3.63,.008,11,true,true,.24);
    for(let j=0;j<n;j++) {
      const u=lo+step*j;
      w.face(u,u+.08,.55,3.63,.016,cream,.256);
    }
    return;
  }
  w.box((lo+hi)/2,.229,-.12,hi-lo,.55,.33,0xcfa17b);
  w.box((lo+hi)/2,.516,0,hi-lo,.086,.31,cream);
  w.box((lo+hi)/2,3.81,0,hi-lo,.44,.38,bronze);
  w.face(lo,hi,3.82,4.06,-.21,0x81543a);
  for(let j=0;j<n;j++){
    const a=lo+j*step,r=a+step,m=(a+r)/2;
    w.pane(a,r,.55,3.63,0,12+j%2,true,true,.24);
    if(ultra){
      // Warm pendants and red banquettes below the leaning glass.
      w.box(m,3.24,.17,.022,.72,.024,bronze);
      w.box(m,2.87,.17,.30,.16,.18,-0xffdda1);
      w.box(m,2.97,.17,.14,.068,.13,bronze);
      w.face(a+.09,r-.09,.563,.93,.003,0xa03222);
      w.face(a+.09,r-.09,.93,.99,.013,0xefb580);
      // Continuous transom. Keep the bay corners for lighting, omit
      // the two buried caps where each pair of neighbouring bars met.
      const d=-.0235,t=.1615,y=2.5025,h=2.5575;
      w.face(a,r,y,h,t,cream);
      w.face(r,a,y,h,d,cream);
      const p=(u:number,q:number,k:number)=>[w.X(u,q),k,w.Z(u,q)];
      b.quad(cream,...p(a,d,h),...p(a,t,h),...p(r,t,h),...p(r,d,h));
      if(j===0)b.quad(cream,...p(a,d,y),...p(a,t,y),...p(a,t,h),...p(a,d,h));
      if(j===n-1)b.quad(cream,...p(r,t,y),...p(r,d,y),...p(r,d,h),...p(r,t,h));
    }
  }
  for(let j=0;j<=n;j++){
    const u=lo+step*j;
    w.face(u-.054,u+.054,.53,3.65,.044,cream,.284);
    if(ultra) for(const d of [-.054,.054]) {
      const x=u+d;
      b.quad(bronze,w.X(x,-.13),.53,w.Z(x,-.13),w.X(x,.044),.53,w.Z(x,.044),
       w.X(x,.284),3.65,w.Z(x,.284),w.X(x,.11),3.65,w.Z(x,.11));
    }
  }
}

export function diner(b:Batch,lot:Lot,ultra:boolean) {
  const x=lot.x/10,z=lot.z/10;
  // A recess for the double entrance in the west front. Keep both returns,
  // even in Retro. The long second front looks straight out on Orangewood.
  for(let j=0;j<lot.p.length/2;j++){
    const w=edge(b,lot,j), r=w.width;
    // Close the gables along both folds. The four vertices of a rectangular
    // fascia need not have the same height, and the low point is interior.
    const u=Math.max(0,Math.min(r,(x-4-w.x)/w.c)), base=j===4?3.83:3.94;
    const rise=(v:number)=>{
      const t=(w.Z(v,0)-z+13.5)/27.8, span=w.X(v,0)-x+4;
      return 4.26+t*.15-.235+(span<0 ? -span*(.69+t*1.0)/(10.2+1.8*t):span*.026);
    };
    for(const [a,k] of [[0,u],[u,r]])if(k-a>.001)
      b.quad(0x835136,w.X(a,0),base,w.Z(a,0),w.X(k,0),base,w.Z(k,0),
        w.X(k,0),rise(k),w.Z(k,0),w.X(a,0),rise(a),w.Z(a,0));
    if(!ultra && (j===0 || j===7)){
      w.face(0,r,-.07,3.94,0,cream);
      w.pane(r*.27,r*.73,.65,3.26,.177,5,true,true);
      continue;
    }
    if(j===4) {
      const m=r/2;
      w.doors(m,0,17,ultra);
      w.pane(m-.9,m+.9,2.30,3.62,0,18,true,true);
      windowRow(w,0,m-.9,ultra);windowRow(w,m+.9,r,ultra);
      w.box(m,3.99,0,1.84,.78,.45,bronze);
      w.box(m,3.36,.87,r,.15,2.35,coral);
      w.box(m,3.255,1.88,r-.17,.064,.085,-0xffcc7c);
      w.box(m,.012,1.65,r,.13,3.55,0xcbad8b);
    } else if(j===6||j===2||j===1) {
      if(j===2) windowRow(w,0,r,ultra);
      else {
        const mid=j===1?r*.61:3.38;
        windowRow(w,0,mid-.71,ultra);
        windowRow(w,mid+.71,r,ultra);
        pier(w,mid,ultra);
      }
    } else {
      if(j===0||j===7) {
        const s=Math.min(5,r*.25);
        if(j===0)pickup(w,s);
        else w.face(0,s,-.07,3.94,0,0xdeb587);
        w.face(r-s,r,-.07,3.94,0,0xdeb587);
      } else w.face(0,r,-.07,3.94,0,0xdeb587);
      b.tone(.7,.7,1,.84);
      if(j!==0)w.box(r*.5,.21,.002,r,.54,.11,0x916149);
      if(j===0||j===7){
        const s=Math.min(5,r*.25);
        windowRow(w,s,r-s,ultra);
        if(ultra) {
          if(j===7){
            w.box(1.1,1.09,.07,1.04,2.2,.16,enamel);
            w.box(1.4,1.04,.18,.17,.04,.1,cream);
          }
          w.box(r-1,2.12,.08,.13,4.4,.19,bronze);
          w.box(r-1.8,1.39,.13,.54,.74,.25,0xb1a695);
          w.box(r-1.8,2.86,.082,.067,2.35,.09,0x8f7455);
        }
      }
    }
  }
  roof(b,x,z,lot.h/10,ultra);
  // Two blades of the kitchen exhaust above the low roof.
  // The lid overlaps the case by 2 cm. Only the four sides are visible.
  if(ultra) {
    const v=[[5.91,-7.66],[5.91,-6.34],[8.09,-6.34],[8.09,-7.66]];
    for(let i=0;i<4;i++){
      const [a,c]=v[i],[d,e]=v[(i+1)%4];
      b.quad(0xa69e8d,x+a,4.195,z+c,x+d,4.195,z+e,x+d,5.345,z+e,x+a,5.345,z+c);
    }
  } else b.box(x+7,4.77,z-7,2.18,1.15,1.32,0,0xa69e8d);
  b.box(x+7,5.37,z-7,2.32,.09,1.49,0,0x776d58);
  const bx=x-20.5,bz=z+.78;
  blade(b,bx,bz,ultra);
  b.box(bx,.17,bz,4.8,.42,1.64,-.77,0xd4a379);
  b.box(bx,.38,bz,4.57,.068,1.43,-.77,0x765141);
  if(ultra) for(let k=-2;k<=2;k++){
    const xx=bx+.61*k,zz=bz+.6*k;
    for(let i=0;i<10;i++) {
      const a=i*2.4+k, spread=.32+Math.abs(Math.sin(i))*.4;
      b.triangle(i%2?0x70883d:0x556e43,xx-.16,.39,zz+.12,xx+.16,.39,zz-.12,
        xx+Math.sin(a)*spread,1.62-spread+.09*(i%3),zz+Math.cos(a)*spread);
    }
  }
  b.lamps.push({x:x-13,z:z+4},{x:x-9,z:z+12.5},{x:bx,z:bz});
}

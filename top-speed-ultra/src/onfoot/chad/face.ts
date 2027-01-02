// Local dimensions are millimetres, like the portrait sculpt. The lips and
// mouth lining use the existing Portrait material and its plain UV island.
import type * as THREE from 'three';
import type {Surface, Level} from './mesh';
import {g,irisU,irisV,eyeAxis,lidHeight,lipSeam,portrait,step,tau} from './sculpt';

export const MOODS=['calm','smirk','laugh','focus','annoyed','surprised','pain','tired'] as const;
export const VISEMES=['rest','mbp','fv','th','dt','kg','ch','s','l','ah','ee','oh','oo'] as const;
export type Mood=typeof MOODS[number];
export type Viseme=typeof VISEMES[number];

// Gape, lateral stretch per side, protrusion, lift of both corners,
// unilateral lift, cheek, brow, inner brow, relative eye opening, show teeth.
// At rest the tiny asymmetric smile comes from the sculpt itself.
const expression:Record<Mood,number[]>={
  calm:     [0,0,0,0,0,0,0,0,1,0],
  smirk:    [0,.31,0,.53,1.39,1.5,-.21,-.29,.963,0],
  laugh:    [12,3.8,0,4.3,.5,3.4,1.6,-.9,.73,1],
  focus:    [0,-.3,.2,-.6,0,.2,-1.1,-1.2,.79,0],
  annoyed:  [0,-.5,.1,-1.9,-.45,.2,-1.6,-2.7,.73,0],
  surprised:[10,-3.5,1.6,-.8,0,.35,3.9,1.35,1.18,.32],
  pain:     [3.7,2,.15,-2.2,1.05,2.7,-2,2.6,.38,.95],
  tired:    [1.25,-.6,.2,-1,.4,-.65,-.9,.9,.54,.04],
};
// Aperture, stretch, protrusion, upper incisors, tongue, lower lip tuck.
// Bilabial closure and lip-to-tooth contact must beat even a laugh.
const speech:Record<Viseme,number[]>={
  rest:[0,0,0,0,0,0], mbp:[0,-1,1.2,0,0,1.2], fv:[2.6,.75,.1,1,0,2],
  th:[4.3,.4,.4,.76,1,0], dt:[3,.95,0,.77,.67,0], kg:[6.3,.5,0,.42,.1,0],
  ch:[3.9,-1.6,2.3,.79,.2,0], s:[1.75,2,0,.98,.12,0], l:[6.6,1,0,.71,.91,0],
  ah:[13.5,1,.2,.4,.18,0], ee:[4.6,3.3,0,.85,.15,0],
  oh:[9.4,-4.3,2.7,.21,0,0], oo:[4.35,-5.5,4,.06,0,0],
};
const vRow=[0,.085,.23,.42,.57,.62,.83,.95,1];
const depth=[0,1.6,3.1,5.25,3.2,1.55,1.55,1.12,0];
const paint=[0x622e25,0x481a16,0x954939,0x300f0d,0x2c110c,0xc6af95,0xe1d3bc,0x6b3127,0x562620];
const square=(x:number)=>x*x;
const aperture=(t:number)=>Math.max(0,1-t*t);
// The upper lid travels further than the lower. Both arrive at the
// same shallow arc between the two original corners of the eye.
const closedLid=(t:number)=>eyeAxis(t)-1.03*aperture(t);

// Columns along the same eyelid share one curve across every row and
// both eyes. Keep the static profile in doubles so the live pose rounds
// only once, when it writes the display buffer.
function eyeColumns(width:number){
  return Array.from({length:width},(_,i)=>{
    const t=2*i/(width-1)-1;
    return {span:aperture(t),line:closedLid(t),lo:lidHeight(t,0),hi:lidHeight(t,1),
      side:t*14.99+.62,corner:1-.35*step(.26,.97,t),inner:step(-.63,-.97,t)};
  });
}
const nearEye=eyeColumns(33),smallEye=eyeColumns(13),lidProfile=eyeColumns(17);

// Split a single existing row at the lip seam. Both lip borders and the
// receding lining have exactly the same end points, including in a profile.
export function mouth(s:Surface,q:Level){
  if(q==='far')return;
  const skin=s.ranges.find(r=>r.part==='skin');
  if(!skin)throw Error('Chad needs the portrait surface before the mouth');
  let stride=1;
  while(s.uv[2*(skin.start+stride)+1]===s.uv[2*skin.start+1])stride++;
  const center=skin.start+Math.floor(stride/2);
  const h=(i:number)=>226*s.uv[2*i+1];
  let mid=center;
  while(h(mid+stride)<44.4)mid+=stride;
  if(Math.abs(h(mid+stride)-44.4)<Math.abs(h(mid)-44.4))mid+=stride;
  const seam=h(mid);
  let half=1;
  while(1000*s.p[(mid+half)*3]<22.6)half++;
  const lo=mid-half,hi=mid+half,n=2*half;
  // Ease the surrounding quads into the curved smile. Reproject the
  // pigment with the surface, so the natural lip line still sits on it.
  for(let i=skin.start;i<skin.end;i++){
    const y=h(i),x=s.p[3*i]*1000;
    if(Math.abs(y-seam)>11||Math.abs(x)>31||s.p[3*i+2]<.065)continue;
    const a=s.uv[i*2], d=(lipSeam(x)-seam)*step(31,24,Math.abs(x))*step(11,0,Math.abs(y-seam));
    const p=portrait((a-.5)*tau,y+d);
    s.uv[i*2+1]=(y+d)/226;
    for(let j=0;j<3;j++)s.p[i*3+j]=p[j]*.001;
  }
  const upper=s.p.length/3;
  for(let i=lo;i<=hi;i++){
    const k=3*i, gap=.065*aperture((i-mid)/half);
    // The two facing surfaces occlude the crease even in hard sidelight.
    s.c[k]=s.c[k+1]=s.c[k+2]=.71;
    s.point([s.p[k]*1000,s.p[k+1]*1000+gap,s.p[k+2]*1000],0xdddddd,[s.uv[i*2],s.uv[i*2+1]]);
    s.p[k+1]-=gap*.001;
  }
  s.mark('upper lip',upper);
  s.ranges.push({part:'lower lip',start:lo,end:hi+1});
  const next=skin.start+(Math.floor((mid-skin.start)/stride)+1)*stride;
  const above=(i:number)=>i>=next&&i<next+stride;
  for(let j=0;j<s.i.length;j+=3){
    if(!above(s.i[j])&&!above(s.i[j+1])&&!above(s.i[j+2]))continue;
    for(let k=j;k<j+3;k++)if(s.i[k]>lo&&s.i[k]<hi)s.i[k]=upper+s.i[k]-lo;
  }
  // Two strips of enamel with shallow spacing at the incisors, a recessed
  // throat and a lower tongue. The ends taper to the two commissures.
  s.patch('oral',n,vRow.length-1,(u,v)=>{
    const row=Math.round(v*8),col=Math.round(u*n),i=(lo+col)*3;
    const x=s.p[i]*1000,w=aperture(2*u-1),edge=(row===5||row===6)?.19*Math.cos(x*tau/7.8):0;
    return [x,s.p[i+1]*1000+.13*vRow[row]*w,s.p[i+2]*1000-w*(depth[row]+edge)];
  },(_u,v)=>paint[Math.round(v*8)],false,false);
}

type Ranges=Surface['ranges'];
const still=[0,0] as const;
const unit=(x:number)=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
const signed=(x:number)=>Number.isFinite(x)?Math.max(-1,Math.min(1,x)):0;

/** Attach before posing or skinning. Gaze is normalized [right, up] in the
 *  head's local axes. Speech strength is a weight, not a time value. */
export function attachFace(group:THREE.Group){
  const mesh=group.getObjectByName('Portrait') as THREE.Mesh|undefined;
  if(!mesh)throw Error('Missing Chad portrait');
  const geo=mesh.geometry,ranges=geo.userData.ranges as Ranges;
  const find=(part:string)=>ranges.find(r=>r.part===part);
  const skin=find('skin')!, lower=find('lower lip'),upper=find('upper lip'),oral=find('oral');
  // Set a forward facing enamel normal. At rest the mouth is only 0.13 mm
  // wide and its recess otherwise bakes near-horizontal normals into a smile.
  if(oral){
    const n=geo.getAttribute('normal');
    for(let i=oral.start;i<oral.end;i++)n.setXYZ(i,0,.04,.9992);
    n.needsUpdate=true;
  }
  const position=geo.getAttribute('position') as THREE.BufferAttribute;
  const color=geo.getAttribute('color') as THREE.BufferAttribute;
  const p=position.array,c=color.array,base=new Float32Array(p),original=new Float32Array(c);
  const uv=geo.getAttribute('uv') as THREE.BufferAttribute;
  const pitch=lower?lower.end-lower.start:0;
  const eyes=ranges.filter(r=>r.part==='eye'),lids=ranges.filter(r=>r.part==='lid');
  const eyeUV=eyes.map(({start,end})=>uv.array.slice(start*2,end*2));
  // Fixed coefficients per affected point. Per-frame work is a linear blend,
  // never a mesh rebuild. The mandible carries the underside cap and beard.
  const coefficients:number[]=[];
  function weight(i:number,side=0){
    const ix=i*3,x=base[ix]*1000,y=base[ix+1]*1000,z=base[ix+2]*1000;
    if(z<0||y>156)return;
    const ax=Math.abs(x),front=step(0,78,z),delta=y-lipSeam(x);
    const near=g(delta,12)*step(41,22,ax)*front;
    const jaw=step(51,31,y)*step(-1,68,z);
    const corner=g(ax-23,11)*g(delta,13)*front;
    const cheek=g(ax-35,18)*g(y-81,17)*front;
    const brow=g(ax-28,23)*g(y-126,8)*front;
    const lip=side || (delta>0?1:-1);
    const gate=aperture(x/22.55)*g(delta,13)*front;
    if(Math.max(jaw,near,corner,cheek,brow)<.0001)return;
    coefficients.push(ix,x/24*near,near,corner,corner*step(-6,18,x),cheek,brow,brow*step(38,10,ax),
      (lip>0?.26:-.74)*gate-.64*jaw*(1-gate),-.108*jaw,lip<0?near*step(22,12,ax):0);
  }
  if(lower&&upper){
    for(let i=skin.start;i<skin.end;i++)weight(i,i<lower.end?-1:1);
    let ring=skin.start+1;
    while(uv.getX(ring)>uv.getX(ring-1))ring++;
    for(let i=skin.end;i<=skin.end+ring-skin.start;i++)weight(i);
    for(let i=upper.start;i<upper.end;i++)weight(i,1);
    const hair=find('whiskers');
    if(hair)for(let i=hair.start;i<hair.end;i++)weight(i);
  }
  const w=new Float32Array(coefficients);
  let dead=false,lastMood='',lastV='',lastS=-1,lastBlink=-1,lastX=2,lastY=2;
  function pose(mood:Mood='calm',viseme:Viseme='rest',strength=0,blink=0,gaze:readonly number[]=still){
    if(dead||!eyes.length)return;
    const a=expression[mood]??expression.calm,b=speech[viseme]??speech.rest;
    const s=viseme==='rest'?0:unit(strength),close=unit(blink),gx=signed(gaze[0]),gy=signed(gaze[1]);
    const fresh=lastMood!==mood;
    const reshape=fresh||lastBlink!==close;
    const speaking=lower&&upper&&oral&&(fresh||lastV!==viseme||lastS!==s);
    if(speaking){
      const gap=a[0]*(1-s)+b[0]*s, stretch=a[1]*(1-.8*s)+b[1]*s, pout=a[2]*(1-s)+b[2]*s;
      const teeth=a[9]*(1-s)+b[3]*s, tongue=b[4]*s, tuck=b[5]*s;
      for(let k=0;k<w.length;k+=11){
        const j=w[k];
        p[j]=base[j]+.001*stretch*w[k+1];
        p[j+1]=base[j+1]+.001*(a[3]*w[k+3]+a[4]*w[k+4]+a[5]*w[k+5]+a[6]*w[k+6]+a[7]*w[k+7]+gap*w[k+8]);
        p[j+2]=base[j+2]+.001*(pout*w[k+2]+gap*w[k+9]-tuck*w[k+10]+.48*a[5]*w[k+5]);
      }
      // The exported bind mesh needs room for the nine lining rows.
      // Bring the relaxed edges together in the pose, before fitting the
      // lining, so pinpoints of the inner lip cannot show in the smile.
      const contact=.000048*(1-step(0,.8,gap));
      for(let col=0;col<pitch;col++){
        const lo=3*(lower.start+col),hi=3*(upper.start+col),t=2*col/(pitch-1)-1,span=aperture(t);
        p[lo+1]+=contact*span;
        p[hi+1]-=contact*span;
        const length=Math.max(0,p[hi+1]-p[lo+1]);
        const incisor=teeth*step(.86,.46,Math.abs(t))*step(.0004,.002,length);
        const tip=tongue*span;
        for(let row=0;row<9;row++){
          const j=3*(oral.start+row*pitch+col);
          const v=vRow[row]+(row===2?.25*tip:row===3?.095*tip:row===5?.13*(1-incisor):0);
          p[j]=p[lo]+(p[hi]-p[lo])*v;
          p[j+1]=p[lo+1]+length*v;
          p[j+2]=p[lo+2]+(p[hi+2]-p[lo+2])*v+base[j+2]-base[lo+2]+(row===2?.0026*tip:0);
          if(row===5||row===6){
            const lit=incisor*(.94-.11*Math.cos(1000*base[lo]*tau/7.8));
            for(let u=0;u<3;u++)c[j+u]=original[j+u]*lit+original[j+u-2*pitch*3]*(1-lit);
          }
        }
      }
      lastV=viseme;lastS=s;
    }else if(!fresh&&lastBlink===close&&lastX===gx&&lastY===gy)return;
    if(fresh||lastBlink!==close||lastX!==gx||lastY!==gy){
      const opened=(1-close)*a[8];
      for(let eye=0;eye<eyes.length;eye++){
        const r=eyes[eye],sign=Math.sign(base[3*r.start]),width=r.end-r.start>100?33:13;
        const curve=width===33?nearEye:smallEye;
        // His smile lifts one cheek. The eye above it narrows a touch.
        const open=Math.max(.012,opened*(mood==='smirk'&&sign>0?.963:1));
        for(let i=r.start;i<r.end;i++){
          const j=i*3,{span,line,side,corner,inner,lo,hi}=curve[(i-r.start)%width];
          const y=line+(1000*base[j+1]-line)*open;
          if(reshape){
            p[j+1]=y*.001;
            p[j+2]=base[j+2]-.003*span*(1-open);
          }
          // The iris moves behind the lids. A blink occludes it instead of
          // shrinking it into a horizontal dash.
          const dx=side*sign-4.65*gx,dy=y-110.62-2.3*gy;
          uv.setXY(i,irisU(dx),irisV(dy));
          const shine=step(2.41,.11,square(dx+1.41)+square(dy-.34));
          // Leave the shadow on the lid while the iris moves underneath.
          const lowerRim=step(.0,1.27,y-lo);
          // A cooler bounce along the lower iris. Keep the whites
          // and pupil independent of the change of colour.
          const radius2=square(dx)+square(dy);
          const iris=step(5,10,radius2)*step(32,20,radius2)*step(1.5,-1.4,dy);
          const lit=(.19+.70*step(.25,2.42,hi-y))*(.29+.71*span)*(.79+.21*lowerRim)*corner;
          // The tear duct belongs to the inner corner, even at full gaze.
          c[j]=lit*(1+.13*iris)+.43*shine+.13*inner;
          c[j+1]=lit*(.91+.045*span-.54*inner+.26*iris)+.46*shine;
          c[j+2]=lit*(.86+.047*span-.51*inner+.32*iris)+.49*shine;
        }
        if(reshape)for(let side=0;side<2;side++){
          const lid=lids[eye*2+side];
          if(!lid)continue;
          const ring=(lid.end-lid.start)/17;
          for(let i=lid.start;i<lid.end+2;i++){
            const id=i<lid.end?Math.floor((i-lid.start)/ring):i===lid.end?0:16;
            const j=i*3,{lo,hi,line,span}=lidProfile[id];
            p[j+1]=base[j+1]+.001*((side?hi:lo)-line)*(open-1);
            // Bury the lower crease as the upper lid covers it.
            p[j+2]=base[j+2]-.001*(side?.49:1.44)*span*(1-open);
          }
        }
      }
      uv.clearUpdateRanges();
      for(const r of eyes)uv.addUpdateRange(2*r.start,2*(r.end-r.start));
      uv.needsUpdate=true;
      lastMood=mood;lastBlink=close;lastX=gx;lastY=gy;
    }
    if(reshape||speaking)position.needsUpdate=true;
    color.needsUpdate=true;
  }
  function dispose(){
    if(dead)return;
    for(let i=0;i<eyes.length;i++)uv.array.set(eyeUV[i],eyes[i].start*2);
    uv.needsUpdate=true;
    p.set(base);c.set(original);position.needsUpdate=true;color.needsUpdate=true;dead=true;
  }
  return {pose,dispose};
}

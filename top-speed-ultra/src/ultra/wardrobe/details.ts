import * as T from 'three';
import { B } from '../../onfoot/people/body';
import type { Layout } from '../../onfoot/blocky/figure';
import type { MeshBuild, BoxOpts, V3 } from '../../onfoot/blocky/geo';
import type { Look } from '../../onfoot/blocky/spec';

const ruby = 0x770e24, gold = 0xe8bd78, pearl = 0xfff8ee;
const rot = (a:number) => new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a);

// Add the fitted trim to the existing skinned blocks. All sizing is in the
// wearer's measurements, down to the bell of the skirt and the glove cuff.
export function details(m:MeshBuild, l:Look, y:Layout, lod:number, fz:number, armAngle:number, bag:boolean) {
  if (!l.pieces) return;
  const {top, bottom, shoes, gloves} = l.pieces;
  const {H,W,tw,td,waistY:waist,hipY:hip,shoulderTop:hi} = y;
  const tee = top === 'ivory_tee_steel_wave', navy = top === 'navy_bomber_cobalt_wave';
  const prism = top === 'prism_moto', silver = top === 'silver_race_jacket';
  const classic = top === 'black_crown_bomber', muse = top === 'muse_ivory_jacket';
  const box = (b:number, p:V3, size:V3, hex:number, opt:BoxOpts={}) =>
    m.box(b,p,size,hex,{seg:0,...opt});
  const gem = (b:number, p:V3, width:number, hex:number) =>
    box(b,p,[width,width,width*0.64],hex,{rough:0.22,r:width*0.42,seg:lod===0?1:0});
  const stripe = (b:number, x:number, y:number, width:number, height:number, angle:number, color:number, z=fz+0.007) =>
    box(b,[x,y,z],[width,height,0.006],color,{q:rot(angle),rough:0.45});

  if (tee || navy) {
    // Two offset wave crests across the front of the tee. Carry the one
    // cobalt wave around the bomber and break it along the centre zip.
    const n = lod === 2 ? 8 : 18, dx = tw*0.88/n;
    for (let i=0;i<n;i++) {
      const x = (i-(n-1)/2)*dx, a = x/tw*Math.PI*2;
      const wave = hi-H*(tee?0.16:0.13)+H*0.024*Math.sin(a);
      const tilt = Math.atan(0.024*H*Math.cos(a)*Math.PI*2/tw);
      stripe(B.chest,x,wave,dx*1.18,H*0.047,tilt,tee?0x586f8b:0x134fff,fz+0.007+0.0001*i);
      if (tee) stripe(B.chest,x,wave+0.044*H,dx*1.18,0.022*H,tilt,0xbac3c7,fz+0.007+0.0001*i);
      else stripe(B.chest,x,wave,dx*1.18,H*0.047,tilt,0x134fff,-td/2-0.003-0.0001*i);
    }
  }
  if (muse) {
    box(B.chest,[0,(hi+waist)/2-0.012,fz+0.01],[tw*0.43,hi-waist-0.013,0.018],ruby,{taperX:[1.2,0.61]});
    for(let k=0;k<3;k++) stripe(B.chest,0,waist+(0.05+k*0.06)*H,tw*0.44,0.034*H,0.28,0xa11d3b,fz+0.023+k*0.001);
    box(B.hips,[0,hip+0.06*H,0],[y.thip+0.016,H*0.134,td+0.01],bottom==='muse_wrap_skirt_tights'?ruby:l.bottom?.color??ruby,{taperX:[1,Math.min(1,y.twaist/y.thip)+0.03]});
  }
  if (classic || muse) {
    for (const sd of [-1,1]) stripe(B.chest,sd*tw*0.115,hi-0.049*H,tw*0.36,0.006*H,sd*0.81,muse?gold:0xd5dcea,fz+0.031);
    gem(B.chest,[0,hi-0.102*H,fz+0.036],H*(muse?0.025:0.038),muse?gold:0xc6cad2);
    gem(B.chest,[0,hi-0.102*H,fz+0.051],H*(muse?0.016:0.023),muse?ruby:0xf8faff);
  }
  if (bottom==='muse_wrap_skirt_tights') {
    box(B.hips,[0,hip+0.037*H,0],[y.thip*1.25,0.176*H,td*1.23],ruby,{taperX:[1,0.8],taperZ:[1,0.91],seg:lod===0?1:0,rough:0.31});
    box(B.hips,[0,waist-0.008*H,0],[y.thip*1.06,0.023*H,td*1.21],gold,{rough:0.23});
    gem(B.hips,[0,waist-0.008*H,td*0.62],H*0.026,0xffdda5);
    for(let k=-2;k<=2;k++) stripe(B.hips,k*y.thip*0.198,hip+0.024*H,y.thip*0.07,H*0.148,k*0.084,k%2?0x590b20:0xa11735,td*0.61);
  }
  for (const sd of [-1,1] as const) {
    const thigh = sd===1?B.thighL:B.thighR, shin = sd===1?B.shinL:B.shinR;
    const arm = sd===1?B.armL:B.armR, fore = sd===1?B.foreL:B.foreR;
    const sleeve = (b:number,t:number,h:number,c:number) =>
      box(b,[sd*y.armX,y.pivY-t,0],[y.arm+0.032,h,y.armD+0.032],c,{q:rot(sd*armAngle),pivot:[sd*y.armX,y.pivY,0],seg:lod===0?1:0,r:0.015});
    if (gloves) sleeve(fore,y.upper+y.fore-0.004,0.019*H,0x202129);
    if (navy || prism || silver) {
      const c = navy?0x134fff:prism?0x922bed:0x202129;
      sleeve(arm,0.074*H,0.042*H,c);
      if (silver) sleeve(arm,0.124*H,0.019*H,c);
      if (prism || silver) {
        stripe(B.chest,sd*tw*0.225,hi-0.125*H,tw*0.505,H*0.042,sd*0.46,c);
        stripe(B.chest,sd*tw*0.225,hi-0.125*H,tw*0.505,H*0.042,sd*0.46,c,-td/2-0.002);
      }
    }
    if (classic) {
      for(let k=0;k<4;k++) {
        const x = sd*tw*(0.17+0.093*k), yy = hi-(0.06-0.013*k)*H;
        box(B.chest,[x,yy,fz+0.012],[0.058*H,0.087*H,0.065*H],k%2?0xf3e4c7:0xffefcf,{r:H*0.028,seg:lod===0?2:1,q:rot(sd*0.46)});
      }
      if (lod!==2) for(let k=0;k<4;k++) for(const slope of [-1,1])
        stripe(B.chest,sd*tw*0.326,waist+H*(0.036+k*0.052),tw*0.225,H*0.003,slope*0.6,0x46444c,fz+0.0035);
      if (sd===1) sleeve(fore,y.upper+y.fore-0.017*H,0.02*H,0xc6cad2);
    }
    if (muse) {
      gem(B.head,[sd*(W/2+0.015),y.headBase+0.25*y.Hh,y.D*0.16],H*0.024,pearl);
      stripe(B.chest,sd*tw*0.238,hi-0.091*H,tw*0.104,H*0.189,-sd*0.32,pearl,fz+0.038);
      if (sd===-1 && bag) {
        const hand = B.handR, t = y.upper+y.fore+y.hand*0.98;
        const trim = (dy:number,dx:number,w:number,h:number,d:number,z:number,color:number) => box(hand,[sd*y.armX+dx,y.pivY-t-dy,z],[w,h,d],color,
          {q:rot(sd*armAngle),pivot:[sd*y.armX,y.pivY,0],seg:lod===0?1:0,r:0.009,rough:0.3});
        trim(0.119*H,0,0.165*H,0.11*H,0.078*H,0,0x4e0a1e);
        trim(0.094*H,0,0.16*H,0.046*H,0.01,0.04*H,ruby);
        trim(0.118*H,0,0.028*H,0.014*H,0.01,0.046*H,gold);
        trim(0.0,0,0.108*H,0.012*H,0.023,0,ruby);
        for(const edge of [-1,1]) trim(0.034*H,edge*0.05*H,0.012*H,0.076*H,0.021,0,ruby);
      }
    }
    if (top === 'plum_double_breasted') {
      for(let k=0;k<3;k++) gem(k===2?B.hips:B.chest,[sd*tw*0.14,waist+H*(0.102-0.071*k),fz+0.018],H*0.015,0xdabda0);
      if (sd===1) stripe(B.chest,tw*0.31,hi-0.067*H,tw*0.101,H*0.008,0.78,0xdabda0);
    }
    if (bottom === 'prism_cargo') {
      box(thigh,[sd*y.legX,y.kneeY+0.056*H,y.legD/2],[y.leg*0.78,H*0.072,0.03],0x14131f);
      stripe(thigh,sd*y.legX,y.kneeY+0.074*H,y.leg*0.62,H*0.017,0,0xa32dff,y.legD/2+0.017);
    }
    if (bottom === 'graphite_track_pants') {
      for (const [bone,lo,height] of [[thigh,y.kneeY,y.thigh],[shin,y.ankleY,y.shin]])
        stripe(bone,sd*(y.legX+y.leg*0.32),lo+height/2,y.leg*0.12,height,0,0xdde1e4,y.legD/2);
    }
    if (shoes==='muse_ruby_knee_boots' || shoes==='prism_high_tops') {
      const boot = shoes==='muse_ruby_knee_boots', h = boot?y.shin:H*0.047;
      box(shin,[sd*y.legX,y.ankleY+h/2,0],[y.leg+0.008,h+0.006,y.legD+0.012],boot?ruby:0x221b32,{rough:0.28,seg:lod===0?1:0,r:0.012});
      box(shin,[sd*y.legX,y.ankleY+h-0.011,0],[y.leg+0.009,0.02,y.legD+0.016],boot?0x4b071a:0xa633ff);
    }
  }
}

import {partAt,tau,step,type Point} from './sculpt';
import type {Surface} from './mesh';

// Short, tapered geometry at the silhouette. The much denser paint underneath
// survives mip filtering. Root projection uses the actual low-poly triangles,
// preventing hovering fibres across the curvature of the chin.
export function groom(s:Surface,n:number,rows:number[]){
  let seed=72937;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const tint=(pool:number[])=>pool[Math.floor(rnd()*pool.length)];
  const root=(angle:number,h:number):Point=>{
    const u=angle/tau+.5;
    let i=0,j=0;
    while(i<n-1&&s.uv[2*(i+1)]<u)i++;
    while(j<rows.length-2&&rows[j+1]<h)j++;
    const k=j*(n+1)+i;
    const a=(u-s.uv[2*i])/(s.uv[2*i+2]-s.uv[2*i]),b=(h-rows[j])/(rows[j+1]-rows[j]);
    const sample=(l:number)=>1000*((1-Math.max(a,b))*s.p[k*3+l]+Math.min(a,b)*s.p[(k+n+2)*3+l]+Math.abs(a-b)*s.p[(k+(a>b?1:n+1))*3+l]);
    return [sample(0),sample(1),sample(2)];
  };
  const first=s.p.length/3;
  const shades=[0x43352c,0x62483b,0x302621,0x362824,0x533c30];
  for(let i=0;i<184;i++){
    const u=rnd(),sd=rnd()>.5?1:-1;
    const a=sd*(u<.25?rnd()*.35:.1+rnd()*1.25);
    const h=u<.25?52+rnd()*10:3+rnd()**1.28*(27+42*step(.28,1.32,Math.abs(a)));
    const sn=Math.sin(a),cs=Math.cos(a),tint0=tint(shades);
    const [x,y,z]=root(a,h),w=.078+.093*rnd(),length=.48+rnd()*.79;
    // The two root corners and a single, raked tip.
    const curl=sd*(rnd()-.75)*.82,d=.26+rnd()*.32;
    const k=s.point([x-w*cs,y,z+w*sn],tint0);
    s.point([x+w*cs,y,z-w*sn],tint0);
    s.point([x+d*sn+curl*cs,y-length,z+d*cs-curl*sn],tint0);
    // A narrow triangular root and a single short tapered tip.
    s.point([x-.114*sn,y+.042,z-.114*cs],tint0);
    s.i.push(k,k+2,k+1,k,k+1,k+3,k+1,k+2,k+3,k+2,k,k+3);
  }
  s.mark('whiskers',first);
  const top=s.p.length/3;
  const colors=[0x0f1014,0x191a21,0x242730,0x13161e,0x19191c];
  // Only the exposed edge of the part needs individual fibres.
  for(let j=0;j<5;j++){
    const dir=rnd()<.78?-1:1, v0=.08+.735*rnd(), start=.02+rnd()*.07;
    const len=dir<0?.52+.48*rnd():.18+.24*rnd(),w=.08+.20*rnd();
    const shade=tint(colors),mx=.28+.72*rnd();
    let last=-1;
    for(let m=0;m<=9;m++){
      const t=m/9,d=start+t*len;
      const x=partAt(v0)+dir*d,z=v0+(dir<0?(.225+.47*v0)*d-.57*d*d:-.72*d-.35*d*d);
      const h=226-50*(x*x+z*z), angle=Math.atan2(x,z);
      if(h<141||Math.abs(angle)>2.4||h>225.88)break;
      const [X,Y,Z]=root(angle,h),lift=mx*Math.sin(t*Math.PI);
      const r=w*(1-.91*t);
      const k=s.point([X+lift*x*.57,Y+lift,Z-r+lift*z*.57],shade);
      s.point([X+lift*x*.57,Y+lift,Z+r+lift*z*.57],shade);
      s.point([X+lift*x*.57,Y+lift-r*.62,Z+lift*z*.57],shade);
      if(last!==-1){
        for(let j=0;j<3;j++){
          const p=(j+1)%3;
          if(dir>0)s.i.push(last+j,last+p,k+j,k+j,last+p,k+p);
          else s.i.push(last+j,k+j,last+p,k+j,k+p,last+p);
        }
      }else if(dir>0)s.i.push(k,k+2,k+1);else s.i.push(k,k+1,k+2);
      last=k;
    }
    if(last>=0){
      if(dir>0)s.i.push(last,last+1,last+2);else s.i.push(last,last+2,last+1);
    }
  }
  s.mark('comb',top);
}

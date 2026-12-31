import {budget,type Surface,type Level} from './mesh';
import {tau,spline,step,g} from './sculpt';

// Cross-sections measured from the shoe up. Keep edge loops at the kneecap
// and above the break even on the lighter silhouette.
const leg=[
  [92,66,78,-2],[104,69,81,1],[123,73,84,3],[139,69,79,0],[160,68,76,-1],
  [220,65,74,-5],[310,68,83,-13],[380,71,88,-11],[430,72,85,-3],[479,73,78,3],
  [510,74,80,7],[531,73,82,8],[560,75,84,5],[616,78,91,2],[714,86,101,0],
  [814,94,111,0],[884,98,114,1],[950,100,116,0],[1030,94,113,0]
];
export function trousers(s:Surface,d:number,q:Level) {
  const side=d>0?'L':'R';
  const n=budget(q,22,14,12,6);
  const ys=[92,100,111,124,132,144,160,175,207,255,322,370,420,453,477,492,503,513,526,540,568,600,650,710,761,815,859,898,939,976,1030]
    .filter((_,i)=>i===30||i%budget(q,1,2,3,5)===0);
  const first=s.patch('trouser'+side,n,ys.length-1,(u,v)=>{
    const t=tau*u,sn=Math.sin(t),cs=Math.cos(t),h=ys[Math.round(v*(ys.length-1))];
    const fold=6*Math.cos(.122*(h-128)+1.45*sn*d)*g(h-129,36)+3.8*Math.sin((h-503)*.101+1.8*sn*d)*g(h-509,36);
    const seam=4.2*g(sn,.14)*step(112,197,h);
    const x=(spline(leg,h,1)+fold*.48)*sn+d*(103-10*step(550,960,h));
    const z=spline(leg,h,3)+(spline(leg,h,2)+fold+seam+5.5*g(h-524,34)*step(0,1,cs))*cs;
    return [x,h+step(178,91,h)*(6*sn*d+11*cs),z];
  },(u)=>Math.abs(Math.sin(tau*u))<.06?0x252633:0x22232b);
  s.cap(first,n,[d*103,96,-2],0x111118,true);
  s.cap(first+(ys.length-1)*(n+1),n,[d*93,1032,0],0x22232b);
  oxford(s,d,q);
}
function oxford(s:Surface,d:number,q:Level){
  const side=d>0?'L':'R',part='shoe'+side,n=budget(q,24,14,12,7);
  const last=[[0,55,144,63],[6,58,145,63],[13,59,145,63],[17,58,144,63],[20,56,142,63],
    [25,56,141,63],[39,55,137,59],[48,53,129,54],[56,52,105,39],[70,51,94,28],
    [89,49,85,17],[105,47,77,8],[124,46,64,2],[143,43,60,0]];
  const ys=last.filter((_,i)=>i===13||i%budget(q,1,2,2,4)===0);
  const pts=(x:number,y:number,z:number):[number,number,number]=>[d*(103+.08*z)+x,y,z];
  const base=s.patch(part,n,ys.length-1,(u,v)=>{
    const [h,rw,rl,zc]=ys[Math.round(v*(ys.length-1))],t=tau*u,sn=Math.sin(t),cs=Math.cos(t);
    const z=zc+rl*cs;
    return pts(rw*sn*(1+.12*cs+.12*Math.abs(cs)),h+step(23,0,h)*3.6*g(z-14,37),z);
  },(_,v)=>{
    const y=ys[Math.round(v*(ys.length-1))][0];
    return y<13?0x0f0f14:y<20?0x39302e:y<25?0x0e0d12:0x1b1a21;
  });
  s.cap(base,n,pts(0,0,60),0x101014,true);s.cap(base+(ys.length-1)*(n+1),n,pts(0,144,0),0x1a191f);
  if(q==='ultra'||q==='retro'){
    s.cord(part,[pts(-42,38,144),pts(-28,50,153),pts(0,56,156),pts(28,50,153),pts(42,38,144)],1.35,1.4,0x0c0c0f,4);
    for(let k=0;k<(q==='ultra'?5:3);k++){
      const y=70+7.5*k,z=124-8*k;
      s.cord(part,[pts(-23,y,z-8),pts(0,y+2,z),pts(23,y+4,z-8)],1.8,1.5,0x424049,4);
    }
  }
}

import {load} from './lib.mjs';
const m=await load(`export {shell} from './src/onfoot/schefller/plan'`,'front');
for(const L of [0,1,2]){const seen={};
m.shell({quad:(k,h,v)=>rec(k,h,v),tri:(k,h,v)=>rec(k,h,v)},L);
function rec(k,h,v){const X=[],Y=[],Z=[];for(let i=0;i<v.length;i+=3){X.push(v[i]);Y.push(v[i+1]);Z.push(v[i+2]);}
 const x0=Math.min(...X),x1=Math.max(...X),y0=Math.min(...Y),y1=Math.max(...Y),z0=Math.min(...Z),z1=Math.max(...Z);
 if(x1>-41&&x0<14.5&&y0<4.9&&z1>-94&&(y1<7||x0<-5)) console.log(L,k,h.toString(16),'x',x0.toFixed(2),x1.toFixed(2),'y',y0.toFixed(2),y1.toFixed(2),'z',z0.toFixed(2),z1.toFixed(2));}
}

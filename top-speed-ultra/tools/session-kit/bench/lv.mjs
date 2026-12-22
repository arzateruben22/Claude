import { build } from '/home/user/Claude/top-speed-ultra/node_modules/esbuild/lib/main.js';
const b=await build({entryPoints:['src/onfoot/schefller/levels.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const L=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));
console.log(L.rideTime(.15,17.6),L.rideY(.15,17.6,1),L.rideY(17.6,.15,3),L.STOREYS.map(L.levelY));
// climb A from L to 5 and back
const S=L.STAIR_A,w=new L.StairWalk(S);let i=0,x=-1.6,z=-97.5,my=0,last=.15;w.side=L.sideOf(S,x);
const y=()=>L.stairY(S,z,L.levelY(L.STOREYS[i]),i<4?L.levelY(L.STOREYS[i+1])-L.levelY(L.STOREYS[i]):0,i?L.levelY(L.STOREYS[i])-L.levelY(L.STOREYS[i-1]):0,w.side);
const go=(tx,tz)=>{while(Math.hypot(tx-x,tz-z)>.03){const d=Math.hypot(tx-x,tz-z);x+=(tx-x)/d*.023;z+=(tz-z)/d*.023;i+=w.step(x,z);const n=y();my=Math.max(my,Math.abs(n-last));last=n;}};
for(let k=0;k<4;k++){go(-1.6,-93);go(.8,-93);go(.8,-97.5);go(-1.6,-97.5);console.log(L.STOREYS[i],last);}
for(let k=0;k<4;k++){go(.8,-97.5);go(.8,-93);go(-1.6,-93);go(-1.6,-97.5);console.log(L.STOREYS[i],last);}
console.log('max step',my);

// offline look: a small software rasteriser over airGeometry (sun light, vertex colours, the paint's glass by position)
import { build } from 'esbuild'; import { writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const R='/home/user/Claude/.claude/worktrees/heatshow/top-speed-ultra';
const r=await build({stdin:{resolveDir:R,loader:'ts',contents:`export * from './src/game/pursuit/show/airModels'`},bundle:true,format:'esm',platform:'node',write:false});
writeFileSync(new URL('./m.mjs',import.meta.url),r.outputFiles[0].text);
const M=await import('./m.mjs?'+Date.now());
const W=420,H=300;
function draw(g,from,to,view,bg){const px=new Float32Array(W*H*3).fill(bg),zb=new Float32Array(W*H).fill(1e9);
 const P=g.attributes.position.array,N=g.attributes.normal.array,C=g.attributes.aCol.array,T=g.attributes.aTag.array,I=g.index.array;
 const {yaw,el,dist,sc,off=[0,0,0]}=view,cy=Math.cos(yaw),sy=Math.sin(yaw),ce=Math.cos(el),se=Math.sin(el);
 const tr=(i)=>{let x=P[i*3],y=P[i*3+1],z=P[i*3+2];const t=T[i*4];if(t===4){x+=M.HELI.lamp.x;y+=M.HELI.lamp.y;z+=M.HELI.lamp.z}if(t===1||t===3){x+=M.HELI.tail.x;y+=M.HELI.tail.y;z+=M.HELI.tail.z}
  x-=off[0];y-=off[1];z-=off[2];const a=x*cy-z*sy,b=x*sy+z*cy;const yy=y*ce-b*se,d=y*se+b*ce;const w=dist/(dist-d);return[W/2+a*sc*w,H/2-yy*sc*w,-d,a,b]};
 const L=[.45,.75,.48];
 for(let k=from;k<to;k+=3){const v=[I[k],I[k+1],I[k+2]],q=v.map(tr);const ar=(q[1][0]-q[0][0])*(q[2][1]-q[0][1])-(q[2][0]-q[0][0])*(q[1][1]-q[0][1]);if(ar>=0)continue;
  const x0=Math.max(0,Math.floor(Math.min(...q.map(p=>p[0])))),x1=Math.min(W-1,Math.ceil(Math.max(...q.map(p=>p[0])))),y0=Math.max(0,Math.floor(Math.min(...q.map(p=>p[1])))),y1=Math.min(H-1,Math.ceil(Math.max(...q.map(p=>p[1]))));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const e=(a,b)=>(b[0]-a[0])*(y+.5-a[1])-(b[1]-a[1])*(x+.5-a[0]);const w0=e(q[1],q[2])/ar,w1=e(q[2],q[0])/ar,w2=e(q[0],q[1])/ar;if(w0<0||w1<0||w2<0)continue;
   const z=w0*q[0][2]+w1*q[1][2]+w2*q[2][2],i=y*W+x;if(z>=zb[i])continue;zb[i]=z;const mix=(A,s,o)=>w0*A[v[0]*s+o]+w1*A[v[1]*s+o]+w2*A[v[2]*s+o];
   const n=[0,1,2].map(o=>mix(N,4,o)/127),l=Math.max(0,n[0]*L[0]+n[1]*L[1]+n[2]*L[2]),amb=.35+.25*n[1];let c=[0,1,2].map(o=>(mix(C,4,o)/255)**2);
   const p=[0,1,2].map(o=>mix(P,3,o)),kd=T[v[0]*4+1];if(kd===1){const gl=M.heliPaint(...p);if(gl===1)c=[.03,.05,.07];if(gl===2)c=T[v[0]*4]===2?[.86,.87,.88]:[.62,.05,.04]}if(kd===5)c=[.05,.04,.02];
   for(let o=0;o<3;o++)px[i*3+o]=c[o]*(l*1.6+amb)}}
 return px}
const save=(rows,name)=>{const n=rows[0].length,w=W*n,h=H*rows.length,b=Buffer.alloc(w*h*3);rows.forEach((r,j)=>r.forEach((p,i)=>{for(let y=0;y<H;y++)for(let x=0;x<W;x++)for(let o=0;o<3;o++)b[((j*H+y)*w+i*W+x)*3+o]=255*Math.min(1,p[(y*W+x)*3+o])**.4545}));writeFileSync('/tmp/claude-0/s/578810119474/scratchpad/heatshow/off/'+name+'.ppm',Buffer.concat([Buffer.from(`P6 ${w} ${h} 255\n`),b]))};
for(const f of ['high','low']){const G=M.airGeometry(f),g=G.geometry;console.log(f,'tris news',G.news/3,'cop',(G.cop-G.news)/3,'jets',(G.jets-G.cop)/3,'total',G.jets/3,'verts',g.attributes.position.count,'KB',(G.bytes/1024).toFixed(0));
 const hv=[{yaw:-2.2,el:-.3,dist:60,sc:34,off:[0,0,-1.6]},{yaw:Math.PI/2,el:0,dist:60,sc:34,off:[0,0,-1.6]},{yaw:.6,el:.25,dist:60,sc:34,off:[0,0,-1.6]}];
 const jl=(G.jets-G.cop)/2,jv=[{yaw:Math.PI-.5,el:-.35,dist:60,sc:22},{yaw:.5,el:-.3,dist:60,sc:22},{yaw:Math.PI/2+.3,el:.5,dist:60,sc:22}];
 save([hv.map(v=>draw(g,0,G.news,v,.4)),hv.map(v=>draw(g,G.news,G.cop,v,.4)),jv.map(v=>draw(g,G.cop,G.cop+jl,v,.4))],f)}

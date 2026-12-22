const M=await import('./m.mjs');const G=M.airGeometry('high'),g=G.geometry,P=g.attributes.position.array,N=g.attributes.normal.array,T=g.attributes.aTag.array,I=g.index.array;
// geometric face normal against the vertices' normals, by kind and part
const c={};for(let k=0;k<I.length;k+=3){const [a,b,d]=[I[k],I[k+1],I[k+2]],p=i=>[P[i*3],P[i*3+1],P[i*3+2]],A=p(a),B=p(b),D=p(d),u=B.map((x,i)=>x-A[i]),v=D.map((x,i)=>x-A[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
 const s=n[0]*N[a*4]+n[1]*N[a*4+1]+n[2]*N[a*4+2],key=T[a*4]+'/'+T[a*4+1];(c[key]??=[0,0])[s>=0?0:1]++}
console.log(c);
// outward: for bodies, the face normal's y at the top
for(const [name,f,t] of [['cop',G.news,G.cop],['jet',G.cop,(G.cop+G.jets)/2]]){let ok=0,bad=0;for(let k=f;k<t;k+=3){const a=I[k];if(T[a*4+1]!==(name==='jet'?2:1))continue;const y=P[a*3+1],x=P[a*3];const o=x*N[a*4]+y*N[a*4+1];o>=0?ok++:bad++}console.log(name,'outward',ok,'inward',bad)}

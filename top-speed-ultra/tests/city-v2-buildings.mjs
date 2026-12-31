// From top-speed-ultra: node tests/city-v2-buildings.mjs
// --break-depth moves one emitted pane out of its reveal in memory.
// --break-wall removes the whole west front of the diner from the shell probe.
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {geometry,xz} from '../tools/city-v2/geometry.mjs';
import {cross,dist,edges,gap,mid,round} from '../tools/city-v2/survey-source.mjs';

const flag={type:'boolean'};
const {values:v}=parseArgs({options:{staging:flag,'break-depth':flag,'break-wall':flag}});
const {lots,draw}=await geometry(v.staging);
const failures=new Set(), fail=m=>failures.add(m);
const diner=3869,motel=3868;
// Two mapped passages carry service lanes through a building. Trace the
// upper envelope over them. city-v2-clear independently checks the void.
const bridge=(id,i)=>id===motel && [18,19,25].includes(i) || id===2545 && [10,11,12].includes(i);
function required(lot) {
  if(lot.id===diner)return [1,2,4,6];
  if(lot.id===motel)return [8,13,14,22,23,25,27,29,31,33,35,37];
  return [lot.front];
}

// Horizontal sections through the emitted triangles. Distinct doors, panes,
// piers and returns together have to close every span of the real polygon.
function section(tris,y) {
  const cuts=[];
  for(const tri of tris) {
    const edge=[];
    for(let i=0;i<3;i++) {
      const a=tri[i], c=tri[(i+1)%3];
      if((a[1]<y)===(c[1]<y))continue;
      const t=(y-a[1])/(c[1]-a[1]);
      edge.push([a[0]+(c[0]-a[0])*t,a[2]+(c[2]-a[2])*t]);
    }
    if(edge.length===2)cuts.push(edge);
  }
  return cuts;
}
function inside([x,z],polygon) {
  let yes=false;
  for(const [[a,b],[c,d]] of polygon)
    if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))yes=!yes;
  return yes;
}
function degenerate([a,c,d]){
  const [x,y,z]=c.map((n,i)=>n-a[i]),[u,v,w]=d.map((n,i)=>n-a[i]);
  return Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)<1e-9;
}

for(const ultra of [false,true]) {
  const tag=ultra?'Ultra':'Retro';
  const models=lots.map(lot=>{
    const shape=draw(lot,ultra);
    return {...shape,sides:edges(shape.outline)};
  });
  let triangles=0,panes=0,depths=0,doors=0,samples=0,comparisons=0;
  const recesses=[];
  for(const m of models){
    const {lot,points,sides}=m, id=lot.id, label=tag+' '+id+' ';
    triangles+=m.triangles.length;
    if(id===motel){
      // Exactly one surface on the inner edge of the motel passage.
      // A second plane competed at 0 depth difference beside the jamb.
      for(const x of [-7851.52,-7843.14,-7847.12]){
        const hits=section(m.triangles,1.438).filter(([[ax,az],[bx,bz]])=>
          Math.abs(az+8478.7)<.001 && Math.abs(bz+8478.7)<.001 &&
          x>Math.min(ax,bx)&&x<Math.max(ax,bx));
        if(hits.length!==1)fail(label+'passage wall at '+x+' has '+hits.length+' surfaces');
      }
    }
    if(m.triangles.some(degenerate))fail(label+'degenerate triangle');
    const target=lot.h/10, top=Math.max(...points.filter(q=>inside(xz(q),sides)).map(q=>q[1]));
    if(!Number.isFinite(top)||top<target-.5)fail(label+'short roof, '+round(top)+' m vs '+target);
    const visible=required(lot), seen=new Set();
    for(const pane of m.panes) {
      const [a,c,,d]=pane, q=mid(xz(a),xz(c));
      const i=sides.reduce((k,e,j)=>gap(q,e)<gap(q,sides[k])?j:k,0);
      const side=sides[i],width=dist(xz(a),xz(c)),h=d[1]-a[1];
      panes++;
      if(width<.1||h<.1)fail(label+'bad glazing dimensions '+[round(width),round(h)]);
      if(a[1]<.18){
        doors++;
        if(Math.abs(width-.9)>.015||Math.abs(h-2.1)>.015)fail(label+'door leaf '+[round(width),round(h)]);
      }
      if(!visible.includes(i))continue;
      seen.add(i);
      if(!ultra)continue;
      // Measure against the actual survey edge at sill level. The Googie
      // panes intentionally lean out at the head, so do not use their tops.
      if(v['break-depth']&&id===diner&&i===lot.front){a[0]-=.12;c[0]-=.12}
      for(const pt of [a,c]) {
        const depth=cross(...side,xz(pt))/dist(...side);
        if(depth<.07999||depth>.15001)fail(label+'edge '+i+' reveal '+round(depth,3)+' m');
        recesses.push(depth);depths++;
      }
    }
    for(const i of visible)if(!seen.has(i))fail(label+'missing corner/front glazing on edge '+i);
    if(v['break-wall']&&id===diner)
      m.triangles=m.triangles.filter(tri=>!tri.some(p=>gap(xz(p),sides[lot.front])<.35));
    for(const y of [1.31,2.84,4.61]) {
      const cuts=section(m.triangles,y);
      for(let i=0;i<sides.length;i++) {
        if(bridge(id,i)!==(y>4))continue;
        const [a,c]=sides[i],n=Math.ceil(dist(a,c)/.20);
        for(let j=0;j<n;j++) {
          const q=a.map((k,t)=>k+(c[t]-k)*(j+.5)/n);
          samples++;
          // Within a solid stone pier the edge can be farther from the
          // surface than the reveal depth, yet fully inside the masonry.
          if(!cuts.some(e=>gap(q,e)<.21)&&!m.solids.some(contains=>contains(q,y))){
            fail(label+'open edge '+i+' at y '+y+' m');break;
          }
        }
      }
      if(y!==1.31)continue;
      for(const other of models){
        if(other===m)continue;
        for(const p of cuts.flat()){
          if(!inside(p,other.sides)||other.sides.some(e=>gap(p,e)<.02))continue;
          fail(label+'wall intrudes into '+other.lot.id+' at '+p.map(k=>round(k)).join(','));
          break;
        }
      }
    }
    if(m.finish) {
      const sig=f=>[f.kind,f.paint,f.top].join('/');
      const f=m.finish;
      assert(f.kind&&f.name&&f.top&&Number.isInteger(f.paint)&&Number.isInteger(f.trim));
      for(const other of models) {
        if(other.lot.id<=id||dist([lot.x,lot.z],[other.lot.x,other.lot.z])>3000)continue;
        comparisons++;
        if(f.name===other.finish.name||sig(f)===sig(other.finish))fail(label+'repeat within 300 m of '+other.lot.id);
      }
    }
  }
  console.log(tag,models.length,'buildings',triangles,'triangles',panes,'panes',doors,'glazed door leaves',
    samples,'wall probes',comparisons,'nearby style comparisons');
  if(ultra){
    console.log(depths,'public-front sill corners, signed recess',round(Math.min(...recesses),3),'to',round(Math.max(...recesses),3),'m');
    assert(depths>0 && doors>=2);
  }
  if(!v.staging)assert(comparisons>0,'Missing finish identities');
}
assert.deepEqual([...failures],[],'Emitted building defects');

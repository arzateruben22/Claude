// node tests/cockpit-visibility.mjs
// Project real skinned hands (including thumbs), sleeves and all steering-wheel
// triangles over the instrument surfaces. --quick uses one phone driver. An
// explicit --max=1.05 reports measurements at the old lock for comparison.
// Add --turn for real painter masks in headless Chromium through an accelerating
// turn in each direction. --base=1fdf06d reads the earlier dashboard in memory.
import { execFileSync } from 'node:child_process';
import { relative } from 'node:path';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as THREE from 'three';

const baseRef=process.argv.find(a=>a.startsWith('--base='))?.slice(7);
const plugins=baseRef ? [{name:'prior-cockpit',setup(b) {
  b.onLoad({filter:/src\/preview\/.*\.ts$/},({path})=>({
    contents:execFileSync('git',['show',baseRef+':top-speed-ultra/'+relative(process.cwd(),path)],{encoding:'utf8'}),loader:'ts',
  }));
}}] : [];
const code = await build({
  plugins,
  stdin: { resolveDir: process.cwd(), contents: `
    export {buildBlockyArms, armLookOf} from './src/onfoot/blocky/arms';
    export {characterLook} from './src/game/drivers';
    export {LOOKS} from './src/onfoot/blocky/spec';
    export {CarPhysics,SPEC} from './src/game/vehicle/Physics';
    export {Path} from './src/game/world/Path';
    export {CARS,applyCar} from './src/game/cars';
    export {WHEEL_MAX} from './src/preview/spec';
    export {bodyFor} from './src/preview/car-body';
    export {CAR_IDS,seatOffset,shapeFor} from './src/preview/car-shape';
    export {buildCockpit} from './src/preview/cockpit';` },
  bundle:true, format:'esm', write:false, platform:'node', define:{ 'import.meta.env':'{}' },
});
const M = await import('data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64'));
const { buildBlockyArms, armLookOf, characterLook, LOOKS, WHEEL_MAX, bodyFor, CAR_IDS, seatOffset, shapeFor, buildCockpit } = M;

// Discard texture paint only. Use the production cockpit geometry including the curved screens.
const ctx = new Proxy({
  measureText: s => ({width:s.length*8}),
  createLinearGradient: () => ctx, createRadialGradient: () => ctx,
  createImageData: () => ({data:new Uint8ClampedArray()}),
  getImageData: () => ({data:new Uint8ClampedArray()}),
}, { get:(o,k) => o[k] ?? (()=>{}) });
globalThis.document = {createElement: () => ({getContext: () => ctx})};

const quick = process.argv.includes('--quick');
const S = quick ? 660 : 1100;
const tmp = new THREE.Vector3();
// Each sample represents a ray from the actual driver's eye, through the plane 1m ahead.
// Use reciprocal depth so tests against the curved displays are perspective correct.
function project(mesh, eye, lens) {
  if (mesh.isSkinnedMesh) mesh.skeleton.update();
  const g = mesh.geometry, n = g.attributes.position.count;
  const x = new Float64Array(n), y = new Float64Array(n), d = new Float64Array(n);
  for (let i=0;i<n;i++) {
    mesh.getVertexPosition(i,tmp).applyMatrix4(mesh.matrixWorld).sub(eye);
    if (lens) tmp.applyQuaternion(lens.inverse);
    d[i] = -1 / tmp.z;
    x[i] = tmp.x*d[i]*(lens?.scale??S);
    y[i] = tmp.y*d[i]*(lens?.scale??S);
  }
  return {x,y,d,uv:g.attributes.uv,idx:g.index?.array};
}
function raster({x,y,d,uv,idx}, grid, mask, classify, flag = 1) {
  const {left,bottom,w,h,depth} = grid;
  const n = idx ? idx.length : x.length;
  for (let j=0;j<n;j+=3) {
    const a=idx?idx[j]:j, b=idx?idx[j+1]:j+1, c=idx?idx[j+2]:j+2;
    if (Math.min(d[a],d[b],d[c])<=0 || Math.max(d[a],d[b],d[c])>20) continue;
    const l=Math.max(left,Math.ceil(Math.min(x[a],x[b],x[c]))), r=Math.min(left+w-1,Math.floor(Math.max(x[a],x[b],x[c])));
    const lo=Math.max(bottom,Math.ceil(Math.min(y[a],y[b],y[c]))), hi=Math.min(bottom+h-1,Math.floor(Math.max(y[a],y[b],y[c])));
    if (l>r || lo>hi) continue;
    const ux=x[b]-x[a], uy=y[b]-y[a], vx=x[c]-x[a], vy=y[c]-y[a], det=ux*vy-vx*uy;
    if (Math.abs(det)<1e-9) continue;
    for (let py=lo;py<=hi;py++) for(let px=l;px<=r;px++){
      const s=((px-x[a])*vy-(py-y[a])*vx)/det, t=((py-y[a])*ux-(px-x[a])*uy)/det;
      if (s<0 || t<0 || s+t>1) continue;
      const i=(py-bottom)*w+px-left;
      const da=(1-s-t)*d[a], db=s*d[b], dc=t*d[c], z=da+db+dc;
      if (z <= depth[i] || (!classify && !grid.mask[i])) continue;
      if (!classify) { mask[i] |= flag; continue; }
      const u=(da*uv.getX(a)+db*uv.getX(b)+dc*uv.getX(c))/z;
      const v=(da*uv.getY(a)+db*uv.getY(b)+dc*uv.getY(c))/z;
      depth[i]=z;
      if (grid.nearest) mask[i]=classify(u,v,i);
      else mask[i]|=classify(u,v);
    }
  }
}
function targets(ck,eye,car) {
  const face=project(ck.group.getObjectByName('cluster'),eye), win=ck.group.getObjectByName('tach-window');
  const left=Math.floor(Math.min(...face.x)), bottom=Math.floor(Math.min(...face.y));
  const w=Math.ceil(Math.max(...face.x))-left+1,h=Math.ceil(Math.max(...face.y))-bottom+1;
  const grid={left,bottom,w,h,depth:new Float32Array(w*h),mask:new Uint8Array(w*h)};
  // Centered three-digit mph and gear boxes in car-dash.ts canvas coordinates,
  // with a safety disk around the round dial's pivot. These are region masks,
  // not estimates of the number of painted font pixels.
  if (win) {
    raster(face,grid,grid.mask,(u,v)=>1 | (Math.hypot(u-.5,v-.5)<.11 ? 8:0));
    raster(project(win,eye),grid,grid.mask,(u,v)=>{
      const x=u*256,y=(1-v)*224;
      return (Math.abs(x-180)<51 && Math.abs(y-80)<25 ? 2:0) |
             (Math.abs(x-70)<36 && Math.abs(y-90)<42 ? 4:0);
    });
  } else {
    const vela=car==='vela-e';
    raster(face,grid,grid.mask,(u,v)=>{
      const x=u*1024,y=(1-v)*512;
      // Visible tach arc plus the central speed/gear portion, separate from the side readouts.
      const arc=vela ? Math.hypot(x-650,y-150)<=113 && y<=150 : Math.hypot(x-512,y-236)<=185 && y<=152;
      const center=Math.abs(x-(vela?650:512))<90 && y>=92 && y<238;
      return 1 | (arc || center ? 16:0) | (Math.abs(x-(vela?650:512))<90 && Math.abs(y-(vela?132:134))<38 ? 2:0) |
             (Math.abs(x-(vela?712:512))<(vela?8:22) && Math.abs(y-(vela?228:222))<(vela?7:15) ? 4:0);
    });
  }
  return grid;
}
function blockers(group,eye,grid,lens) {
  group.updateMatrixWorld(true);
  const mask=new Uint8Array(grid.mask.length);
  group.traverseVisible(mesh=>{
    if (mesh.isMesh) raster(project(mesh,eye,lens),grid,mask,null,mesh.name.startsWith('wheel-hub-')?3:1);
  });
  return mask;
}

// Game.updateCamera, looking forwards without transient shake or braking. Rotation
// and FOV change which rays fit, but never which mesh is first along a given ray.
function camera(P, width, height, speed, inset=0) {
  const aspect=width/height, portrait=aspect<.95, deg=Math.PI/180;
  const base=portrait?THREE.MathUtils.clamp(2*Math.atan(Math.tan(25*deg)/aspect)/deg,62,76):58;
  const fov=base+(P.seatFov?.[portrait?0:1]??0)+13+THREE.MathUtils.smoothstep(speed,0,90);
  const cam=new THREE.PerspectiveCamera(fov,aspect,.05,1035);
  const horizon=.31+.69*inset/height;
  cam.rotation.x=portrait?-Math.atan((1-2*horizon)*Math.tan(fov/2*deg)):P.seatPitchL??-.085;
  cam.updateMatrixWorld();
  return cam;
}
// Validate the projection against the saved 28 m/s Retro GT seat, in arm space.
const {lens,size}=JSON.parse(readFileSync('control/gfx/followup-2026-12-13/cabin/lens.json'));
const ref=camera({},...size,28);
ref.position.set(-.37,1.16,.10);
ref.updateMatrixWorld();
const actual=ref.projectionMatrix.clone().multiply(ref.matrixWorldInverse).elements;
assert(lens.every((n,i)=>Math.abs(n-actual[i])<1e-5),'camera differs from recorded lens');

const views=[[390,844,0],[390,844,90,59],[768,1024,0],[1440,900,0],[844,390,90]];
function clipped(grid,samples,cameras) {
  let worst=0;
  for (const cam of cameras) {
    const view=cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
    let out=0;
    for (const i of samples) {
      const x=(grid.left+i%grid.w)/S,y=(grid.bottom+Math.floor(i/grid.w))/S;
      tmp.set(x,y,-1).multiplyScalar(1/grid.depth[i]).applyMatrix4(view);
      if (Math.abs(tmp.x)>1 || Math.abs(tmp.y)>1 || Math.abs(tmp.z)>1) out++;
    }
    worst=Math.max(worst,out);
  }
  return worst;
}
const override=process.argv.find(a=>a.startsWith('--max='));
const max=override ? Number(override.slice(6)) : WHEEL_MAX;
assert(max>0 && max<=1.05);
const angles=Array.from({length:15},(_,j)=>(j-7)*max/7);
const ids=quick?['marcus-bell']:Object.keys(LOOKS);
const qualities=quick?['phone']:['phone','high'];
let poses=0;
for (const car of CAR_IDS) for (const quality of qualities) {
  const P=shapeFor(car),eye=bodyFor(car).eye.clone().add(new THREE.Vector3(...(P.eyeNudge??[0,0,0])));
  const ck=buildCockpit({car,quality,body:false}); ck.group.updateMatrixWorld(true);
  const grid=targets(ck,eye,car);
  const cameras=views.map(view=>camera(P,...view));
  const roundTach=!!ck.group.getObjectByName('tach-window');
  const regionBits=roundTach?{dial:1,mph:2,gear:4,pivot:8}:{panel:1,mph:2,gear:4,dial:16};
  const regions=Object.entries(regionBits).map(([name,k])=>{
    const samples=[];
    grid.mask.forEach((bits,i)=>{if(bits&k) samples.push(i)});
    assert(samples.length>=8,car+' '+name+' too small');
    const clip=clipped(grid,samples,cameras);
    return {name,samples,clip,all:0,wheel:0,hub:0,hands:0,pose:'clear'};
  });
  const wheels=angles.map(angle=>{
    ck.wheel.rotation.z=angle;
    return blockers(ck.wheel,eye,grid);
  });
  for(const id of ids) {
    const driver=characterLook('closer',id,'m',1);
    const arm=buildBlockyArms({look:armLookOf(id,driver.look),quality,room:P.armRoom,
      rim:car==='rossini-scarlatta'?'scarlatta':'shared',roundTach});
    arm.group.position.set(...seatOffset(P));
    angles.forEach((angle,j)=>{
      arm.setWheelAngle(angle,0);
      const hands=blockers(arm.group,eye,grid),wheel=wheels[j];
      for (const r of regions) {
        let h=0,w=0,hub=0,all=0;
        for (const i of r.samples) {
          h+=hands[i]; w+=wheel[i]&1; hub+=wheel[i]>>1; all+=(wheel[i]|hands[i])&1;
        }
        if (all>r.all) {r.all=all; r.pose=id+'@'+angle.toFixed(2)}
        r.hands=Math.max(r.hands,h); r.wheel=Math.max(r.wheel,w); r.hub=Math.max(r.hub,hub);
      }
      poses++;
    });
    arm.dispose();
  }
  // Maxima are independent. The hub trim is a subset of the complete wheel.
  // Compare unrounded sample counts so even one blocked critical sample fails.
  const out={};
  for (const {name,samples,all,pose,hands,wheel,hub,clip} of regions) {
    const pct=n=>Math.round(n/samples.length*1000)/10;
    out[name]={all:pct(all),hands:pct(hands),wheel:pct(wheel),hub:pct(hub),clip:pct(clip),pose};
  }
  console.log(car,quality,JSON.stringify(out));
  if (!override) for (const r of regions) {
    const where=car+' '+quality+' '+r.name;
    assert.equal(r.clip,0,where+' clipped by seat camera');
    if (['mph','gear','pivot'].includes(r.name))
      assert.equal(r.all,0,where+' blocked at '+r.pose);
  }
}
assert(poses>=CAR_IDS.length*qualities.length*angles.length);
console.log(override?'MEASURED':'PASS',poses,'poses,',views.length,'lenses, ±'+max+' rad');

if (process.argv.includes('--turn')) {
  const {turns}=await import('./cockpit-turns.mjs');
  await turns({M,plugins,quick,project,raster,blockers,camera});
}

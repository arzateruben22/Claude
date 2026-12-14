// Project the actual skinned triangles over the Rossini cluster at both steering stops.
// The saved lens is the 390 x 844 Retro Low GT cockpit at I-405 North station 11,508.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as THREE from 'three';

const code = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export {buildBlockyArms, armLookOf} from './src/onfoot/blocky/arms';
    export {lookFor} from './src/game/drivers';
    export { WHEEL_AT, WHEEL_TILT, RIM_R, rimA, rimB } from './src/preview/spec';
    export {LOOKS} from './src/onfoot/blocky/spec';` },
  bundle:true, format:'esm', write:false, platform:'node', define:{ 'import.meta.env':'{}' },
});
const { buildBlockyArms, armLookOf, lookFor, LOOKS, WHEEL_AT, WHEEL_TILT, RIM_R, rimA, rimB } = await import(
  'data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64'));
const { lens, size:[width,height] } = JSON.parse(readFileSync('control/gfx/followup-2026-12-13/cabin/lens.json'));
const view = new THREE.Matrix4().fromArray(lens), v = new THREE.Vector3();
function coverage(arm, angle) {
  arm.group.updateMatrixWorld(true);
  const pixels = new Uint8Array(width*height);
  for (const mesh of arm.group.children) {
    if (!mesh.isSkinnedMesh) continue;
    mesh.skeleton.update();
    const pos = mesh.geometry.attributes.position, ind = mesh.geometry.index;
    const x = [], y = [], z = [];
    for (let i=0; i<pos.count; i++) {
      mesh.getVertexPosition(i,v).applyMatrix4(view);
      // Mirror the right lock. Both outside display numbers now lie at x=537.
      x[i] = (1 + v.x*Math.sign(angle))*width/2;
      y[i] = (1 - v.y)*height/2;
      z[i] = v.z;
    }
    for (let n=0;n<ind.count;n+=3) {
      const a=ind.getX(n), b=ind.getX(n+1), c=ind.getX(n+2);
      if (Math.max(z[a],z[b],z[c])>1 || Math.min(z[a],z[b],z[c]) < -1) continue;
      const x0=Math.ceil(Math.max(230,Math.min(x[a],x[b],x[c]))), x1=Math.floor(Math.min(550,Math.max(x[a],x[b],x[c])));
      const y0=Math.ceil(Math.max(830,Math.min(y[a],y[b],y[c]))), y1=Math.floor(Math.min(970,Math.max(y[a],y[b],y[c])));
      if (x0>x1 || y0>y1) continue;
      const ux=x[b]-x[a], uy=y[b]-y[a], vx=x[c]-x[a], vy=y[c]-y[a], det=ux*vy-vx*uy;
      if (Math.abs(det)<1e-9) continue;
      for (let j=y0;j<=y1;j++) for (let i=x0;i<=x1;i++) {
        const u=((i-x[a])*vy - (j-y[a])*vx)/det, w=((j-y[a])*ux - (i-x[a])*uy)/det;
        if (u>=0 && w>=0 && u+w<=1) pixels[j*width+i]=1;
      }
    }
  }
  // Projecting the centre of the 144 mm dial through this lens gives (390,899.88).
  let hub=0, dial=0, top=0, turn=0;
  for (let j=830;j<=970;j++) for (let i=230;i<=550;i++) if (pixels[j*width+i]) {
    const r2=(i-390)**2+(j-900)**2;
    if (r2<15**2) hub++;
    if (r2<66**2) dial++;
    if (j>=924 && j<=936 && i>=251 && i<=274) top++;
    if (j>=920 && j<=931 && i>=525 && i<=548) turn++;
  }
  return { hub, dial, top, turn, pivot: pixels[900 * width + 390] };
}
// Sample the right fist in the shared rim's bind frame. The left hand is
// mirrored and both rotate with the wheel. Include the proud GT trim and
// the Hypercar's top cap (cockpit.ts). These are nominal elliptical sections,
// excluding stitches and tessellation. Check interiors as well as edges.
function gripFit(arm) {
  const { index, attributes: { position, skinIndex } } = arm.group.getObjectByName('skin').geometry;
  const axis = new THREE.Vector3(1,0,0);
  const point = i => new THREE.Vector3().fromBufferAttribute(position, index.getX(i))
    .sub(WHEEL_AT).applyAxisAngle(axis, -WHEEL_TILT);
  let nearest = Infinity, thumb = Infinity, samples = 0;
  const p = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    if (skinIndex.getX(index.getX(i)) !== 2) continue;
    const a = point(i), b = point(i+1), c = point(i+2);
    for (let j = 0; j <= 4; j++) for (let k = 0; k <= 4-j; k++) {
      p.copy(a).multiplyScalar((4-j-k)/4).addScaledVector(b,j/4).addScaledVector(c,k/4);
      const theta = Math.atan2(p.y,p.x), r = Math.hypot(p.x,p.y) - RIM_R;
      assert.ok(Math.sin(theta) < 0.84, 'grip reached flattened rim');
      const cap = theta >= 0.91 && theta <= 0.98;
      const size = cap ? 1.05 - 0.012*Math.abs(2*(theta-0.91)/0.07-1)
        : theta >= 0.818 && theta < 0.91 ? 1.015 : 1;
      const d = Math.hypot(r/rimA(theta), p.z/rimB(theta)) - size;
      nearest = Math.min(nearest, d);
      if (cap && r < 0) thumb = Math.min(thumb, d);
      samples++;
    }
  }
  return { samples, nearest, thumb };
}
let n=0, worst=0, worstDial=0, gripError=0;
const fits = [], maxTris = { phone: 0, high: 0 };
for (const id of Object.keys(LOOKS)) for (const presentation of ['m','f']) {
  const look=armLookOf(id,lookFor('closer',presentation,1));
  for (const quality of ['phone','high']) {
    const reference=buildBlockyArms({look,quality}), revised=buildBlockyArms({look,quality,roundTach:true});
    assert.equal(reference.stats.tris,revised.stats.tris);
    assert.equal(reference.stats.calls,revised.stats.calls);
    maxTris[quality] = Math.max(maxTris[quality], revised.stats.tris);
    if (id === 'mateo-reyes') {
      // The fist is identical across outfits at this scale and quality.
      const fit = gripFit(revised);
      fits.push(fit);
      console.log('grip', presentation, quality, fit);
    }
    // Include the wheel-hub test's deliberately crossed arms beyond the drawn stop.
    for (let i=-44;i<=44;i++) {
      const a=i/20;
      reference.setWheelAngle(a,0);
      revised.setWheelAngle(a,0);
      for (const j of [0,3]) {
        const [grip,wrist,elbow] = revised.sunPoints.slice(j,j+3);
        gripError = Math.max(gripError,grip.distanceTo(reference.sunPoints[j]));
        assert(Math.abs(elbow.distanceTo(wrist)-0.285*Math.sqrt(look.scale))<1e-6,'forearm length');
        const offset=wrist.distanceTo(reference.sunPoints[j+1]);
        assert(offset<0.023 && (offset===0 || (Math.abs(a)>0.55 && Math.abs(a)<1.55)), 'wrist rolls only near twelve');
      }
      if (Math.abs(i)!==21) continue;
      const before=coverage(reference,a), after=coverage(revised,a);
      console.log(JSON.stringify({id,presentation,quality,a,before,after,tris:revised.stats.tris,calls:revised.stats.calls}));
      assert(before.dial>0 && after.dial<before.dial, 'dial coverage');
      assert(after.hub<before.hub && after.hub===0, 'needle hub');
      assert.equal(after.pivot,0,'needle pivot');
      assert(after.top<=before.top,'top speed');
      assert.equal(after.turn,0,'turn distance');
      worstDial=Math.max(worstDial,after.dial);
      worst=Math.max(worst,after.hub);
      n++;
    }
    reference.dispose();
    revised.dispose();
  }
}
assert.ok(n>=64);
assert.equal(gripError,0);
console.log('Peak arm triangles', maxTris);
assert.ok(worstDial < 5800, 'fist over dial at lock');
assert.ok(maxTris.phone <= 15000 && maxTris.high <= 30000, 'arm triangle budget');
assert.equal(fits.length,4);
for (const {nearest, thumb} of fits) {
  assert.ok(nearest > 0, 'grip enters rim or trim');
  assert.ok(thumb < 0.05, 'thumb detached from inside of rim');
}
console.log('PASS',n,'lock cases, worst covered hub pixels',worst,'worst covered dial pixels',worstDial,'grip displacement',gripError);

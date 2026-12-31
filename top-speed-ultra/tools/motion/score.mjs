// node tools/motion/score.mjs tests/out/motion/before-studio before [--resume | --from-samples]
// Use the compiled review page to exercise the same subjects and controls as film.mjs.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const site = resolve(process.argv[2] || 'tests/out/motion/before-studio', 'index.html');
const tag = process.argv[3] || 'before';
assert.match(tag, /^[a-z0-9-]+$/);
const out = resolve('tests/out/motion', tag);
const dir = join(out, 'samples');
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const siteHash = sha(site);
const actors = ['mateo-reyes','luna','danny-tran','chad','kate-morgan','marcus-bell'];
const hz = 60, sides = ['L','R'], markers = ['heel','ball'];
const duration = a => a === 'idle' ? 22 : a === 'sit' || a === 'stool' ? 5.5 : 4;
const deg = 180 / Math.PI;
const sub = (a,b) => a.map((x,i) => x - b[i]);
const dot = (a,b) => a.reduce((s,x,i) => s+x*b[i],0);
const norm = v => Math.hypot(...v);
const range = a => a.length ? [Math.min(...a),Math.max(...a)] : null;
const peak = a => a.length ? Math.max(...a) : null;
const floor = ([x,,z]) => [x,z];
const round = (_,v) => {
  if (typeof v !== 'number') return v;
  assert(Number.isFinite(v));
  return +v.toFixed(6);
};

function flexion(a,b,c) {
  const u = sub(b,a), v = sub(c,b);
  return deg * Math.acos(Math.min(1, Math.max(-1, dot(u,v)/norm(u)/norm(v))));
}

// Logarithm of current times inverse(previous), shortest arc in the parent's frame.
// atan2 cancels the small norm errors introduced by the studio's four-place output.
function angularVelocity([a,b,c,d],[x,y,z,w]) {
  const axis = [x*d-w*a-y*c+z*b, y*d-w*b-z*a+x*c, z*d-w*c-x*b+y*a];
  const scalar = w*d+x*a+y*b+z*c, n = norm(axis);
  const scale = n ? Math.sign(scalar || 1)*hz*deg*2*Math.atan2(n,Math.abs(scalar))/n : 0;
  return axis.map(v => v*scale);
}

// Distance to the convex hull of up to four markers. Inside any triangle gives zero.
// All other projections are onto a boundary segment or its end point.
function offset(p,pts) {
  const cross = (a,b) => (a[0]-p[0])*(b[1]-p[1])-(a[1]-p[1])*(b[0]-p[0]);
  let nearest = Infinity;
  for (const [i,a] of pts.entries()) {
    nearest = Math.min(nearest,norm(sub(p,a)));
    for (let j=i+1;j<pts.length;j++) {
      const b=pts[j], v=sub(b,a), w=sub(p,a);
      const t=Math.min(1, Math.max(0, dot(w,v)/(dot(v,v)||1)));
      nearest=Math.min(nearest,norm(sub(w,v.map(x=>x*t))));
      for (let k=j+1;k<pts.length;k++) {
        const c=pts[k], x=cross(a,b), y=cross(b,c), z=cross(c,a);
        if ((x>0 && y>0 && z>0) || (x<0 && y<0 && z<0)) return 0;
      }
    }
  }
  return nearest;
}

// Keep marker identity constant even when weight rolls from heel to ball.
function slides(rows,side,marker,threshold,flat) {
  const spans=[];
  const at=k=>rows[k]['foot'+side][marker];
  const down=k=>flat ? markers.every(m=>Math.abs(rows[k]['foot'+side][m][1])<=threshold)
    : at(k)[1]<=threshold;
  for(let i=0;i<rows.length;) {
    if(!down(i)) { i++; continue; }
    const start=i, origin=floor(at(i));
    let maxCm=0,atTick=i;
    while(i<rows.length && down(i)) {
      const cm=100*norm(sub(floor(at(i)),origin));
      if(cm>maxCm){maxCm=cm;atTick=i}
      i++;
    }
    if(i-start>=7) spans.push({side,marker,start,end:i-1,maxCm,atTick});
  }
  return spans;
}

function measure({who,action,rows,names,meta}) {
  const joints = Object.fromEntries(names.map(name => [name,
    {speedDegSec:0,speedTick:null,accelDegSec2:0,accelTick:null}]));
  let prior;
  const energy=[],balance=[],floorLow=[],angles={kneeL:[],kneeR:[],elbowL:[],elbowR:[]};
  let unsupported=0,seated=0;
  for(const [i,r] of rows.entries()) {
    assert(Math.abs(r.t-i/hz)<.000051);
    assert.equal(r.quat.length,names.length);
    const pts=[];
    for(const side of sides) {
      const foot=r['foot'+side];
      angles['knee'+side].push(flexion(r['thigh'+side],r['knee'+side],foot.ankle));
      angles['elbow'+side].push(flexion(r['shoulder'+side],r['elbow'+side],r['hand'+side]));
      for(const m of markers) if(foot[m][1]<=.019) pts.push(floor(foot[m]));
    }
    if(r.sitting) seated++;
    else if(!pts.length) unsupported++;
    else balance.push(offset(floor(r.hips),pts)*100);
    if(r.contact.feetLow!==9) floorLow.push(r.contact.feetLow*100);
    for(const q of r.quat) assert(Math.abs(norm(q)-1)<.001);
    if(!i) continue;
    const omega=r.quat.map((q,j)=>angularVelocity(rows[i-1].quat[j],q));
    let sumSq=0;
    for(const [j,v] of omega.entries()) {
      const joint=joints[names[j]],speed=norm(v);
      sumSq+=speed*speed;
      if(speed>joint.speedDegSec){joint.speedDegSec=speed;joint.speedTick=i}
      if(prior) {
        const accel=hz*norm(sub(v,prior[j]));
        if(accel>joint.accelDegSec2){joint.accelDegSec2=accel;joint.accelTick=i}
      }
    }
    prior=omega;
    energy.push(Math.sqrt(sumSq/names.length));
  }
  const windows=(limit,flat=false)=>sides.flatMap(s=>markers.flatMap(m=>slides(rows,s,m,limit,flat)));
  const stance=windows(.005,true), lowMarker=windows(.01);
  const supported=new Set();
  for(const {start,end} of stance) for(let i=start;i<=end;i++) supported.add(i);
  const drift=spans=>peak(spans.map(s=>s.maxCm));
  return {who,action,mode:meta.mode,samples:rows.length,hipCm:range(rows.map(r=>r.hips[1]*100)),
    flexDeg:Object.fromEntries(Object.entries(angles).map(([k,v])=>[k,range(v)])),
    stance,stanceTicks:supported.size,slideCm:drift(stance),
    lowMarker,markerAt10mmCm:drift(lowMarker),markerAt19mmCm:drift(windows(.019)),
    footLowCm:range(floorLow),footSamples:floorLow.length,
    support:{maxCm:peak(balance),meanCm:balance.length?balance.reduce((a,b)=>a+b,0)/balance.length:null,
      samples:balance.length,unsupported,seated},
    joints,energy};
}
function corr(x,y) {
  assert.equal(x.length,y.length);
  const centered=a=>{const mean=a.reduce((s,v)=>s+v,0)/a.length;return a.map(v=>v-mean)};
  const u=centered(x),v=centered(y);
  const product=norm(u)*norm(v);
  return product>1e-8 ? Math.max(-1,Math.min(1,dot(u,v)/product)) : null;
}

// Arithmetic checks for sign flips, straight and flexed limbs and degenerate contacts.
const q=[0,0,0,1],s=Math.SQRT1_2;
assert.equal(norm(angularVelocity(q,q.map(v=>-v))),0);
assert(Math.abs(angularVelocity(q,[0,0,s,s])[2]-90*hz)<1e-6);
assert.equal(flexion([0,0,0],[0,1,0],[0,2,0]),0);
assert.equal(flexion([0,0,0],[0,1,0],[1,1,0]),90);
assert.equal(offset([.2,.2],[[0,0],[1,0],[0,1]]),0);
assert.equal(offset([1,.2],[[0,0],[0,1]]),1);
assert.equal(offset([1,0],[[0,0],[0,0]]),1);
assert.equal(corr([1,1],[2,3]),null);
assert(Math.abs(corr([1,2],[2,1])+1)<1e-6);

const roll=Array.from({length:7},(_,i)=>({footL:{heel:[i*.01,0,0],ball:[i*.01,.03,0]}}));
assert.equal(slides(roll,'L','heel',.005,true).length,0);
assert.equal(slides(roll,'L','heel',.01,false)[0].maxCm,6);
for(const f of roll)f.footL.ball[1]=0;
assert.equal(slides(roll,'L','heel',.005,true)[0].maxCm,6);

mkdirSync(dir,{recursive:true});
mkdirSync('docs/motion',{recursive:true});
const cached = process.argv.includes('--from-samples') ? JSON.parse(readFileSync(join(out,'metrics.json'))) : null;
if(cached) assert.equal(cached.siteHash,siteHash);
const browser = cached ? null : await chromium.launch({executablePath:process.env.MOTION_CHROME || undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const errors=[],records=[],pairs=[];
try {
  const page=await browser?.newPage();
  page?.on('pageerror',e=>errors.push(e.message));
  await page?.goto(pathToFileURL(site).href+'?capture=1&w=216&h=288');
  await page?.waitForFunction(()=>window.__studio?.ready,null,{timeout:300000});
  const {names,actions,people}=cached || await page.evaluate(()=>{
    const {names,actions,people}=window.__studio;return {names,actions,people};
  });
  assert.equal(new Set(names).size,26);
  assert.equal(new Set(actions).size,32);
  assert.equal(actions.length,32);
  const cast=cached?.cast || Object.fromEntries(people);
  for(const who of actors) assert(cast[who]);
  console.log(new Date(),siteHash,actors.length,actions.length,names.length);
  for(const action of actions) {
    assert.match(action,/^[a-z0-9-]+$/);
    const group=[];
    for(const who of actors) {
      const file=join(dir,who+'--'+action+'.json.gz');
      const steps=duration(action)*hz;
      let take;
      if(cached || (process.argv.includes('--resume') && existsSync(file))) {
        take=JSON.parse(gunzipSync(readFileSync(file)));
      } else {
        const trace=await page.evaluate(({who,action,hz,steps,siteHash})=>{
          const studio=window.__studio,rows=[];
          const meta=studio.setup(who,action,'pair',1);
          const box={x:0,z:['rise','sit','stool'].includes(action)?-.55:0,r:.3};
          for(let i=0;i<=steps;i++) {
            if(i)studio.advance(1/hz,false);
            rows.push({...studio.sample(),contact:studio.contact(box)});
          }
          return JSON.stringify({who,action,hz,siteHash,names:studio.names,meta,rows});
        },{who,action,hz,steps,siteHash});
        assert.deepEqual(errors,[]);
        take=JSON.parse(trace);
        writeFileSync(file+'.tmp',gzipSync(trace,{level:3}));
        renameSync(file+'.tmp',file);
      }
      assert.equal(take.siteHash,siteHash);
      assert.equal(take.who,who);
      assert.equal(take.action,action);
      assert.equal(take.hz,hz);
      assert.deepEqual(take.names,names);
      assert.equal(take.rows.length,steps+1);
      const record=measure(take);
      records.push(record);
      for(const other of group) pairs.push({action,a:other.who,b:who,r:corr(other.energy,record.energy)});
      group.push(record);
      console.log(new Date(),records.length,action,who,record.footSamples,record.slideCm);
    }
  }
  assert.equal(records.length,192);
  assert.equal(pairs.length,480);
  assert.deepEqual(errors,[]);
  const data={tag,siteHash,scorerHash:sha(new URL(import.meta.url)),hz,actors,cast,names,actions,records,pairs};
  writeFileSync(join(out,'metrics.json'),JSON.stringify(data,round));
  writeFileSync('docs/motion/METRICS-'+tag.toUpperCase()+'.md',report(data));
  console.log('Finished',out);
} finally {
  await browser?.close();
}

function report(data) {
  const {cast,records,pairs,actions}=data;
  const f=(v,k=1)=>v==null?'·':v.toFixed(k);
  const span=(r,k=1)=>r?r.map(n=>f(n,k)).join('–'):'·';
  const each=(a,fn)=>a.map(fn).filter(Number.isFinite);
  const best=(a,fn)=>a.filter(x=>Number.isFinite(fn(x))).sort((x,y)=>fn(y)-fn(x))[0];
  const lift=(r,key)=>best(Object.keys(r.joints),joint=>r.joints[joint][key]);
  const jointMax=(r,key)=>r.joints[lift(r,key)][key];
  const common=records.reduce((n,r)=>n+r.samples,0);
  const withSkin=records.reduce((n,r)=>n+r.footSamples,0);
  const lines=[
    '# Motion measurements | '+tag.toUpperCase(),
    '',
    'The studio advanced each of its '+actions.length+' actions on six actors at 60 Hz, LOD 1. The '+records.length+' takes contain '+common.toLocaleString('en-US')+' samples including each initial pose. The studio returned a skinned foot height for '+withSkin.toLocaleString('en-US')+' samples. There are '+pairs.length+' pair comparisons. These are observations on a flat studio floor. They do not certify the in-game tests, visual quality or performance.',
    '',
    '## Comparison across the six actors',
    '',
    'Distances are in cm. Slide, single-marker excursion, support offset and joint speed show the largest value from any actor. Low is the smallest signed height of the measured foot vertices. The final columns compare same-action motion at matched times across all 15 pairs. A dot marks unavailable data.',
    '',
    '| Action | Slide | One marker | Low | Support offset | Peak °/s | Pair r range | Highest r |',
    '|---|---:|---:|---:|---:|---:|---:|---|'
  ];
  for(const a of actions) {
    const group=records.filter(r=>r.action===a),compare=pairs.filter(p=>p.action===a);
    const most=best(compare,p=>p.r), low=range(each(group,r=>r.footLowCm?.[0]));
    lines.push('| '+[a,f(peak(each(group,r=>r.slideCm)),2),f(peak(each(group,r=>r.markerAt10mmCm)),2),f(low?.[0],2),
      f(peak(each(group,r=>r.support.maxCm))),f(peak(each(group,r=>jointMax(r,'speedDegSec'))),0),
      span(range(each(compare,p=>p.r)),3),most?cast[most.a]+' + '+cast[most.b]:'·'].join(' | ')+' |');
  }
  lines.push('',
    '## Reading a take',
    '',
    '* The full studio cycle is 22 s for idle, 5.5 s for sit and stool, 4 s otherwise. Rise starts from the studio’s pre-seated pose. This includes transitions and settling beyond the end of shorter reel edits.',
    '* Slide estimates a flat plant when heel and ball on the same foot both stay within 5 mm of floor level for at least 100 ms. The score is the largest horizontal excursion from the interval’s start, measured separately for each marker on each foot. Coverage gives the share of all ticks in a qualifying interval on either foot, including entry and exit poses. A low score can reflect limited contact during the actual action.',
    '* One marker repeats the measurement with only one point at or below 1 cm. Heel roll can produce large excursions even with a fixed pivot. The raw data also includes the 1.9 cm screen used for the contact display. The markers follow the ankle bone from a rest-pose estimate. They cannot identify animator lock state, toe flex or intentional pivots.',
    '* Low is the signed minimum world height at each tick across the active skinned mesh vertices picked by the studio for the feet. Positive values are above the floor. Separate shoe accessories or another mesh may extend farther. A missing-vertex sentinel of 9 m is discarded.',
    '* Knee and elbow flexion use the angles between consecutive world-space limb segments. Zero is straight. The per-side ranges are unsigned degrees and cannot determine reverse bending. Hip height is world Y.',
    '* Balance uses the horizontal distance of the hip projection from the convex hull of heel and ball markers at or below 1.9 cm. Zero means inside. Offset reports the mean and maximum during supported ticks, excluding the studio’s seated flag. In flight or without a low marker there is no offset. A running body can move outside the support area. This estimate lacks mass and momentum.',
    '* Every common bone uses the shortest local quaternion difference in its parent frame. Speed is the angular velocity magnitude in °/s. Acceleration is the magnitude of the vector change per second in °/s². Peaks are unfiltered. Four-place sample rounding introduces noise, particularly in second differences. No separate sculpted finger rigs, face UVs or whole-group rotation are included.',
    '* For each action, Pearson r compares the two actors’ RMS angular speed over all 26 common bones at each matched tick, with no lag adjustment. A shared start cue can increase correlation. The metric does not compare pose directions or establish that a crowd marches in step. Constant signals give no correlation.',
    '',
    '## Each take',
    '',
    'Left and right use the actor’s own sides. Speed and acceleration each show the peak joint and value. The two peaks may occur at different times. Pair r identifies the closest of the five other actors on the same action.',
    '');
  for(const id of actors) {
    lines.push('### '+cast[id]+' ('+id+')','',
      '| Action | Slide | Coverage | One marker | Low | Knee L / R | Elbow L / R | Hip | Offset mean / max | Speed | Acceleration | Pair r |',
      '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|');
    for(const r of records.filter(t=>t.who===id)) {
      const vals=prefix=>sides.map(s=>span(r.flexDeg[prefix+s],0)).join(' / ');
      const rate=key=>lift(r,key)+' '+f(jointMax(r,key),0);
      const near=best(pairs.filter(p=>p.action===r.action && (p.a===id || p.b===id)),p=>p.r);
      lines.push('| '+[r.action,f(r.slideCm,2),f(100*r.stanceTicks/r.samples,0)+'%',f(r.markerAt10mmCm,2),f(r.footLowCm?.[0],2),vals('knee'),vals('elbow'),span(r.hipCm),
        f(r.support.meanCm)+' / '+f(r.support.maxCm),rate('speedDegSec'),rate('accelDegSec2'),
        near?cast[near.a===id?near.b:near.a]+' '+f(near.r,3):'·'].join(' | ')+' |');
    }
    lines.push('');
  }
  lines.push('## Reproduction','',
    'Run from the game directory against the same compiled studio. Set `MOTION_CHROME` to a compatible local Chromium executable if Playwright has no installed shell. The capture advances the studio without drawing each sample. Raw traces are simulation measurements from a separate run of the same controls. The saved video itself is not the source of the numbers.',
    '',
    '    node tools/motion/score.mjs '+(process.argv[2]||'tests/out/motion/before-studio')+' '+tag,
    '',
    'The original studio HTML has SHA-256 `'+siteHash+'`. Append `--resume` to reuse existing samples and run the missing cases or `--from-samples` to recompute a completed report without launching a browser. The runner checks every cached studio hash.',
    '',
    'Local output lives under `tests/out/motion/'+tag+'/`. Each `samples/<id>--<action>.json.gz` contains the tick-wise world coordinates in metres, local quaternions in bone name order and contact measurements. `metrics.json` contains all joint peaks and tick indices, marker windows, offset coverage, RMS traces and pairwise correlations. Tick zero is the initial pose. Tick n is n/60 seconds. The energy array starts at tick one.','');
  return lines.join('\n');
}

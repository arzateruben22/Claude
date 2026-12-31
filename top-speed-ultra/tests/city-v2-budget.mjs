// From top-speed-ultra after both full camera runs:
//   node tests/city-v2-budget.mjs [--before-dir=...] [--after-dir=...] [--json=...]
//   node tests/city-v2-budget.mjs --before-only    # coverage and costs only, no comparison
//   node tests/city-v2-budget.mjs --self-test      # in-memory counterexamples, no game result
//   node tests/city-v2-budget.mjs --break-peak     # deliberately fail the comparison, source records untouched
// By default verify captures against the actual saved baseline and dist HTML. Override --before-html=
// and --after-html= when testing other builds. Timing here is the software renderer's, never a phone FPS claim.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {gzipSync} from 'node:zlib';
import {captures,expected,evidence,root,sameView} from '../tools/city-v2/proof.mjs';
import {stations} from '../tools/city-v2/points.mjs';

const str = {type:'string'}, flag = {type:'boolean'};
const {values:v} = parseArgs({options:{
  'before-dir':str, 'after-dir':str, 'before-html':str, 'after-html':str, json:str,
  'before-only':flag, 'break-peak':flag, 'self-test':flag
}});
const growth = 6_000_000; // Budget in decimal bytes. Both the downloadable single file and gzip.
const limits = {ultra:{calls:1.1, tris:1.1, gpuBytes:1, peakBytes:1},
               retro:{calls:1, tris:1, gpuBytes:1, peakBytes:1, textures:1, programs:1}};
const conditions = {noon:['day','clear'], golden:['sunset','clear'], night:['night','clear'], wet:['night','rain']};
const fields = ['calls','tris','gpuBytes','peakBytes','textures','programs','heapBytes','frameMs'];
const median = data => {
  const a = [...data].sort((x,y)=>x-y);
  return (a[Math.floor((a.length-1)/2)] + a[Math.floor(a.length/2)])/2;
};

function build(path) {
  const file = readFileSync(path);
  return {gameBytes:file.length, gzipBytes:gzipSync(file).length, hash:createHash('sha256').update(file).digest('hex')};
}

function validate(rows, game) {
  assert.equal(rows.size,384,'24 cameras × 4 light conditions × 2 looks × 2 orientations required');
  for (const name of expected) {
    const r = rows.get(name), [area,id,lighting,quality,shape] = name.split('-');
    const point = area+'-'+id, s = stations.find(p=>p.point===point);
    assert(r && s,'missing '+name);
    const [time,weather] = conditions[lighting];
    const ultra = quality==='ultra';
    const match = {name,point,id:s.id,s:s.s,reverse:s.reverse,right:s.right,cam:s.cam,quality,shape,
      lighting,time,weather,actualQuality:ultra?'ultra':'low',style:ultra?'standard':'retro',dpr:3,...game};
    for (const [k,val] of Object.entries(match)) assert.equal(r[k],val,name+' '+k);
    if (s.lane != null) assert.equal(r.lane,s.lane,name+' lane');
    assert.equal(r.gpu.lost,0,name+' context lost');
    for (const n of [r.calls,r.tris,r.gpu.bytes,r.gpu.peakBytes,r.textures,r.programs,r.heapBytes])
      assert(Number.isSafeInteger(n) && n>0,name+' missing or malformed counter');
    assert(r.gpu.peakBytes >= r.gpu.bytes,name+' impossible peak');
    for (const n of [r.x,r.z,r.heading,r.lookYaw,r.frameMs]) assert(Number.isFinite(n),name+' invalid pose or timing');
    assert(r.frameMs>0 && r.ms.length>0 && r.ms.every(n=>Number.isFinite(n)&&n>0),name+' empty frame timing');
    assert(Math.abs(r.ms.reduce((a,b)=>a+b,0)/r.ms.length-r.frameMs)<.001,name+' frame average mismatch');
  }
}

function summarize(rows) {
  const result = {};
  for (const quality of Object.keys(limits)) {
    const subset = [...rows.values()].filter(r=>r.quality===quality);
    result[quality] = {};
    for (const area of ['all','harbor','diamond']) {
      const group = subset.filter(r=>area==='all'||r.point.startsWith(area));
      const summary = {frames:group.length, medianMs:median(group.map(r=>r.frameMs))};
      for (const field of fields) {
        const value = r => field==='peakBytes' ? r.gpu.peakBytes : field==='gpuBytes' ? r.gpu.bytes : r[field];
        const worst = group.reduce((a,b)=>value(b)>value(a)?b:a);
        summary[field] = {value:value(worst),name:worst.name};
      }
      result[quality][area] = summary;
    }
  }
  return result;
}

function compare(a,b) {
  const checks = [];
  for (const [name,r] of a.rows) {
    const s=b.rows.get(name);
    sameView(r,s);
    for (const k of ['lane','lookYaw','canvas']) assert.deepEqual(s[k],r[k],name+' mismatched '+k);
    assert.equal(s.ms.length,r.ms.length,name+' different frame counts');
  }
  for (const [quality,properties] of Object.entries(limits)) {
    // The ceilings apply to the worst scene across both corridors, even when the hot spot moves.
    for (const [field,ratio] of Object.entries(properties)) {
      const from=a.summary[quality].all[field], to=b.summary[quality].all[field];
      checks.push({metric:quality+' '+field,before:from.value,after:to.value,limit:Math.floor(from.value*ratio),
        beforeView:from.name,afterView:to.name});
    }
  }
  for (const field of ['gameBytes','gzipBytes'])
    checks.push({metric:field,before:a.game[field],after:b.game[field],limit:a.game[field]+growth});
  // Compare like-for-like using the middle paired ratio, so one expensive scene can't swamp all 192 cases.
  const ratios=[...a.rows.values()].filter(r=>r.quality==='retro').map(r=>b.rows.get(r.name).frameMs/r.frameMs);
  checks.push({metric:'retro software time ratio (paired median)',before:1,after:median(ratios),limit:1});
  return checks.map(c=>({...c,pass:c.after<=c.limit}));
}

function snapshot(rows,game) {
  validate(rows,game);
  return {rows,game,summary:summarize(rows)};
}

function selfTest() {
  // Numeric fixtures never write to the capture directory and never count as evidence.
  const game={gameBytes:9e6,gzipBytes:4e6,hash:'fixture'};
  const rows=new Map(expected.map(name=>{
    const [area,n,lighting,quality,shape]=name.split('-'), p=stations.find(s=>s.point===area+'-'+n);
    const [time,weather]=conditions[lighting];
    return [name,{...p,...game,name,lighting,time,weather,quality,shape,dpr:3,actualQuality:quality==='ultra'?'ultra':'low',
      style:quality==='ultra'?'standard':'retro',calls:100,tris:5000,gpu:{bytes:1000,peakBytes:1100,lost:0},
      textures:40,programs:20,heapBytes:5000,x:1,z:2,heading:3,lookYaw:0,ms:[4,6],frameMs:5}];
  }));
  const a=snapshot(rows,game);
  assert(compare(a,a).every(c=>c.pass));
  const changed=structuredClone(rows);
  changed.delete(expected[0]);
  assert.throws(()=>snapshot(changed,game),/24 cameras/);
  const wrong=structuredClone(rows);
  wrong.get(expected[2]).x+=1;
  assert.throws(()=>compare(a,snapshot(wrong,game)),/mismatched x/);
  for (const [quality,key] of [['ultra','calls'],['ultra','tris'],['ultra','peakBytes'],['ultra','gpuBytes'],
                               ['retro','calls'],['retro','tris'],['retro','textures'],['retro','programs']]) {
    const test=structuredClone(rows), r=test.get('diamond-12-wet-'+quality+'-tall');
    if (key==='gpuBytes') r.gpu.bytes++;
    else if (key==='peakBytes') r.gpu.peakBytes++;
    else r[key]=Math.floor(r[key]*limits[quality][key])+1;
    assert(compare(a,snapshot(test,game)).some(c=>!c.pass&&c.metric===quality+' '+key),key);
  }
  const slower=structuredClone(rows);
  for (const r of slower.values()) if(r.quality==='retro'){r.frameMs=6;r.ms=[5,7]}
  assert(compare(a,snapshot(slower,game)).some(c=>!c.pass&&c.metric.includes('software')));
  for (const key of ['gameBytes','gzipBytes']) {
    const larger=structuredClone(rows), big={...game,[key]:game[key]+growth+1};
    for (const r of larger.values()) r[key]=big[key];
    assert(compare(a,snapshot(larger,big)).some(c=>!c.pass&&c.metric===key));
  }
  console.log('Counterexamples rejected: missing frame, wrong pose, Ultra geometry and memory, Retro cost and timing, raw and gzip growth. No game measurements.');
}

function run() {
  const read = phase => snapshot(captures(v[phase+'-dir']??join(evidence,phase)),
    build(v[phase+'-html']??join(phase==='before'?join(evidence,'original'):join(root,'dist'),'top-speed-ultra.html')));
  const a=read('before');
  const output={before:{game:a.game,summary:a.summary},phoneFPS:'NOT PROVEN'};
  if(v['before-only']) {
    assert(!v['break-peak']);
    console.log('Baseline only. No budget comparison.');
  } else {
    const b=read('after');
    if(v['break-peak']) {
      b.rows.get(expected[0]).gpu.peakBytes = a.summary.ultra.all.peakBytes.value+1;
      b.summary=summarize(b.rows);
      console.error('DELIBERATE FAILURE. Changed one Ultra peak in memory.');
    }
    output.after={game:b.game,summary:b.summary};
    output.checks=compare(a,b);
    console.table(output.checks);
    if(output.checks.some(c=>!c.pass))process.exitCode=1;
  }
  for (const phase of ['before','after']) if(output[phase]) for(const [q,areas] of Object.entries(output[phase].summary))
    for(const [area,s] of Object.entries(areas)) if(area!=='all')
      console.log(phase,q,area,s.frames,'views. Peak bytes',s.peakBytes.value,s.peakBytes.name,
        'Calls',s.calls.value,s.calls.name,'Triangles',s.tris.value,s.tris.name,'Median ms',s.medianMs.toFixed(2));
  console.log('GPU memory is modelled. Timing measures the test machine. iPhone FPS and memory safety NOT PROVEN.');
  if(v.json&&!v['break-peak'])writeFileSync(v.json,JSON.stringify(output,null,2)+'\n');
}
if(v['self-test']) selfTest();
else run();

// node tests/frame-report.mjs tests/out/r7/before tests/out/r7/after control/gfx/r7-smoothness
// Read the raw frame-pacing.mjs samples. Missing profiles are gaps, never zeroes.
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { venueBrowser } from './venue-browser.mjs';

const [before,after,out] = process.argv.slice(2);
assert(out,'Pass two frame-pacing output folders and a chart destination.');
mkdirSync(out,{recursive:true});
const scenes = {
  menu:'Menu to road', freeway:'Freeway · 150+ mph', pursuit:'Pursuit · Heat 5',
  anaheim:'Anaheim traffic','vv-loop':"V&V · park to return",'diamond-loop':'Taproom · park to return',
  switches:'Quality switches',patio:'V&V · night patio',taproom:'Taproom · night',
};
const qualities = ['low','high','ultra'];
const csv = ['width,quality,scene,version,seconds,frames,p50_ms,p95_ms,p99_ms,max_ms,over33,over50,idle,peak_MiB,through_walk_MiB,step_ms,first_walk_frame_ms,worst_step_frame_ms,back_ms,start_ms,calls,triangles,build_sha256,min_mph,max_mph,travel_m,min_traffic,max_traffic,min_units,max_units,crowd_target'];
let pairs=0;
function summary(width,quality,scene,folder) {
  const path=join(folder,[scene,width,quality].join('-')+'.json');
  if(!existsSync(path))return null;
  const r=JSON.parse(readFileSync(path));
  assert(r.width===width && r.quality===quality && r.scene===scene && r.n===r.ticks.length);
  const a=r.ticks.map(x=>x[0]).sort((a,b)=>a-b);
  assert(a.every(t=>Number.isFinite(t)&&t>=0));
  const duration=a.reduce((sum,t)=>sum+t,0);
  assert(duration>=r.seconds*1000 && r.seconds>=60);
  for(const p of [50,95,99])assert.equal(a[Math.ceil(r.n*p/100)-1],r['p'+p]);
  assert.equal(a.at(-1),r.max);
  for(const t of [33,50])assert.equal(a.filter(x=>x>t).length,r['over'+t]);
  assert.match(r.sha,/^[0-9a-f]{64}$/);
  const drive=['freeway','pursuit','anaheim','switches'].includes(scene);
  if(drive)assert(r.moved>0 && r.maxTraffic>0,scene+' needs motion in traffic');
  if(scene==='freeway')assert(r.minSpeed>=150,'freeway cruise dropped under 150 mph');
  if(scene==='pursuit')assert(r.minUnits===5,'Heat 5 lost a unit');
  const gaps=r.ticks.filter(x=>x[1]==='get-out').map(x=>x[0]);
  const row = [width,quality,scene,folder===before?'base':'r7',duration/1000,r.n,r.p50,r.p95,r.p99,r.max,
    r.over33,r.over50,r.idle,r.peak,r.stepPeak||null,r.step,r.step ? r.ticks.find(x=>x[2]==='walk')?.[0] : null,gaps.length?Math.max(...gaps):null,r.back,r.start,r.calls,r.triangles,r.sha,
    ...(drive?[r.minSpeed,r.maxSpeed,r.moved,r.minTraffic,r.maxTraffic,r.minUnits,r.maxUnits]:Array(7).fill(null)),
    r.people||null];
  csv.push(row.map(x=>typeof x==='number'?Math.round(x*10)/10:x).join(','));
  return [r.p50,r.p95,r.p99,r.max];
}
const browser=await venueBrowser();
try {
  const page=await browser.newPage({viewport:{width:1480,height:878}});
  for(const width of [375,393,1440]){
    const rows=Object.entries(scenes).map(([scene,label])=>[label,qualities.map(q=>{
      const pair=[before,after].map(dir=>summary(width,q,scene,dir));
      if(pair.every(Boolean))pairs++;
      return pair;
    })]);
    if(!rows.some(([,r])=>r.flat().some(Boolean)))continue;
    await page.evaluate(({width,rows})=>{
      document.body.style.margin='0';
      const cv=document.createElement('canvas');
      cv.width=1480;cv.height=878;document.body.replaceChildren(cv);
      const g=cv.getContext('2d');
      const fg='#f0f4fd',muted='#aebed2',colors=['#e7b780','#65dfda'];
      function text(s,x,y,color=fg,size=16,bold=false){
        g.fillStyle=color;g.font=(bold?'bold ':'')+size+'px sans-serif';g.fillText(s,x,y);
      }
      function box(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
      box(0,0,1480,878,'#0b1623');
      text('Frame intervals   /   '+width+' px   ·   DPR '+(width===393?3:1),32,45,fg,28,true);
      text('BASE',765,43,colors[0],16,true);text('ROUND 7',840,43,colors[1],16,true);
      text('Median ●    p95 ▮    p99 │    Maximum  ×',970,43,fg,16);
      text('Chromium on SwiftShader   ·   Software rendering on a shared host   ·   Milliseconds, logarithmic axis   ·   Values at right are p95 in ms',32,79,muted);
      rows.forEach(([label],i)=>{
        const y=170+i*73;
        if(i%2===0)box(16,y,1448,72,'#142537');
        text(label,35,y+42,fg,17,true);
      });
      for(let j=0;j<3;j++){
        const x0=255+j*406;
        const x=v=>x0+Math.max(0,Math.min(6,Math.log10(v)))*51;
        text(['Low','High / HD','Ultra'][j],x0,125,fg,21,true);
        for(let k=0;k<7;k++){
          box(x0+k*51,170,1,655,'#324052');
          text(['1','10','100','1k','10k','100k','1M'][k],x0+k*51-6,155,muted,13);
        }
        rows.forEach(([,r],i)=>r[j].forEach((a,version)=>{
          const y=195+i*73+version*23,c=colors[version];
          if(!a){text('pending',x0+322,y+5,muted,13);return;}
          const [med,p95,p99,max]=a.map(x);
          box(med,y-1,max-med,2,c); box(p95-3,y-7,6,14,c); box(p99-1,y-7,2,14,c);
          g.beginPath();g.arc(med,y,5,0,Math.PI*2);g.fill();
          g.strokeStyle=c;g.lineWidth=2;g.beginPath();
          g.moveTo(max-4,y-4);g.lineTo(max+4,y+4);g.moveTo(max-4,y+4);g.lineTo(max+4,y-4);g.stroke();
          text(Math.round(a[1]).toLocaleString('en-US'),x0+322,y+5,c,15,true);
        }));
      }
      text('Each run lasts at least 60 seconds. A long handoff or quality switch extends the run. Counts include ticks with no draw.',32,855,muted,15);
    },{width,rows});
    const bytes=await page.screenshot({path:join(out,'pace-'+width+'.jpg'),type:'jpeg',quality:80});
    assert(bytes.length<400000,'Oversize chart');
  }
}finally{await browser.close();}
writeFileSync(join(out,'timings.csv'),csv.join('\n')+'\n');
console.log(pairs+' paired cases, '+(csv.length-1)+' captures');

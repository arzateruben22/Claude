// Exercise the same baked map and city objects as the browser, without WebGL.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const result = await build({
  stdin: { contents: "export * from './src/game/world/FreewayReturn'; export {Traffic} from './src/game/traffic/Traffic'; export { Network } from './src/game/world/Network'; export { CarPhysics } from './src/game/vehicle/Physics'", resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
  plugins: [{ name: 'raw', setup(b) {
    b.onLoad({filter:/drive\.json$/}, async ({path}) => ({ contents: await readFile(path,'utf8'), loader:'text' }));
  } }],
});
const {Network, followReturn, transferReturn, Traffic, freewayReturn, CarPhysics} = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
const net=await Network.load(),dt=1/120;
const controls={steer:0,throttle:.4,brake:0,handbrake:false}, car=new CarPhysics();
const traffic=new Traffic(net,8);
traffic.level.perKmLane=0; // the only cars here are the ones explicitly injected below
traffic.cop.top=24;
const targets=new Set(), plots=[];
// Trace both ends of every reassignment, plus the five individual fits and eight cloverleaf merges.
const changed=new Set([339,1026,46,179,344,369,1074,589,332,821,218,447,980,1128,609,734,924,877,844,94,1113,800,122,176,319,533,684,764,808,1042]);
let count=0,freeways=0,passed=0,ai=0,steps=0,lowest=Infinity,maxJump=0,angle=0;
const failures=[];
for(const source of net.paths.filter(p=>!p.next)){
  const lane=freewayReturn(net,source);
  if(!lane)continue;
  if(lane.len>900) console.log("long approach",source.id,lane.target.id,lane.len.toFixed(1));
  // Bound by the actual route length and speed floor, including the
  // longest tapered return. A stationary tick still fails immediately.
  const budget=Math.ceil((lane.len+7)/(dt*7));
  assert(!targets.has(lane.target),'two returns use the same merge');
  targets.add(lane.target);
  count++;
  if(source.main)freeways++;
  const speed=source.main?25:19, start=Math.max(.1,lane.fromS-4), offset=source.main?source.laneCenter(1):0;
  car.impacts.length=0;
  car.placeAt(source,start,offset,speed);
  let path=source, entered=false;
  const points=[];
  for(let i=0;i<budget;i++){
    const old=car.vx;
    car.step(dt,controls,path,net);
    const q=followReturn(net,car,path,dt);
    if(q){path=q.path;car.s=q.s;car.d=q.d;}
    if(path===lane)entered=true;
    const ds=Math.hypot(car.x-car.px,car.z-car.pz),dh=Math.abs(car.psi-car.ppsi);
    maxJump=Math.max(maxJump,ds);lowest=Math.min(lowest,car.vx);angle=Math.max(angle,dh);
    if(car.impacts.length || car.vx<7 || ds<dt*6 || ds>.34 || dh>.065 || Math.abs(old-car.vx)>dt*14) {
      failures.push([source.id,car.s.toFixed(1),car.vx.toFixed(1),ds.toFixed(3),dh.toFixed(3),car.impacts.length]);
      break;
    }
    steps++;
    if(i%24===0 && (source.main || changed.has(source.id))) points.push([car.x,car.z,car.vx]);
    if(path===lane.target){assert(entered);passed++;break;}
  }
  if(points.length) plots.push({label:source.main ? source.label : 'Ramp '+source.id+' → '+lane.target.id,points});
  changed.delete(source.id);
  // Run Traffic.step with the actual class and right of way logic. Keep
  // the observer off the lane so no driver yields to the test camera.
  for(const cop of [false,true]){
    const v=cop?24:15, index=source.laneOf(offset);
    const t={...source.at(start,offset),path:source,s:start,d:offset,v,v0:v,cop,
      cls:0,spin:0,lane:index,from:index,to:index,sig:0,sigT:0,t:-1,side:1,
      touched:-99,stopT:0,hitT:0,acc:0,id:1,decide:100,bold:false};
    const observer={...source.at(start,source.paveR+20),path:source,s:start-1,d:source.paveR+20,v:10,len:4,wid:2};
    traffic.cars=[t];
    let pos=t.path.at(start,offset), entered=false;
    for(let i=0;i<budget;i++){
      traffic.step(dt,observer,i*dt);
      assert.equal(traffic.cars.length,1,'despawn at '+source.id);
      if(t.path===lane)entered=true;
      const pt={x:t.x,z:t.z},ds=Math.hypot(pos.x-pt.x,pos.z-pt.z);
      assert(ds<.37 && ds>.045,'AI discontinuity on '+source.id+' at '+t.s+' step '+ds);
      if(t.path===lane.target){assert(entered);ai++;break;}
      pos=pt;
    }
  }
}
console.log({count,freeways,passed,ai,steps,lowest,maxJump,angle});
assert.deepEqual(failures,[]);
assert.equal(passed,count);
assert.equal(ai,count*2);
assert(count>=221 && freeways>=7);
assert.equal(changed.size,0);

// A street hand-off is 30 m before the terminal. These two ramps also
// serve freeway-only modes, whose elevated fallback starts 75 m out.
// Exercise the same cached pairs after all 221 full fallback runs above.
const exits=JSON.parse(await readFile('src/data/anaheim/drive-exits.json','utf8'));
const dual=net.paths.filter(r=>r.id in exits && freewayReturn(net,r));
assert.deepEqual(dual.map(r=>r.id),[234,1256]);
net.streetExitOpen = ramp => !!exits[ramp.id];
let approaches=0;
for(const road of dual) {
  const lane=freewayReturn(net,road);
  const seam=Math.min(road.end,exits[road.id][2])-30;
  for(let s=lane.fromS-4;s<=seam+1;s++) {
    car.placeAt(road,s,0,22);
    assert.equal(followReturn(net,car,road,dt),undefined,'fallback grabbed '+road.id);
    assert.equal(car.vx,22,'loop speed governor applied to an open street');
    for(const cop of [false,true]) {
      const c={path:road,s,cop};
      assert.equal(transferReturn(net,c),false);
      assert.equal(c.path,road);
      assert.equal(c.s,s);
    }
    approaches++;
  }
}
console.log('PASS',approaches,'Free Drive positions, both dual-use ramps, no loop capture or braking');


// XY trace of the measured player runs on every mainline loop and every revised ramp.
if(process.argv.includes('--plot')){
  const {mkdir,writeFile}=await import('node:fs/promises');
  const {execFileSync}=await import('node:child_process');
  const folder='control/gfx/r7-loops';
  await mkdir(folder,{recursive:true});
  await mkdir('tests/out',{recursive:true});
  for(const width of [375,1440]){
    const cols=width===375?1:4,w=width/cols,h=252;
    const height=Math.ceil(plots.length/cols)*h+84;
    const svg=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#081523"/><g font-family="sans-serif" fill="#e5f5ff"><text x="12" y="26" font-size="18">Freeway returns · ${freeways} mains, ${plots.length-freeways} ramps</text><text x="12" y="47" font-size="12">25 / 19 m/s entry · XY samples every 200 ms</text><text x="12" y="65" font-size="12" fill="#8fcade">Amber approach, blue turn, green exit · north up</text>`];
    for(const [i,{label,points}] of plots.entries()){
      const x=points.map(p=>p[0]),z=points.map(p=>p[1]),xmin=Math.min(...x),zmin=Math.min(...z);
      const spanX=Math.max(...x)-xmin,spanZ=Math.max(...z)-zmin;
      const scale=Math.min(300/spanX,174/spanZ);
      const trace=points.map(([a,b])=>[(a-xmin-spanX/2)*scale+w/2,(b-zmin-spanZ/2)*scale+125].map(v=>v.toFixed(1)).join(','));
      svg.push(`<g transform="translate(${(i%cols)*w} ${Math.floor(i/cols)*h+76})"><rect width="${w-4}" height="${h-4}" rx="6" fill="#11273b"/><text x="14" y="24" font-size="16">${label}</text><polyline points="${trace.join(' ')}" stroke="#5aceee" stroke-width="3" fill="none"/><polyline points="${trace.slice(0,8).join(' ')}" stroke="#ffb446" stroke-width="4" fill="none"/><polyline points="${trace.slice(-8).join(' ')}" stroke="#87e587" stroke-width="4" fill="none"/><text x="14" y="235" font-size="12">Min speed ${Math.min(...points.map(p=>p[2])).toFixed(1)} m/s · ${(points.length*.2).toFixed(1)} seconds sampled</text></g>`);
    }
    const file='tests/out/freeway-returns-'+width;
    await writeFile(file+'.svg',svg.join('\n')+'</g></svg>\n');
    execFileSync('inkscape',[file+'.svg','--export-filename='+file+'.png']);
    execFileSync('magick',[file+'.png','-quality','80',folder+'/freeway-returns-'+width+'.jpg']);
  }
}

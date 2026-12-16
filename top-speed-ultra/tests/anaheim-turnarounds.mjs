// Exercise the same baked map and city objects as the browser, without WebGL.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const result = await build({
  stdin: { contents: "export * from './src/game/anaheim/District'; export { Network } from './src/game/world/Network'; export { isVenueRoad } from './src/game/venue-names'; export { CarPhysics } from './src/game/vehicle/Physics'", resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
  plugins: [{ name: 'raw', setup(b) {
    b.onLoad({filter:/drive\.json$/}, async ({path}) => ({ contents: await readFile(path,'utf8'), loader:'text' }));
  } }],
});
const {Network, District, CarPhysics, isVenueRoad} = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
const city=new District(undefined,undefined,await Network.load()), graph=city.graph;
const dt=1/120, controls={steer:0,throttle:.14,brake:0,handbrake:false};
const car=new CarPhysics();
let count=0, runs=0, steps=0, ai=0, lowest=Infinity, jump=0, yaw=0;
const plot=[];

// Count directional ends independently. Venue aisles are parking spaces.
// City on-ramps transfer to Network and remain open, even without a city exit.
for (const road of graph.links) {
  if(road.departure || isVenueRoad(road.label)) continue;
  for(const reverse of road.twoWay?[false,true]:[false]){
    const node=reverse?road.from:road.to;
    if(graph.links.some(e=>e!==road && (e.from===node || (e.twoWay && e.to===node)))) continue;
    const source=road.path(reverse), loop=graph.returns.get(source);
    assert(loop,'no return at '+source.id);
    count++;
    const label=source.id+' '+source.label, s=source.len-Math.min(source.len*.4,8);
    const end=loop.target.at(0,loop.finish), join=loop.at(loop.len,0);
    assert(Math.hypot(end.x-join.x,end.z-join.z)<.002,'lane join '+label);
    assert(Math.cos(source.heading(source.len)-end.h)<-.92,'wrong direction '+label);
    // Use the same fixed step and path selection order as Game.simulate.
    for(const speed of [14,25]) for(const offset of new Set([loop.start,source.laneCenter(source.lanes-1)])){
      let path=source, entered=false, left=false;
      const samples=[];
      car.placeAt(path,s,offset,speed);
      for(let i=0;i<120*14;i++){
        const old=car.vx;
        car.step(dt,controls,path,graph);
        const q=graph.guideReturn(car,path,dt)??graph.locate(car.x,car.z,car.psi,path);
        path=q.path; car.s=q.s; car.d=q.d;
        const ds=Math.hypot(car.x-car.px,car.z-car.pz), dh=Math.abs(car.psi-car.ppsi);
        assert.equal(car.impacts.length,0,'impact '+label);
        assert(car.vx>9 && Math.abs(old-car.vx)<dt*10,'stopped or hard brake '+label);
        assert(ds>dt*7 && ds<dt*32 && dh<.05,'snap or frozen step '+label);
        lowest=Math.min(lowest,car.vx); jump=Math.max(jump,ds); yaw=Math.max(yaw,dh);
        if(path===loop) entered=true;
        steps++;
        if(speed===25 && offset===loop.start && i%12===0) samples.push([car.x,car.z,car.vx]);
        if(path===loop.target && entered && car.s>Math.min(2,path.len*.3)){left=true;break;}
      }
      assert(entered && left,'did not complete '+label);
      runs++;
      if(samples.length) plot.push({label,source,samples});
    }
    for(const cop of [false,true]){
      const c={...source.at(s,loop.start),path:source,s,d:loop.start,v:14,v0:14,acc:0,cls:0,spin:0,cop};
      const cars=[c];
      const traffic=city.traffic;
      // Use the actual pursuit entry and civilian planning functions. The
      // observer is out of lane, so it cannot cause an intentional yield.
      if(cop) traffic.pursue(c,loop.target);
      else traffic.plan(c,road);
      let crossed=false, left=false;
      for(let i=0;i<120*14;i++){
        const x=c.x,z=c.z;
        traffic.step(dt,ai*16+i*dt,cars,loop.xs[0]+120,loop.zs[0]+120,1,false);
        assert.equal(cars.length,1,'despawn '+label);
        const ds=Math.hypot(x-c.x,z-c.z);
        assert(ds<.2 && ds>.04 && c.v>7,'AI snap or stop '+label);
        if(c.path===loop) crossed=true;
        if(crossed && c.path===loop.target){left=true;break;}
      }
      assert(left,'AI did not exit '+label);
      ai++;
    }
  }
}
assert(count>60 && count===graph.returns.size);
console.log(count,'turnarounds,',runs,'player runs,',ai,'traffic and patrol runs,',steps,'physics steps');
console.log('Min speed',lowest.toFixed(2),'m/s, largest step',jump.toFixed(3),'m, yaw',yaw.toFixed(3),'rad, no impacts');

// Optional compact engineering proof. These are actual XY samples from
// the 25 m/s runs, not renders or a claim about browser frame pacing.
if(process.argv.includes('--plot')){
  const {mkdir,writeFile}=await import('node:fs/promises');
  const folder='control/gfx/r7-loops';
  const {execFileSync}=await import('node:child_process');
  await mkdir('tests/out',{recursive:true});
  await mkdir(folder,{recursive:true});
  for(const width of [375,1440]){
    const cols=width===375?3:10, w=width/cols, h=128;
    const height=Math.ceil(plot.length/cols)*h+84;
    const svg=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#081523"/><g font-family="sans-serif" fill="#e5f5ff"><text x="12" y="26" font-size="18">Anaheim · ${count} street returns</text><text x="12" y="47" font-size="12">Plan view · 25 m/s entry · sampled every 100 ms</text><text x="12" y="65" font-size="12" fill="#8fcade">Street ID / arrow shows approach direction</text>`];
    for(const [i,{source,samples}] of plot.entries()){
      const x=samples.map(p=>p[0]),z=samples.map(p=>p[1]),xmin=Math.min(...x),zmin=Math.min(...z);
      const scale=92/Math.max(Math.max(...x)-xmin,Math.max(...z)-zmin);
      const points=samples.map(([a,b])=>[(a-xmin)*scale+10,(b-zmin)*scale+9].map(v=>v.toFixed(1)).join(','));
      svg.push(`<g transform="translate(${(i%cols)*w} ${Math.floor(i/cols)*h+76})"><rect width="${w-3}" height="${h-3}" rx="6" fill="#11273b"/><polyline points="${points.join(' ')}" stroke="#5aceee" stroke-width="2" fill="none"/><polyline points="${points.slice(0,5).join(' ')}" stroke="#ffb446" stroke-width="3" fill="none"/><text x="10" y="118" font-size="12">${Math.floor((-source.id-1)/2)} ${source.id%2===0?'←':'→'}</text></g>`);
    }
    const file='tests/out/street-returns-'+width;
    await writeFile(file+'.svg',svg.join('\n')+'</g></svg>\n');
    execFileSync('inkscape',[file+'.svg','--export-filename='+file+'.png']);
    execFileSync('magick',[file+'.png','-quality','80',folder+'/street-returns-'+width+'.jpg']);
  }
}

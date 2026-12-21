// node tests/anaheim-return.mjs frozen/top-speed-ultra.html
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const entrances=JSON.parse(readFileSync('src/data/anaheim/drive-entrances.json'));
try {
  const {page,errors}=await open({game:process.argv[2]??'dist/top-speed-ultra.html',dpr:1,settings:{quality:'low',style:'retro'}});
  const result=await page.evaluate(entrances=>{
    const g=window.__game, p=g.phys;
    g.hold(true);g.attract=false;g.mode='free';g.setPaused(true);
    // Leave attract-mode inputs behind. Measure the actual handoff inside the
    // 120 Hz tick separately from the car's response to the pedals.
    Object.assign(g.input.c,{throttle:0,brake:0,steer:0});
    const rows=[];
    const update=g.updateDeparture.bind(g);
    let transfer;
    g.updateDeparture=()=>{
      const x=p.x,z=p.z,v=p.vx,h=p.psi;
      update();
      if(!g.city) transfer=Math.abs(p.x-x)+Math.abs(p.z-z)+Math.abs(p.vx-v)+Math.abs(p.psi-h);
    };
    function clean(id) {
      if(g.renderer.localClippingEnabled || g.departure || g.traffic.rampView ||
        !g.roads.group.visible || !g.terrain.group.visible || g.terrain.group.position.y || g.roads.group.position.y)
        throw Error('Leftover overlap '+id);
    }
    for(const id of Object.keys(entrances).map(Number)) {
      const r=g.net.paths[id], start=entrances[id][2], s=Math.min(r.end-8,start+70);
      g.leaveCity();g.traffic.reseed(7);g.enterCity(r.at(start,0));
      const city=g.city, local=city.graph.ramps.find(link=>link.departure.ramp===r).path();
      function place(t) {
        const a=r.at(t,0), q=city.graph.locate(a.x,a.z,a.h);
        g.placeCar(q.path,q.s,0,12);
        p.x=p.px=a.x;p.z=p.pz=a.z;p.psi=p.ppsi=a.h;p.d=q.d;
        g.updateDeparture();
      }
      let worst=0;
      for(let t=start;t<s;t+=1) {
        // The first four metres join the exact mapped junction to the
        // smoothed spline. Use the actual drivable centreline there.
        const a=start && t<start+4 ? local.at(t-start,0) : r.at(t,0);
        const q=city.graph.locate(a.x,a.z,a.h), walls=[];
        if(city.graph.links[(-q.path.id-1)>>1].departure?.ramp!==r) throw Error('Missing centreline '+id+' @ '+t);
        city.graph.wallsNear(a.x,a.z,a.y,2,walls);
        if(walls.length) throw Error('False curb '+id+' @ '+t);
        worst=Math.max(worst,Math.abs(q.d));
      }
      place(s-9);g.stream(100);
      if(id===472) {
        place(1);g.stream(1);clean('abort');
        if(city!==g.city || !city.group.parent || !city.active.size) throw Error('City lost on abort');
        place(s-9);g.stream(100);
      }
      const preview=g.departure, drivers=preview.cars.slice();
      // Travel the last nine metres with the normal one-tile frame budget.
      for(let t=s-8;t<s-0.04;t+=1) { place(t); g.stream(1); }
      // Coast across the cut continuously. Every tick must stay on
      // the same moving car, including the frames on either side.
      place(s-0.44);g.stream(2); transfer=undefined;
      function tick(joined) {
        const x=p.x,y=p.y,z=p.z,v=p.vx;
        g.simulate(1/120);g.stream(1);
        const d=Math.hypot(p.x-x,p.z-z);
        if (!!g.city===joined || (joined && g.path!==r) || g.venueState || p.impacts.length ||
            !(d>0.096 && d<0.103 && Math.abs(p.y-y)<0.01 && Math.abs(p.vx-v)<0.03))
          throw Error('Discontinuous return '+id+' at '+p.s+' m, step '+d);
      }
      for(let frame=0;frame<4;frame++) tick(false);
      const a={x:p.x,y:p.y,z:p.z,v:p.vx,h:p.psi};
      tick(true);
      rows.push({id,transfer,joined:!g.city && g.path===r,tiles:city.active.size,drivers:drivers.length,
        kept:drivers.filter(c=>g.traffic.cars.includes(c)).length,preview:preview.visible,
        travel:Math.hypot(p.x-a.x,p.z-a.z),dy:Math.abs(p.y-a.y),dv:Math.abs(p.vx-a.v),yaw:Math.abs(p.psi-a.h),worst});
      for(let frame=0;frame<12;frame++) tick(true);
      g.leaveCity();clean(id);
      if(city.group.parent) throw Error('Retained city '+id);
    }
    g.mode='survival';g.enterCity(g.net.paths[472].at(0,0));
    if(g.city.graph.ramps.length) throw Error('Pursuit escape');
    return rows;
  },entrances);
  console.table(result);
  assert.deepEqual(errors,[]);
  assert.equal(result.length,48);
  for(const row of result) {
    assert(row.transfer===0 && row.joined && row.preview && row.tiles===25 && row.drivers && row.kept===row.drivers,JSON.stringify(row));
    assert(row.travel>0.098 && row.travel<0.102 && row.dy<0.01 && row.dv<0.03 && row.yaw<0.002 && row.worst<0.08,JSON.stringify(row));
  }
  console.log('PASS',result.length,'entrances,',17*result.length,'consecutive simulation frames,',result.reduce((s,r)=>s+r.kept,0),'retained drivers, abort and Pursuit isolation');
} finally {await close();}

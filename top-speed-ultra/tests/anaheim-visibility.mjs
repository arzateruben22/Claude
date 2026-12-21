// Check the two directions of the High city camera and isolation of secondary views.
import assert from 'node:assert/strict';
import {open,close} from '../control/gfx/freeway-pass4/scripts/lib.mjs';
try {
  const {page,errors}=await open({game:process.argv[2]??'dist/top-speed-ultra.html',landscape:true,dpr:1,
    settings:{quality:'high',style:'standard',adaptive:false}});
  const row=await page.evaluate(()=>{
    const g=window.__game,c=g.camera,p=g.phys;
    g.hold(true);g.attract=false;g.mode='free';g.setPaused(true);g.setCam('chase');
    const ramp=g.net.paths[124];
    g.placeCar(ramp,ramp.end-29,0,12);
    g.stream(100);
    g.enterCity({x:p.x,z:p.z,h:p.psi},124);
    if (!g.approach?.joined) throw Error('Missing street transfer');
    // Match the city-only camera being measured. The overlap has its
    // own two-sided visibility and collision checks in anaheim-coast.
    g.clearApproach();
    g.city.traffic.step(0,0,g.traffic.cars,p.x,p.z,g.traffic.level.perKmLane);
    g.stream(25);g.car.update(0,1,p,false,0,g.path);
    const pos=g.car.root.position,all=g.traffic.cars.slice();
    c.position.copy(pos);c.position.y+=1.5;
    function look(sign) {
      const x=sign*Math.sin(p.psi),z=sign*Math.cos(p.psi);
      c.lookAt(pos.x+10*x,c.position.y,pos.z+10*z);
      g.traffic.render(1,0,pos,g.aoTrafficNear,g.trafficCamera);
      const seen=new Set(g.traffic.renderOrder);
      for(const a of all) if ((a.x-p.x)*x+(a.z-p.z)*z>=-69 && !seen.has(a))
        throw Error('Visible car missing at '+a.id);
      return seen;
    }
    const front=look(1),rear=look(-1);
    const together=new Set([...front,...rear]);
    const same=all.length===g.traffic.cars.length && all.every(a=>g.traffic.cars.includes(a));
    g.mode='survival';
    const pursuit=!g.trafficCamera;
    g.mode='free';g.leaveCity();
    return {total:all.length,front:front.size,rear:rear.size,either:together.size,same,pursuit,highway:!g.trafficCamera};
  });
  console.log(row);
  assert.deepEqual(errors,[]);
  assert(row.total>0 && row.front<row.total && row.rear<row.total);
  assert(row.either===row.total && row.same && row.pursuit && row.highway);
  console.log('PASS forward, rear, simulation, pursuit and freeway');
} finally {await close();}

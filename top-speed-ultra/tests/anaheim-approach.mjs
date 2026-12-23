// Confirm a real 120 Hz switch, including the drivers on screen and cancellation.
// node tests/anaheim-approach.mjs path/to/frozen/top-speed-ultra.html [--measure]
import { open, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const game = process.argv[2] ?? 'dist/top-speed-ultra.html';
const exits = JSON.parse(readFileSync('src/data/anaheim/drive-exits.json','utf8'));
try {
  const {page,errors} = await open({game,dpr:1,settings:{quality:'low',style:'retro',density:'moderate'}});
  // The boot screen stays mounted briefly at 100% while the main menu
  // becomes interactive. Finish boot before the synchronous drive sweep,
  // which otherwise prevents React removing that screen for all 35 exits.
  await page.waitForFunction(()=>!document.querySelector('#loading,.loading-screen,.loadbar'));
  const result = await page.evaluate(exits => {
    const g = window.__game;
    g.hold(true); g.attract=false; g.setPaused(true); g.mode='free';
    const rows = [];
    for (const [id,[,,end]] of Object.entries(exits)) {
      const r = g.net.paths[id], s = Math.min(r.end,end)-30;
      g.leaveCity();
      g.traffic.clear();
      g.placeCar(r,Math.max(0,s-12),0,12);
      g.stream(2); g.stream(2);
      const area = g.approach?.city;
      const local = g.approach?.cars.slice() ?? [];
      const world = g.approach?.city.group;
      g.placeCar(r,s-0.04,0,12); g.stream(2);
      // The old raised Pursuit loop starts on the near side of the
      // preview plane. Its deck would block the driver's view of town.
      if (+id===234 || +id===1256) {
        let loop;
        g.roads.group.traverse(o=>{ if(o.userData.returnLane===+id) loop=o; });
        if (!loop || loop.visible) throw Error('Incorrect exit deck on '+id);
      }
      g.traffic.render(1,0,g.car.root.position,false);
      const onScreen = new Set(g.traffic.renderOrder);
      const origin = world ? Math.hypot(world.matrix.elements[12]+Math.round(g.phys.x),
        world.matrix.elements[14]+Math.round(g.phys.z)) : null;
      const p = g.phys, a={x:p.x,y:p.y,z:p.z,v:p.vx};
      const beforeTime = area?.time ?? 0;
      g.simulate(1/120);
      g.stream(2);
      g.traffic.render(1,0,g.car.root.position,false);
      const retained = local.filter(c=>g.traffic.cars.includes(c)).length;
      const seen = g.traffic.renderOrder.filter(c=>onScreen.has(c)).length;
      rows.push({id,loaded:!!area,joined:g.inAnaheim,same:!!area && g.city === area,
        clock:g.city?.time-beforeTime,tiles:g.city?.active.size,local:local.length,retained,origin,
        visible:onScreen.size,seen,travel:Math.hypot(p.x-a.x,p.z-a.z),dv:p.vx-a.v,dy:p.y-a.y});
      g.leaveCity();
      if (g.renderer.localClippingEnabled || g.approach || g.traffic.rampView || world?.parent)
        throw Error('Overlap retained after leaving '+id);
    }
    const r=g.net.paths[124];
    g.placeCar(r,r.end-55,0,10); g.stream(30);
    const open=!!g.approach?.visible;
    const pending=g.approach?.city.group;
    g.placeCar(r,r.end-275,0,10); g.stream(2);
    const restored=!pending?.parent && !g.approach && !g.traffic.rampView && !g.renderer.localClippingEnabled;
    g.mode='survival'; g.placeCar(r,r.end-45,0,12); g.stream(30);
    const pursuit=!g.approach;
    // Take a different exit from a real freeway plan, then let the
    // navigator find a physical way back out of the district.
    g.mode='free'; g.traffic.clear(); g.input.clear();
    const main=g.net.paths[0], j=main.out.find(j=>j.to===r);
    g.placeCar(main,j.s-500,0,12);
    if (!g.navigateTo('CA-91 East')) throw Error('Missing initial freeway plan');
    const target=g.routeTarget;
    g.placeCar(r,r.end-250,0,12); g.followRoute(r,g.phys.s);
    g.stream(1);
    const staged=g.approach;
    if (!staged || staged.visible || staged.city.ready) throw Error('Missing progressive preview');
    const seam=Math.min(r.end,exits[124][2])-30;
    g.placeCar(r,seam-.04,0,12); g.stream(2);
    g.simulate(1/120);
    const nav=g.streetRoute, last=nav?.legs.at(-1);
    const exit=last && g.city.graph.links[(-last.path.id-1)>>1].departure;
    const routed=!!(staged.visible && staged.joined && g.city===staged.city && target===nav?.target &&
      nav.legs[0].path===g.path && exit && g.net.route(exit.ramp,exit.rampStation,target)?.length);
    for(const label of ['CA-73 North','CA-261 North']) {
      const p=g.phys, before=[p.x,p.y,p.z,p.psi,p.vx,p.s,p.d];
      if (g.navigateTo(label) || nav!==g.streetRoute || g.city!==staged.city ||
          [p.x,p.y,p.z,p.psi,p.vx,p.s,p.d].some((v,i)=>before[i]!==v))
        throw Error('Unreachable target changed car or navigation: '+label);
    }
    g.navigateTo(null);
    // A selected venue also keeps its destination through the seam.
    // Start on the selected exit and roll from the former automatic
    // parking point through the seam, then verify the whole street plan.
    // Simulate directly, as in anaheim-return. No normal input tick
    // overwrites the attract driver's last pedal values during this probe.
    const visits=[];
    for (const [id,venue] of [[1142,0],[562,0],[1264,0],[124,1],[573,1]]) {
      const ramp=g.net.paths[id],destination=g.venues[venue],station=Math.min(ramp.end,exits[id][2])-30;
      g.leaveCity(); g.traffic.clear(); g.input.clear();
      Object.assign(g.input.c,{throttle:0,brake:0,steer:0,handbrake:false});
      g.placeCar(ramp,station-60,0,12);
      if (!g.navigateTo(destination) || g.routeTarget!==ramp || !g.setAutoDrive(true)) throw Error('Missing route on '+id);
      g.stream(30);
      const city=g.approach?.city, p=g.phys;
      if (!city) throw Error('No street preview on '+id);
      // A routed exit must not launch a parking or walking handoff.
      const visible = node => {
        if (!node.getClientRects().length) return false;
        for(let n=node;n;n=n.parentElement){
          const css=getComputedStyle(n);
          if(css.display==='none' || css.visibility==='hidden' || +css.opacity===0)return false;
        }
        return true;
      };
      const check=()=>{
        if (g.venueState || g.routeName!==destination ||
          document.querySelector('[data-arrival],#onfoot-host') ||
          [...document.querySelectorAll('[data-veil],#loading,.loading-screen,.loadbar,[data-vv-title]')].some(visible))
          throw Error('Unexpected automatic arrival on '+id+' '+JSON.stringify({
            route:g.routeName,destination,phase:g.venueState?.phase,
            mounted:document.querySelector('[data-arrival],#onfoot-host')?.tagName,
            covers:[...document.querySelectorAll('[data-veil],#loading,.loading-screen,.loadbar,[data-vv-title]')]
              .filter(visible).map(n=>n.outerHTML.slice(0,100))}));
      };
      g.simulate(1/120); check();
      g.placeCar(ramp,station-.44,0,12);
      let travelled=0;
      for (let tick=0;tick<17;tick++) {
        const x=p.x,z=p.z,y=p.y,v=p.vx;
        g.simulate(1/120); g.stream(1); check();
        const step=Math.hypot(p.x-x,p.z-z);
        if (!(step>.096 && step<.103 && Math.abs(p.y-y)<.01 && Math.abs(v-p.vx)<.03) ||
            (tick<4 ? g.city || !g.autoDriving : g.city!==city || g.autoDriving))
          throw Error('Discontinuous Go to '+id+' tick '+tick+' '+JSON.stringify({step,dy:p.y-y,dv:p.vx-v,
            joined:g.inAnaheim,retained:g.city===city,auto:g.autoDriving}));
        travelled+=step;
      }
      const legs=g.streetRoute.legs;
      if (legs[0].path!==g.path || legs.at(-1).path.label!==(venue ? 'Claudina Court' : 'Lot 57'))
        throw Error('No linked parking aisle on '+id);
      visits.push({id,travelled,legs:legs.length});
      g.navigateTo(null); g.leaveCity();
    }
    return {rows,open,restored,pursuit,routed,visits};
  },exits);
  console.log(JSON.stringify(result,null,2));
  assert.deepEqual(errors,[]);
  if(!process.argv.includes('--measure')) {
    const {rows,open,restored,pursuit,routed}=result;
    assert.equal(rows.length,35);
    for(const row of rows) {
      assert(row.loaded && row.joined && row.same && row.tiles===25, JSON.stringify(row));
      assert(row.local>0 && row.retained===row.local && row.visible===row.seen, JSON.stringify(row));
      assert(row.origin<0.01 && row.travel>0.08 && row.travel<0.12 && Math.abs(row.dv)<0.1 && Math.abs(row.dy)<0.01, JSON.stringify(row));
      assert(Math.abs(row.clock-1/120)<1e-6, JSON.stringify(row));
    }
    assert(open && restored && pursuit && routed, JSON.stringify({open,restored,pursuit,routed}));
    assert.equal(result.visits.length,5);
    console.log('PASS 85 consecutive routed simulation frames, 5 exit plans to both parking aisles');
    console.log('PASS 35 handoffs, backing out, Pursuit isolation, freeway reroute and two in-place refusals');
  }
} finally { await close(); }

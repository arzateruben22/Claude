// Drive with simulated pedal and steering inputs. No further placements after launch.
import {open,close} from '../freeway-pass4/scripts/lib.mjs';
import assert from 'node:assert/strict';
try {
  const {page,errors}=await open({game:process.argv[2],dpr:1,settings:{style:'standard',quality:'low'}});
  const rows=await page.evaluate(()=>{
    const g=window.__game,p=g.phys;
    g.hold(true);g.attract=false;g.mode='free';g.setPaused(true);
    const rows=[];
    for(const [id,street] of [[321,844],[355,850],[472,null]]){
      g.leaveCity();g.traffic.reseed(7);
      const r=g.net.paths[id],a=r.at(0,0);
      g.enterCity(a);
      const link=g.city.graph.ramps.find(l=>l.departure.ramp===r);
      const road=street===null ? link.path() : g.city.graph.links[street].path();
      g.placeCar(road,street===null ? 1 : road.len-16,road.lanes-1,8);
      const route=[g.path.label];
      let preview=false,joined=false,worst=0,travel=0,why='';
      for(let j=0;j<1800;j++) {
        let path=g.path;
        const local=!!g.city;
        if(local)path=r;
        const s=local ? r.project(p.x,p.z,p.s).s : p.s;
        const lookahead=Math.max(9,7+p.vx*0.55);
        let t=Math.max(0,s+lookahead);
        const edge=path.out.find(o=>o.to===path.next && o.s>path.len-1);
        let d=0;
        if(edge && t>edge.s){
          t=t-edge.s+edge.toS;path=edge.to;
          if(path.main)d=path.laneCenter(path.lanes-1);
        }
        const q=path.at(Math.min(t,path.len),d);
        const dx=q.x-p.x,dz=q.z-p.z;
        const k=2*(dx*Math.cos(p.psi)-dz*Math.sin(p.psi))/Math.max(10,dx*dx+dz*dz);
        const v=Math.max(4,p.vx),clamp=x=>Math.max(0,Math.min(1,x));
        const steer=Math.max(-1,Math.min(1,-(Math.atan(2.7*k)+0.55*(k*v-p.r)*(2.7/v))/p.maxDelta()));
        const x=p.x,z=p.z;
        g.fastForward(0.05-1e-7,{steer,throttle:clamp((12-v)*0.35+0.13),brake:clamp((v-12)*0.3)});
        g.stream(1);
        preview ||= !!g.departure?.visible;
        joined ||= !g.city;
        if(route.at(-1)!==g.path.label)route.push(g.path.label);
        const step=Math.hypot(p.x-x,p.z-z);
        travel+=step;worst=Math.max(worst,step);
        if(step>1) {why='jump';break;}
        if(joined && g.path.main)break;
        if(g.over || (j>220 && v<=4)) {why='stalled';break;}
      }
      rows.push({id,preview,joined,main:g.path.main && !g.city,route,worst,travel,s:p.s,path:g.path.id,expected:r.label,actual:g.path.label,why});
    }
    return rows;
  });
  console.log(JSON.stringify(rows,null,2));assert.deepEqual(errors,[]);
  for(const r of rows)assert(r.main && r.preview && r.joined && r.expected===r.actual && r.worst<1,JSON.stringify(r));
  console.log('PASS three continuous drives onto I-5');
} finally {await close();}

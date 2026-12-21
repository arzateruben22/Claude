export const install = (page) => page.addScriptTag({content:`
window.lotProbe = {
  place(link, s, reverse, lane=1) {
    const g=window.__game, G=g.city.graph;
    g.setCam('cockpit'); g.camBlend=1; g.input.clear();
    g.placeCar(G.links[link].path(reverse), s, lane, 0); g.stream(300);
  },
  why() {
    const g=window.__game, G=g.city.graph, p=g.phys;
    const roads=G.near(p.x,p.z).map(r=>{const path=r.path(),q=path.project(p.x,p.z,path.len/2);
      const pt=path.sample(Math.max(0,Math.min(path.len,q.s))); const dist=Math.hypot(pt.x-p.x,pt.z-p.z);
      return {id:r.id,label:r.label,space:+(r.halfWidth(q.s)-dist).toFixed(2),s:+q.s.toFixed(1),len:+path.len.toFixed(1)};}).sort((a,b)=>b.space-a.space).slice(0,3);
    const walls=G.wallsNear(p.x,p.z,p.y,4,[]).map(w=>({a:[+w.ax.toFixed(1),+w.az.toFixed(1)],b:[+w.bx.toFixed(1),+w.bz.toFixed(1)],n:[+w.nx.toFixed(2),+w.nz.toFixed(2)]}));
    const cars=g.traffic.cars.filter(c=>Math.hypot(c.x-p.x,c.z-p.z)<8).length;
    return {roads,walls,cars,path:g.path.label};
  },
  // follow waypoints at a walking-to-jogging pace; dir +1 forward, -1 reverse
  drive(pts, dir=1, maxT=60, v=6, sign=1) {
    this.best=undefined; this.bi=-1; const g=window.__game, p=g.phys, log=[]; let i=0, t=0, still=0, last=[p.x,p.z], stuck=null, wall=0;
    const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
    while (i<pts.length && t<maxT) {
      const [tx,tz]=pts[i]; const dx=tx-p.x, dz=tz-p.z;
      if (Math.hypot(dx,dz)<(i===pts.length-1?2:4)) { i++; continue; }
      const head=dir>0?p.psi:p.psi+Math.PI;
      const err=wrap(Math.atan2(dx,dz)-head);
      const steer=Math.max(-1,Math.min(1,sign*dir*2.2*err));
      const sp=dir*p.vx;
      const c={steer, throttle:0, brake:0};
      const want=Math.abs(err)>0.6?Math.min(v,3.5):v;
      if (dir>0) { if (sp<want) c.throttle=.45; else if (sp>want+1.5) c.brake=.4; }
      else { if (sp<want) c.brake=1; else c.throttle=.3; }
      const before=p.impacts.length;
      g.fastForward(.05,c); t+=.05;
      if (g.scrape>0.05) wall++;
      if (Math.round(t*20)%20===0) {
        const moved=Math.hypot(p.x-last[0],p.z-last[1]); last=[p.x,p.z];
        log.push([+p.x.toFixed(1),+p.z.toFixed(1),+(p.vx*2.237).toFixed(1)]);
        const gap=Math.hypot(pts[i][0]-p.x,pts[i][1]-p.z);
        if (this.best===undefined || i!==this.bi || gap<this.best-0.5) { this.best=gap; this.bi=i; still=0; }
        else if(++still>=4 && !stuck) { stuck={at:[+p.x.toFixed(2),+p.z.toFixed(2)],psi:+p.psi.toFixed(2),t:+t.toFixed(1),target:pts[i],...this.why()}; break; }
      }
    }
    g.fastForward(.6,{throttle:0,brake:1,steer:0}); g.input.clear();
    return {done:i>=pts.length, t:+t.toFixed(1), end:[+p.x.toFixed(1),+p.z.toFixed(1)], path:g.path.label, wallTicks:wall, stuck, log:log.filter((_,k)=>k%3===0)};
  },
};`});

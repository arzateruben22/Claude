// Offline fitting only. No map links are created and no in-game route changes
// unless a reviewed candidate is added to return-links.json. Each assignment
// reserves a whole receiving on-ramp and keeps all previous sources served.
const trials = [
  [{radius:9},{radius:14},{radius:18},{rise:6.2}],
  [{from:54},{from:38},{to:88},{to:64},{rise:7.8}],
  [{from:48,radius:15},{from:60,to:88,radius:9,rise:5.8},{from:35,to:62,radius:8}],
];

const owners = lanes => new Map([...lanes].map(([id,t])=>[t.target.id,id]));

export function searchReturns({net,dead,seed,FreewayReturn,obstacle,crosses}) {
  const selected=new Map(seed);
  const starts=net.paths.filter(q=>!q.main && !q.prev && !q.inc.length && q.end>=32 && net.leadsTo(q));
  const edges=new Map();
  for(const p of dead){
    if(p.main)continue; // a through road requires a separately designed shoulder opening
    const a=p.at(p.end,0),list=[];
    for(const q of starts){
      const d=Math.hypot(a.x-q.xs[0],a.z-q.zs[0]),turn=Math.cos(a.h-q.hs[0]);
      if(d>780 || turn>.30)continue;
      const score=d+95*(1+turn)+8*Math.abs(q.ys[0]-a.y);
      list.push({p,q,score,lanes:[],rejected:new Set()});
    }
    list.sort((a,b)=>a.score-b.score);
    edges.set(p.id,list);
  }
  // Start with the roads that have the fewest choices. Follow an occupied
  // entrance back to its current owner before considering alternatives.
  const missing=dead.filter(p=>!p.main && !seed.has(p.id)).sort((a,b)=>edges.get(a.id).length-edges.get(b.id).length);
  function reachable(){
    const ids=new Set(missing.filter(p=>!selected.has(p.id)).map(p=>p.id));
    const owner=owners(selected);
    for(const id of ids)for(const edge of edges.get(id)){
      const other=owner.get(edge.q.id);
      if(other!==undefined)ids.add(other);
    }
    return ids;
  }

  const fits=new Map();
  function candidate(edge,fit){
    const {p,q}=edge;
    if(!fit && seed.get(p.id)?.target===q){
      edge.lanes.push(seed.get(p.id));
      return;
    }
    const t=new FreewayReturn(p,q,0,fit??{});
    t.clear(net);
    // Test static obstacles here. The set of neighbouring returns changes
    // during reassignment, so test inter-lane crossings inside place().
    const reason=obstacle(t,[]);
    if(reason){edge.rejected.add(reason);return;}
    fits.set(t,fit??{});
    edge.lanes.push(t);
  }

  // An edge can displace its receiver's previous owner as well as another
  // return that would cross it. Backtrack atomically, never dropping either
  // driver. Bound the search tree without relaxing the geometric checks.
  function place(id,state,pinned=new Set(),depth=0){
    if(depth>5)return;
    const choices=[];
    for(const edge of edges.get(id))for(const t of edge.lanes){
      const displaced=[];
      let blocked=false;
      for(const [other,u] of state){
        if(t.target!==u.target && !crosses(t,u))continue;
        if(pinned.has(other) || u.source.main || displaced.length>=2){blocked=true;break;}
        displaced.push(other);
      }
      if(!blocked){
        const cost=5000*displaced.length+edge.score+25*Object.keys(fits.get(t)??{}).length+.12*t.len;
        choices.push({t,displaced,cost});
      }
    }
    choices.sort((a,b)=>a.cost-b.cost);
    const tried=new Set();
    for(const {t,displaced} of choices){
      const key=[t.target.id,...displaced].join('/');
      if(tried.has(key))continue;
      tried.add(key);
      const protectedIds=new Set(pinned);
      protectedIds.add(id);
      let next=new Map(state);
      next.set(id,t);
      for(const other of displaced)next.delete(other);
      for(const other of displaced){
        next=place(other,next,protectedIds,depth+1);
        if(!next)break;
        protectedIds.add(other);
      }
      if(next && next.size===state.size+1)return next;
    }
  }

  function augment(){
    let changed;
    do{
      changed=false;
      for(const p of missing){
        if(selected.has(p.id))continue;
        const result=place(p.id,selected);
        if(!result)continue;
        selected.clear();
        for(const [id,t] of result)selected.set(id,t);
        changed=true;
      }
    }while(changed);
  }

  const options=[...reachable()].flatMap(id=>edges.get(id));
  for(const e of options)candidate(e);
  augment();
  const standard=selected.size;
  for(const batch of trials){
    const pending=reachable();
    for(const fit of batch)for(const e of options){
      if(!pending.has(e.p.id) || e.lanes.length>=3)continue;
      if(e.lanes.length && selected.has(e.p.id) && selected.get(e.p.id).target!==e.q)continue;
      candidate(e,fit);
    }
    augment();
  }
  const changes={},profiles={},reasons={};
  for(const [id,lane] of selected){
    if(seed.get(id)===lane)continue;
    changes[id]=lane.target.id;
    const fit=fits.get(lane);
    if(fit && Object.keys(fit).length)profiles[id]={target:lane.target.id,...fit};
  }
  for(const p of missing){
    if(selected.has(p.id))continue;
    const list=edges.get(p.id);
    const cause=!list.length?'no eligible target':list.some(e=>e.lanes.length)?'occupied or overlap':
      [...new Set(list.flatMap(e=>[...e.rejected]))].sort().join(', ');
    reasons[cause]=(reasons[cause]??0)+1;
  }
  return {selected,standard,changes,profiles,reasons};
}

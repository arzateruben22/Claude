// Pass to page.evaluate after placing the test vehicle. Only actual menu
// starts may reposition it. Never call this to place a fixture during play.
export function guardJourney() {
  const g = window.__game;
  if (window.driveWatch) throw Error('Previous journey was not closed');
  let starts=0, tick=0;
  const calls=[], restore=[];
  function wrap(obj,key,fn){
    const method=obj[key];
    if(typeof method!=='function')throw Error('Missing '+key);
    obj[key]=fn(method);
    restore.push(()=>{obj[key]=method;});
  }
  wrap(g,'start',start=>async function(...args){
    starts++;
    try{return await start.apply(this,args);}finally{starts--;}
  });
  const forbid=(obj,key)=>wrap(obj,key,original=>function(...args){
    if(!starts){calls.push(key);throw Error('Interrupted journey: '+key);}
    return original.apply(this,args);
  });
  forbid(g,'placeCar'); forbid(g.car,'teleport');
  if(typeof g.fade==='function')forbid(g,'fade');
  // The old fade was a module function. Catch its observable effect, too,
  // including a veil removed before the next display tick.
  const visible=node=>{
    if(!node.getClientRects().length)return false;
    for(let n=node;n;n=n.parentElement){
      const style=getComputedStyle(n);
      if(style.visibility==='hidden'||style.display==='none'||+style.opacity===0)return false;
    }
    return true;
  };
  const watch={calls,veils:0,loading:0,frames:0};
  function sample(){
    if(!starts){
      watch.frames++;
      if([...document.querySelectorAll('[data-veil]')].some(visible))watch.veils++;
      if([...document.querySelectorAll('#loading,.loading-screen,.loadbar,[data-arrival],[data-vv-title]')].some(visible))watch.loading++;
    }
    tick=requestAnimationFrame(sample);
  }
  const obs=new MutationObserver(changes=>{
    if(starts)return;
    for(const change of changes){
      const n=change.target;
      if(n.matches?.('[data-veil]')&&(+n.style.opacity>0||/opacity:\s*(?:0?\.\d*[1-9]|1)/.test(change.oldValue||'')))calls.push('fade');
    }
  });
  obs.observe(document.body,{attributes:true,attributeOldValue:true,attributeFilter:['style'],subtree:true});
  sample();
  window.driveWatch=()=>{
    cancelAnimationFrame(tick);obs.disconnect();restore.forEach(fn=>fn());delete window.driveWatch;
    if(!watch.frames||calls.length||watch.veils||watch.loading)throw Error(JSON.stringify(watch));
    return watch;
  };
}

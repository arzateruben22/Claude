// Probe: drive from the street into the Diamond Boulevard lot along several headings; log where and by what it stops.
import {open} from './common.mjs';
const {browser,page,errors}=await open(process.argv[2]);
const shots=process.argv[3];
import {install} from './lotprobe.mjs';
await install(page);
// steering sign: does +steer turn psi up or down at speed?
const sign=await page.evaluate(()=>{const g=window.__game;lotProbe.place(630,30,false);g.fastForward(1.5,{throttle:.5});const a=g.phys.psi;g.fastForward(.4,{throttle:.2,steer:1});const b=g.phys.psi;g.input.clear();return Math.sign(b-a);});
console.log('steer sign',sign);
const only=process.argv[4]?.split(',');
const runs={
  east:  {link:630, rev:false, s:'end-45', in:[[-5158,-8318.3],[-5140,-8322.6],[-5100,-8323],[-5058,-8323]], back:[[-5110,-8323],[-5140,-8322.4],[-5155,-8319],[-5161,-8323]], leave:[[-5160,-8300],[-5160,-8280]]},
  aisle1:{link:630, rev:false, s:'end-45', in:[[-5158,-8318.3],[-5149,-8316.5],[-5148.5,-8308],[-5143,-8303.4],[-5110,-8303],[-5070,-8303]], back:[[-5110,-8303],[-5143,-8303.4],[-5148.5,-8308],[-5149,-8316.5],[-5155,-8319],[-5161,-8323]], leave:[[-5160,-8300],[-5160,-8280]]},
  rows:  {link:631, rev:true, s:'end-45', in:[[-5160,-8320],[-5150,-8318.5],[-5138,-8316],[-5110,-8316.2]], back:[[-5138,-8316],[-5150,-8318.5],[-5155,-8319],[-5161,-8323]], leave:[[-5160,-8300],[-5160,-8280]]},
  bay:   {link:630, rev:false, s:'end-45', in:[[-5158,-8318.3],[-5140,-8322.6],[-5085,-8323],[-5074,-8325],[-5072.7,-8329.5]], back:[[-5073,-8324],[-5085,-8323],[-5140,-8322.4],[-5155,-8319],[-5161,-8323]], leave:[[-5160,-8300],[-5160,-8280]]},
  vvWest:{link:745, rev:false, s:'end-45', in:[[-6597,-9376.5],[-6608,-9375],[-6634,-9375]], back:[[-6608,-9375],[-6598,-9375.5],[-6594,-9380]], leave:[[-6596,-9400],[-6596,-9420]]},
  vvNorth:{link:745, rev:false, s:'end-45', in:[[-6597,-9376.5],[-6608,-9375],[-6628,-9375],[-6637.6,-9380],[-6637.6,-9389],[-6628,-9394.8],[-6608,-9394.8]], back:[], leave:[]},
};
for (const [name,r] of Object.entries(runs)) {
  if (only && !only.includes(name)) continue;
  const res=await page.evaluate(({r,sign})=>{
    const g=window.__game, path=g.city.graph.links[r.link].path(r.rev);
    lotProbe.place(r.link, typeof r.s==='string'?path.len-45:r.s, r.rev);
    const start=[+g.phys.x.toFixed(1),+g.phys.z.toFixed(1)];
    const inn=lotProbe.drive(r.in,1,90,6,sign);
    const deepest=r.link===745?-6601.5-Math.min(...inn.log.map(q=>q[0]),inn.end[0]):Math.max(...inn.log.map(q=>q[0]),inn.end[0])+5152.4;
    const out=inn.done?lotProbe.drive(r.back,-1,90,3,sign):null;
    let leave=null;
    if(out?.done && r.leave.length){ leave=lotProbe.drive(r.leave,1,40,5,sign); }
    return {start,inn,insideFromWestEdge:+deepest.toFixed(1),out,leave,onStreet:g.path.label,prompt:document.querySelector('.venue-prompt')?.textContent??null};
  },{r,sign});
  console.log('RUN',name,JSON.stringify(res));
  if (shots) await page.screenshot({path:shots+'-'+name+'.png'});
}
console.log('errors',errors);
await browser.close();

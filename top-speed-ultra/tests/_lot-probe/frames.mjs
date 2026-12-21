// Before/after frames at 390x844: the owner's drive (Dupont north, right into the aisle, on east), cockpit camera.
import {open} from './common.mjs';
import {install} from './lotprobe.mjs';
const [html,prefix]=process.argv.slice(2);
const {browser,page,errors}=await open(html);
await install(page);
const sign=await page.evaluate(()=>{const g=window.__game;lotProbe.place(630,30,false);g.fastForward(1.5,{throttle:.5});const a=g.phys.psi;g.fastForward(.4,{throttle:.2,steer:1});const b=g.phys.psi;g.input.clear();return Math.sign(b-a);});
const draw=()=>page.evaluate(async()=>{const g=window.__game;g.stream(300);const n=g.frames;while(g.frames<n+3)await new Promise(requestAnimationFrame);});
const step=async(name,fn,arg)=>{const r=await page.evaluate(fn,arg);await draw();await page.waitForTimeout(400);await page.screenshot({path:`${prefix}-${name}.png`});console.log(name,JSON.stringify(r));};
await page.evaluate(()=>{const g=window.__game;g.traffic.reseed(7);});
// 1: the owner's spot: on along the aisle until the car stops or passes the old end
await step('1-aisle-end',({sign})=>{const g=window.__game;const path=g.city.graph.links[630].path();lotProbe.place(630,path.len-45,false);g.setCam('cockpit');
  const r=lotProbe.drive([[-5160.5,-8330],[-5158,-8318.3],[-5140,-8322.6],[-5096,-8323]],1,40,6,sign);
  const p=g.phys; let top=0; p.gear=1;
  for(let k=0;k<16;k++){ const err=Math.atan2(Math.sin(Math.PI/2-p.psi),Math.cos(Math.PI/2-p.psi)); g.fastForward(.25,{throttle:.3,brake:0,steer:Math.max(-1,Math.min(1,sign*2*err))}); top=Math.max(top,p.vx); }
  g.input.clear(); g.fastForward(.2,{});
  return {first:r.end,then:[+p.x.toFixed(1),+p.z.toFixed(1)],psi:+p.psi.toFixed(2),mph:+(p.vx*2.237).toFixed(1),why:lotProbe.why()};},{sign});
// 2: further in: the second aisle via the west cross aisle (after only)
await step('2-second-aisle',({sign})=>{const g=window.__game;const path=g.city.graph.links[630].path();lotProbe.place(630,path.len-45,false);g.setCam('cockpit');
  const r=lotProbe.drive([[-5160.5,-8330],[-5158,-8318.3],[-5149,-8316.5],[-5148.5,-8308],[-5143,-8303.4],[-5110,-8303]],1,60,6,sign);
  return {end:r.end,done:r.done,stuck:r.stuck&&{at:r.stuck.at,walls:r.stuck.walls}};},{sign});
// 3: chase view across the bays
await step('3-bays-chase',({sign})=>{const g=window.__game;const path=g.city.graph.links[631].path(true);lotProbe.place(631,path.len-45,true);g.setCam('chase');
  const r=lotProbe.drive([[-5160,-8320],[-5150,-8318.5],[-5138,-8316],[-5112,-8316.2]],1,40,6,sign);
  return {end:r.end,done:r.done,stuck:r.stuck&&{at:r.stuck.at,walls:r.stuck.walls}};},{sign});
console.log('errors',errors);
await browser.close();

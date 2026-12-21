// Frames from given poses: node shot.mjs html outprefix "name:x,z,psi;..."
import {open} from './common.mjs';
const {browser,page,errors}=await open(process.argv[2]);
for (const item of process.argv[4].split(';')) {
  const [name,pose]=item.split(':'); const [x,z,psi,cam='cockpit']=pose.split(',');
  await page.evaluate(async ({x,z,psi,cam})=>{
    const g=window.__game, G=g.city.graph, p=g.phys;
    g.setCam(cam); g.camBlend=1; g.input.clear();
    const q=G.locate(x,z,psi); g.placeCar(q.path,q.s,q.path.laneOf(q.d),0);
    p.x=p.px=x; p.z=p.pz=z; p.psi=p.ppsi=psi; g.stream(300); g.fastForward(.1,{brake:.3}); g.input.clear(); g.stream(300);
    const n=g.frames; while(g.frames<n+3) await new Promise(requestAnimationFrame);
  },{x:+x,z:+z,psi:+psi,cam});
  await page.waitForTimeout(500);
  await page.screenshot({path:process.argv[3]+'-'+name+'.png'});
  console.log('shot',name, await page.evaluate(()=>{const g=window.__game;return [g.phys.x,g.phys.z,g.path.label,document.querySelector('.venue-prompt')?.textContent];}));
}
console.log('errors',errors);
await browser.close();

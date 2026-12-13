import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import {writeFileSync} from 'node:fs';
const dir='tests/out/finish/',tag=process.argv[2],out=dir+tag+'-', browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const ctx = await browser.newContext({ viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce',offline:true });
await ctx.addInitScript(()=>{localStorage.setItem('tsu.settings',JSON.stringify({quality:'low',style:'standard',qualityChosen:true,v:6,adaptive:false,time:'day',weather:'clear',density:'light',start:'I-405 North',hudStyle:'modern'}));});
const page=await ctx.newPage();
page.setDefaultTimeout(650000);page.on('pageerror',e=>console.log('error',e));page.on('requestfailed',r=>console.log('failed request',r.url().slice(0,48)));
const shot=async name=>{
 await page.waitForTimeout(650);
 const info=await page.evaluate(async ()=>{
  await document.fonts.ready;
  const box=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(x=>+x.toFixed(2))};
  const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.left<innerWidth&&r.right>0&&getComputedStyle(e).visibility==='visible'};
  const btn=[...document.querySelectorAll('button,select,[role=button],[role=radio],input,a[href]')].filter(vis).map(e=>[e.className,e.ariaLabel||e.innerText?.slice(0,18),...box(e)]);
  const txt=[...document.querySelectorAll('#root *')].filter(e=>vis(e)&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())).map(e=>{let st=getComputedStyle(e),bg=[];for(let t=e;t;t=t.parentElement){let s=getComputedStyle(t);if(s.backgroundColor!=='rgba(0, 0, 0, 0)'||s.opacity<1)bg.push([s.backgroundColor,s.opacity]);}return [e.className,e.innerText?.slice(0,25),st.color,st.fontSize,bg,...box(e)]});
  return {btn,txt,fonts:document.fonts.size,small:btn.filter(([, ,x,y,w,h])=>w<43.99||h<43.99),w:document.documentElement.scrollWidth};
 });
 writeFileSync(out+name+'.json',JSON.stringify(info,null,1));console.log(name,info.fonts,info.w,JSON.stringify(info.small));
 await page.screenshot({path:out+name+'.png'});
};
try{
 await page.goto(pathToFileURL(dir+tag+'/top-speed-ultra.html').href); await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
 await page.evaluate(()=>{window.__game.hold(true);document.querySelector('.modes [role=radio]').click()});
 await shot('menu');
 await page.evaluate(()=>document.querySelector('button.go').click()); await page.waitForFunction(()=>!window.__game.inAttract&&!document.querySelector('.loadbar'));
 await page.evaluate(()=>{const g=window.__game;g.fastForward(6,{},30);g.car.update(0,1,g.phys,false,g.time,g.path);g.updateCamera(.5);g.draw(1000,0)});
 await shot('drive');await page.evaluate(()=>window.__game.setPaused(true));await page.waitForSelector('.pause-ov');await shot('pause');
 await page.setViewportSize({width:812,height:375});await shot('wide-pause');await page.evaluate(()=>window.__game.setPaused(false));await shot('wide-drive');
}finally{await browser.close()}

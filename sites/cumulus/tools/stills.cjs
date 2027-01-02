/* the still pictures of the opening screen and the strip of foam, taken from the drawing itself */
const {chromium}=require('playwright');const fs=require('fs');const OUT='work/';
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
async function one(w,h,d,name,after){const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:d,hasTouch:w<700,isMobile:w<700});
await p.addInitScript(()=>{let F;Object.defineProperty(window,'Foam',{configurable:true,get(){return F&&((c,o)=>{o.most=9e6;o.dpr=3;const f=F(c,o);f.cover=()=>new Promise(()=>{});window.foamNow=f;return f})},set(v){F=v}})});
await p.goto('http://127.0.0.1:8797/cumulus/?demoTime=2027-01-05T11:20');await p.addStyleTag({content:'.step,.bar,.scene::after{visibility:hidden!important}'});await p.waitForSelector('canvas.is-drawn',{timeout:30000});await p.waitForTimeout(1500);if(after){await p.evaluate(after);await p.waitForTimeout(1800);}await p.screenshot({path:OUT+name});await p.close();}
await Promise.all([one(390,844,2,'still-tall.png'),one(1440,900,1.25,'still-wide.png'),
 one(1400,420,2,'edge.png',()=>{const c=document.getElementById('foam');c.style.height='420px';const f=window.foamNow;const v=f.view,e=f.edge;v({x:60,y:60,s:100,turn:0});e(0,-1,120,1);f.view=()=>{};f.edge=()=>{};f.wake();})]);
await b.close()})();

// Check portrait and landscape Race tabs on the same held menu frame.
// Version 7 preserves Auto. Older saved settings migrate to Dark.
// Inflate only elements with direct text, using their original computed sizes.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setInsets, insetOffenders, IPHONE_INSETS } from '../../../../tests/safe-areas.mjs';
if(!process.argv[2] || !process.argv[3]) throw Error('Pass a tag and the frozen game HTML path');
mkdirSync('tests/out/second',{recursive:true});
const dir='tests/out/second/',tag=process.argv[2],out=dir+tag+'-', browser = await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const ctx = await browser.newContext({ viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce',offline:true });
await ctx.addInitScript(()=>{localStorage.setItem('tsu.settings',JSON.stringify({quality:'low',style:'standard',qualityChosen:true,v:7,adaptive:false,time:'day',weather:'clear',density:'light',start:'I-405 North',hudStyle:'modern',theme:'auto'}));});
const page=await ctx.newPage();
page.setDefaultTimeout(650000);page.on('pageerror',e=>console.log('error',e));page.on('requestfailed',r=>console.log('failed request',r.url().slice(0,48)));
const errors=[];page.on('pageerror',e=>errors.push(String(e)));
async function check(name,insets) {
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(350);
  const raw=await page.evaluate(()=>{
    const result={theme:document.documentElement.dataset.theme,targets:[],text:[],small:[],clips:[]};
    const box=r=>[r.left,r.top,r.width,r.height].map(x=>Math.round(x*100)/100);
    for(const e of document.querySelectorAll('#root *')){
      const rect=e.getBoundingClientRect(), css=getComputedStyle(e);
      if(!rect.width||!rect.height||rect.top>=innerHeight||rect.left>=innerWidth||rect.bottom<0||rect.right<0||
        css.visibility==='hidden'||!e.checkVisibility({opacityProperty:true})) continue;
      const ident=e.className?.baseVal??e.className;
      if(e.matches('button,input,select,[role=radio],[role=button],a[href]')) {
        const item=[ident,e.ariaLabel||e.innerText?.slice(0,18),...box(rect)];result.targets.push(item);
        if(rect.width<43.99||rect.height<43.99) result.small.push(item);
      }
      for(const n of e.childNodes) if(n.nodeType===Node.TEXT_NODE&&n.textContent.trim()){
        const range=new Range();range.selectNode(n);
        for(const r of range.getClientRects()){
          if(r.width<1||r.height<1||r.top>=innerHeight||r.bottom<0||r.right<0||r.left>=innerWidth) continue;
          if (css.clip !== 'auto') continue;
          let opacity=1, visible=true;
          for(let a=e;a&&a!==document.body;a=a.parentElement) {
            const style=getComputedStyle(a), b=a.getBoundingClientRect();
            opacity*=Number(style.opacity);
            if (style.clip!=='auto' || style.overflowX!=='visible' && (b.left>=r.right || b.right<=r.left) ||
                style.overflowY!=='visible' && (b.top>=r.bottom || b.bottom<=r.top)) {visible=false;break;}
          }
          if(!visible)continue;
          const item=[ident,n.textContent.slice(0,22),css.color,css.fontSize,...box(r),opacity];
          result.text.push(item);
          if(e.clientWidth && e.scrollWidth>e.clientWidth+2 && css.overflowX!=='visible') result.clips.push(item);
        }
      }
    }
    const start=document.querySelector('.mp-go .btn.go').getBoundingClientRect();
    const pb=document.querySelector('.mp-pb').getBoundingClientRect();
    const goals=document.querySelector('.pg-open').getBoundingClientRect();
    const tabs=document.querySelector('.mp-tabs').getBoundingClientRect();
    const hit=r=>Math.max(0,Math.min(start.right,r.right)-Math.max(start.left,r.left))*
      Math.max(0,Math.min(start.bottom,r.bottom)-Math.max(start.top,r.top));
    result.startOverlap=Math.round(hit(pb)+hit(goals));
    result.tabGap=tabs.height?Math.round(tabs.top-start.bottom):null;
    return result;
  });
  raw.inset=await insetOffenders(page,insets);
  await page.screenshot({path:out+name+'.png'});
  const hide=await page.addStyleTag({content:'.menu *{-webkit-text-fill-color:transparent!important;text-shadow:none!important}'});
  await page.screenshot({path:out+name+'-paper.png'});
  await hide.evaluate(el=>el.remove());
  writeFileSync(out+name+'.json',JSON.stringify(raw,null,1));
  console.log(name,raw.theme,raw.targets.length,'small',JSON.stringify(raw.small).slice(0,240),'clips',JSON.stringify(raw.clips).slice(0,160),'safe',JSON.stringify(raw.inset).slice(0,130));
}
try{
  await setInsets(page, IPHONE_INSETS.portrait);
  await page.goto(pathToFileURL(process.argv[3]).href);
  await page.waitForFunction(()=>window.__game?.net&&document.querySelector('.overlay.menu')&&!document.querySelector('.loading-screen'));
  await page.evaluate(()=>{window.__game.hold(true);document.querySelector('.modes [role=radio]').click()});
  await page.addStyleTag({content:'*{transition:none!important;animation-duration:0s!important}'});
  if(process.argv.includes('--fixed')) {
    // Work through the actual showroom queue without advancing the car.
    await page.waitForFunction(()=>{
      const cards=[...document.querySelectorAll('.mp-car canvas')].slice(0,3);
      if(cards.length===3 && cards.every(c=>c.dataset.ready==='1'))return true;
      window.__game.renderStills();
      return false;
    },null,{polling:100,timeout:180000});
  }
  for (const orientation of ['portrait','landscape']){
    const ins=IPHONE_INSETS[orientation];
    await setInsets(page,ins); await page.setViewportSize(orientation==='portrait'?{width:375,height:812}:{width:812,height:375});
    for(const colorScheme of ['dark','light']){
      await page.emulateMedia({colorScheme});
      await page.waitForFunction(c=>document.documentElement.dataset.themeMode==='auto'&&document.documentElement.dataset.theme===c,colorScheme,{timeout:60000});
      const n='home-'+orientation+'-'+colorScheme;
      if(process.argv.includes('--fixed')) {
        const pose=await page.evaluate(()=>{
          const g=window.__game, m=g.findMain('I-405 North');
          g.resize();
          g.placeCar(m,m.len*.12,1,28);
          g.env.set('day','clear',true);
          g.env.flushEnv();
          g.traffic.cars.length=0;
          g.traffic.reseed(405);
          g.traffic.fill(g.view());
          g.cineT=0; g.cineShot=0; g.camBlend=1;
          g.chaseFwd.set(Math.sin(g.phys.psi),0,Math.cos(g.phys.psi));
          g.car.update(0,1,g.phys,false,0);
          // updateCamera eases from the last rendered FOV, even in the held menu.
          g.camera.fov=76;
          g.camera.updateProjectionMatrix();
          g.updateCamera(0);
          g.draw(1000,0);
          return {road:g.path.label,metres:g.phys.s,xyz:g.camera.position.toArray(),
            rotation:g.camera.quaternion.toArray(),fov:g.camera.fov,
            ready:[...document.querySelectorAll('.mp-car canvas')].slice(0,3).map(c=>c.dataset.ready)};
        });
        writeFileSync(out+n+'-pose.json',JSON.stringify(pose,null,2)+'\n');
        console.log(n,'pose',JSON.stringify(pose));
      }
      await check(n,ins);
      await page.evaluate(()=>{
        const list=[...document.querySelectorAll('.menu *')].filter(e=>[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));
        const size=list.map(e=>parseFloat(getComputedStyle(e).fontSize));
        for(const [i,e] of list.entries()){e.dataset.originalStyle=e.getAttribute('style')||'';e.style.setProperty('font-size',size[i]*1.2+'px','important')}
      });
      await check(n+'-120',ins);
      await page.evaluate(()=>{const sc=document.querySelector('.sheet-scroll'); sc.scrollTop=sc.scrollHeight;});
      await check(n+'-120-end',ins);
      await page.evaluate(()=>{document.querySelector('.sheet-scroll').scrollTop=0;});
      await page.evaluate(()=>document.querySelectorAll('[data-original-style]').forEach(e=>{e.setAttribute('style',e.dataset.originalStyle);delete e.dataset.originalStyle}));
    }
  }
  if(errors.length) throw Error(errors.join('; '));
}finally{await browser.close()}

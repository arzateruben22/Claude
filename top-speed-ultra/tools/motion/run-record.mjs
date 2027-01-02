// node tools/motion/run-record.mjs [studio-directory] [output-directory]
// Add --driver after the two paths to record Chad on the first route.
// That uses index.html from driver-review.mjs with its --camera flag.
// Same player adapter and paired cameras as the motion studio.
import {chromium} from 'playwright';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const p=resolve(process.argv[2]||'tests/out/motion/site','index.html');
const driver=process.argv.includes('--driver');
const out=resolve(process.argv[3]||'tests/out/motion/run');
mkdirSync(out,{recursive:true});
process.chdir(out);
if(driver)assert(readFileSync(p,'utf8').includes('Driver unavailable'),'Use the driver-review camera build');
const version=createHash('sha256').update(readFileSync(p)).digest('hex');
for(const f of ['0.json','1.json','2.json']){
 if(existsSync(f))assert.equal(JSON.parse(readFileSync(f,'utf8')).version,version,'Choose an empty output directory for a new build.');
}
const browser=await chromium.launch({executablePath:process.env.MOTION_CHROME||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
 const page=await browser.newPage(), errors=[];
 page.setDefaultTimeout(480000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
 await page.goto(pathToFileURL(p).href+'?capture=1&w=330&h=440');
 await page.waitForFunction(()=>window.__studio?.ready);
 await page.evaluate(driver=>{
   const out=document.createElement('canvas');out.width=696;out.height=552;
   const ctx=out.getContext('2d',{alpha:false}),src=document.getElementById('c');
   const s=window.__studio;
   const label=(a,x,y,size,col,weight=650)=>{
     ctx.fillStyle=col;ctx.font=weight+' '+size+'px system-ui,sans-serif';ctx.fillText(a,x,y);
   };
   window.sessionFrame=(id,f)=>{
     const name=[driver?'CHAD':'DANNY','KATE','JORDY'][id];
     if(f===0){
       const a=s.setup([driver?'chad':'danny-tran','kate-morgan','mateo-reyes'][id],'walk','pair',1);
       if(a.mode!=='player')throw Error('unexpected controller');
       s.cmd({follow:true,camYaw:[0,.31,-.32][id]});
     }
     let step,pressure;
     for(let k=0;k<2;k++){
       const t=f*2+k;
       let x=0,y=0,run=false;
       if(id===0){
         const rest=t<12||(t>=198&&t<216)||t>=255;
         x=!rest&&t>=165&&t<200?1:0;
         y=rest||x?0:t>=92?-1:t<44?.68:1;
         run=t>=44&&t<200;
       }else if(id===1){
         const a=t<=92?0:Math.min(1,(t-92)/78)*Math.PI*.83;
         if(t>=8&&t<262){x=Math.sin(a);y=Math.cos(a);run=t<218}
       }else if(t>=8&&t<265){
         run=t>=112&&t<236;
         y=run?1:.78;
       }
       step=!x&&!y?'Rest':run?'Run':'Walk';
       pressure=Math.hypot(x,y);
       s.cmd({stick:[x,y],run});s.tick(1/60,k===1);
     }
     const z=s.sample();
     if(!Number.isFinite(z.speed)||Math.abs(z.t-(f+1)/30)>.0002)throw Error(JSON.stringify([z.speed,z.t,f]));
     if(src.width!==660||src.height!==440)throw Error('unexpected canvas');
     ctx.fillStyle='#091420';ctx.fillRect(0,0,696,552);ctx.drawImage(src,18,56);
     ctx.fillRect(346,56,4,440);
     label('OC ULTRA',18,35,19,'#eff5f7',820);
     label('0'+(id+1)+'     /     '+name,151,35,16,'#74e6cd');
     label(['Reversal','Running turn','Walk into run'][id],488,35,17,'#eff5f7');
     label('Stick input',18,531,15,'#aab9ce');label(step==='Rest'?'Rest':pressure>.92?'Full':'Light',128,531,16,'#eff5f7');
     label(z.speed.toFixed(2)+' m/s',285,531,16,'#eff5f7');
     label('1×    /    30 fps',560,531,15,'#aab9ce');
     ctx.fillStyle='#74e6cd';ctx.fillRect(18,496,(f+1)*660/150,3);
     return {data:out.toDataURL('image/jpeg',.98).split(',')[1],t:z.t,v:z.speed,step,head:z.head,hips:z.hips,lh:z.handL,rh:z.handR,fl:z.footL,fr:z.footR};
   }
 },driver);
 for(const i of driver?[0]:[0,1,2]){
  if(existsSync(i+'.json'))continue;
  const rows=[];
  for(let f=0;f<150;f+=5){
   const frames=await page.evaluate(([i,f])=>Array.from({length:5},(_,k)=>window.sessionFrame(i,f+k)),[i,f]);
   assert.equal(errors.length,0,JSON.stringify(errors));
   for(const {data,...stats} of frames){
     const j=i*150+rows.length;
     writeFileSync(String(j).padStart(3,'0')+'.jpg',Buffer.from(data,'base64'));rows.push(stats);
   }
   if(f%25===0)console.log(new Date(),i,f,rows.at(-1).v);
  }
  assert.equal(rows.length,150);
  assert(Math.max(...rows.map(q=>q.v))>2.5);assert(rows.at(-1).v<.05);
  writeFileSync(i+'.json',JSON.stringify({version,rows}));
 }
}finally{await browser.close()}

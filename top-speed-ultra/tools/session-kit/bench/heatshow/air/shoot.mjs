import { build } from 'esbuild'; import { chromium } from 'playwright'; import { readFileSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const S='/tmp/claude-0/s/578810119474/scratchpad/heatshow/air/',R=process.cwd(),set=process.argv[2]??'main';
const b=await build({stdin:{resolveDir:R,loader:'ts',contents:readFileSync(S+'page.ts','utf8')},bundle:true,format:'iife',write:false,define:{'import.meta.env':'{}'},loader:{'.webp':'dataurl','.png':'dataurl','.jpg':'dataurl'},logLevel:'error'});
writeFileSync(S+'page.html','<body style="margin:0">'); 
const br=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const pg=await br.newPage({viewport:{width:390,height:844}});pg.setDefaultTimeout(600000);const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(/error|warn/i.test(m.type())||/THREE/.test(m.text()))errs.push(m.text().slice(0,900))});
await pg.goto('file://'+S+'page.html');await pg.addScriptTag({content:b.outputFiles[0].text});await pg.waitForFunction(()=>window.ready);
const looks=[['ultra-night',{time:'night'}],['ultra-day',{time:'day'}],['retro-night',{time:'night',retro:1}],['retro-day',{time:'day',retro:1}]];
const sets={main:[['h1',{heat:1}],['h3',{heat:3}],['h4-hunt',{heat:4,light:'hunting',ld:4,lds:24}],['h4-lock-chase',{heat:4,view:'chase'}],['h5-lock',{heat:5}],['jet-in',{heat:5,u:-1.1}],['boom',{heat:5,u:.05}],['jet-out',{heat:5,pass:1,u:.8}],['jet-out2',{heat:5,pass:1,u:1.7}]],
 near:[['news',{heat:3,at:'news',zoom:6}],['cop',{heat:4,at:'cop',zoom:14}],['jet-in',{heat:5,u:-.6,at:'jets',zoom:12}],['jet-over',{heat:5,pass:1,u:.12,at:'jets',zoom:50}],['jet-out',{heat:5,pass:1,u:.6,at:'jets',zoom:14}],['jet-out2',{heat:5,pass:1,u:1.4,at:'jets',zoom:10}]],
 sky:[1,2,3,4,5].map(h=>['h'+h,{heat:h,light:'hunting',ld:5,lds:26}])};
for(const [l,a] of looks){for(const [n,o] of sets[set]){const st=await pg.evaluate(o=>window.shot(o),{...a,...o});await pg.screenshot({path:`${S}${set}-${l}-${n}.png`});console.log(l,n,JSON.stringify(st))}}
console.log('errors',errs.length,[...new Set(errs)].slice(0,6).join('\n'));await br.close();
const names=sets[set].map(x=>x[0]);execFileSync('python3',['-c',`
from PIL import Image,ImageDraw
L=${JSON.stringify(looks.map(x=>x[0]))};N=${JSON.stringify(names)};w,h=${set==='near'?'260,260':'222,480'}
im=Image.new('RGB',(w*len(N),h*len(L)))
for j,l in enumerate(L):
  for i,n in enumerate(N):
    a=Image.open('${S}${set}-%s-%s.png'%(l,n)).convert('RGB')
    if '${set}'=='near': a=a.crop((0,227,390,617))
    im.paste(a.resize((w,h),Image.LANCZOS),(i*w,j*h));ImageDraw.Draw(im).text((i*w+4,j*h+4),l+' '+n,fill=(255,255,0))
im.save('${S}sheet-${set}.png')`]);

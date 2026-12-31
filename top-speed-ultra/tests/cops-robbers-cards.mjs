// node tests/cops-robbers-cards.mjs
// Render the real React score, guidance and result components. Deliberately independent of
// WebGL so every driver, tie, rank and long name can be checked together.
// Complements the in-game frames and replay tests. No play or score claims.
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {mkdirSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fontFaces} from '../scripts/fonts.mjs';
import assert from 'node:assert/strict';
const dir=resolve('tests/out',process.env.CARD_OUT||'cops-robbers-cards');
mkdirSync(dir,{recursive:true});
const js=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {TagHud} from './src/ui/TagHud';
import {driver,finishSet} from './src/game/tagLadder';
const root=createRoot(document.getElementById('root'));
let taps=[],sequence=0;
window.scenario=({level,points,wins,losses,win,rounds,eligible=true,tie=false,here=true})=>{
 const state={level,points,wins,losses,rounds};
 const set=finishSet(state,win,eligible);
 const result={set,win,credits:eligible?(win?40:20):0,streak:win?wins+1:0,
   you:tie?1142:win?2240:435,rival:tie?1142:win?1284:2261,why:eligible?'':'Continued run · no credits',left:10,newBest:win};
 const view={result,driver:driver(state),splash:{onIt:9},drops:2};
 const game={tagHere:here,tagState:()=>view,tagAgain:()=>taps.push('again'),endTag:()=>taps.push('exit')};
 flushSync(()=>root.render(<TagHud key={++sequence} game={game} touch />));
 return {driver:view.driver,set};
};
window.guide=(step)=>{
 const to={turn:2.6,metres:124}, robber=step>=2;
 const view={driver:'Midnight',role:robber?'robber':'cop',you:3740,rival:3062,left:90,t:step*3,
   line:'',splash:{onMe:0,count:step%3,tank:3,slow:step===1,loose:step===7,bagAt:to},
   rivalAt:to,hot:true,lotLeft:null,dropAt:{turn:-.18,metres:84,offset:-4,lane:true},
   stashAt:robber?to:null,edge:step===3||step===4?130:null,
   turn:step===3?{side:'right',metres:120}:null,
   out:step===5||step===6?1.7:0,ringAt:step===5?to:null};
 const game={input:{},tagState:()=>view,tagMarks:{follow(fn){
   fn({x:50,y:24,edge:0,shown:true});return ()=>{};
 }}};
 flushSync(()=>root.render(<TagHud key={++sequence} game={game} touch />));
};
window.taps=taps;`},bundle:true,jsx:'automatic',write:false,outdir:dir,format:'iife',define:{'process.env.NODE_ENV':'"production"'}});
const font=fontFaces(name=>'data:font/woff2;base64,'+readFileSync('ios-app/fonts/'+name).toString('base64'));
const css=js.outputFiles.find(f=>f.path.endsWith('.css')).text, code=js.outputFiles.find(f=>f.path.endsWith('.js')).text;
const b=await chromium.launch({args:['--disable-gpu']});
const issues=[];
try{
 const page=await b.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:1});
 page.setDefaultTimeout(180000);
 page.on('pageerror',err=>issues.push(String(err)));
 await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+font+css+
   '*{box-sizing:border-box}body{margin:0;background:#28344b}.app{--f-ui:"Inter Variable",sans-serif;--sa-t:0px;--sa-r:0px;--sa-l:0px;--hud-sans:var(--f-ui);--ctl-b:14px;--nh-gas-h:96px;position:absolute;inset:0}</style>'+
   '<div class="app" data-skin="night" data-hud="touch" id="root"></div>');
 await page.addScriptTag({content:code});
 const conditions=[
   {level:0,rounds:0,points:0,wins:0,losses:0,win:true},
   {level:0,rounds:1,points:3,wins:1,losses:0,win:false},
   {level:0,rounds:2,points:6,wins:2,losses:0,win:true},
   {level:0,rounds:2,points:2,wins:0,losses:2,win:false,tie:true},
   {level:5,rounds:35,points:42,wins:0,losses:0,win:false,eligible:false,here:false},
   ...Array.from({length:6},(_,level)=>[true,false].flatMap(win=>[[0,0],[1,0],[0,1],[1,1]].map(([wins,losses])=>
     ({level,win,wins,losses,rounds:20,points:[38,49,80,132,156,164][level]})))).flat()
 ];
 for(const [width,height] of [[375,667],[667,375],[390,844],[844,390]]){
   await page.setViewportSize({width,height});
   for(let step=0;step<8;step++){
     const faults=await page.evaluate(async step=>{
       window.guide(step);await document.fonts.ready;
       const failures=[],one=s=>document.querySelector(s),rect=s=>one(s).getBoundingClientRect();
       const touches=(a,b)=>a.right>b.left&&b.right>a.left&&a.bottom>b.top&&b.bottom>a.top;
       const hint=rect('.tag-line-ws'),pin=rect('.tag-pin');
       if(hint.height>34||hint.left<0||hint.right>innerWidth)failures.push('wrapped or missing instruction');
       if(touches(hint,pin))failures.push('marker over hint');
       if(touches(rect('.tag-role'),rect('.tag-clock')))failures.push('role over clock');
       if(step<7&&!one('.tag-drops').textContent.includes(step<2?'to pop':'on you'))failures.push('unclear count');
       if(step===5&&(!one('.tag-line-ws svg')||one('[data-tag-drop]')))failures.push('competing directions');
       if(step===3&&!one('.tag-line-ws').textContent.includes('Right'))failures.push('no turn cue');
       return failures;
     },step);
     if(faults.length)issues.push({width,step,faults});
     if(width===375||width===667)await page.screenshot({path:dir+'/'+width+'-guide-'+step+'.png'});
   }
   for(const [index,data] of conditions.entries()){
     const result=await page.evaluate(data=>window.scenario(data),data);
     assert.equal(result.set.earned,data.eligible===false ? 0 : (data.win ? 3 : 1)+(result.set.cleared?2:0));
     assert(result.set.progress>=0&&result.set.progress<=1);
     if(data.eligible===false)assert.equal(result.set.promoted,false);
     if(!index)await page.evaluate(()=>document.fonts.ready);
     const faults=await page.evaluate(()=>{
       const box=s=>document.querySelector(s).getBoundingClientRect(), bad=[];
       const card=box('.tag-result'),replay=box('[data-tag-again]'),exit=box('.tag-actions button');
       const limits={left:0,top:0,right:innerWidth,bottom:innerHeight-110};
       const fits=(a,b)=> a.left>=b.left-.5&&a.right<=b.right+.5&&a.top>=b.top-.5&&a.bottom<=b.bottom+.5;
       if(!fits(card,limits))bad.push('card crosses viewport or pedals');
       if(replay.width<44||replay.height<44||exit.width<44||exit.height<44||exit.right>replay.left)bad.push('tap bounds');
       for(const e of document.querySelectorAll('.tag-result :is(button,b,small,span,h2,strong,em)')){
         if(!fits(e.getBoundingClientRect(),card)||e.scrollWidth>e.clientWidth+1&&e.clientWidth>0)bad.push(e.textContent);
       }
       return bad;
     });
     if(faults.length)issues.push({width,index,driver:result.driver,faults});
     if(width<700&&[0,1,2,3,4,5,52].includes(index))await page.screenshot({path:dir+'/'+width+'-'+index+'.png'});
   }
   await page.locator('[data-tag-again]').tap();
   console.log(width+'x'+height,conditions.length,'cases');
 }
 assert.deepEqual(await page.evaluate(()=>window.taps),['again','again','again','again']);
 assert.deepEqual(issues,[]);
}finally{await b.close()}

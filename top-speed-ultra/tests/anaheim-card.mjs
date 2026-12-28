// Run with node tests/anaheim-card.mjs after building. Use the shipped CSS
// and fonts and feed the real HUD the longest legal results for all six runs.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {chromium} from 'playwright';

const html=await readFile(process.env.GAME_HTML||'dist/top-speed-ultra.html','utf8');
let styles=html.split('</head>')[0].match(/<style>[\s\S]*?<\/style>/g).join('\n');
assert(styles.includes('.activity-result'));
if(process.argv.includes('--source-styles')){
  // Isolate current card markup and styles against an older build's fonts.
  const fresh=await readFile('src/ui/activities.css','utf8');
  styles+='<style>.activity-result { margin:0; max-height:none }'+fresh+'</style>';
}
const {outputFiles}=await build({
  stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`
    import {createRoot} from 'react-dom/client';
    import {flushSync} from 'react-dom';
    import {ActivityHUD} from './src/ui/Activities';
    import {ACTIVITY_ROUTES} from './src/game/anaheim/ActivityRoutes';
    import {activityReward} from './src/game/anaheim/Activities';
    const root=createRoot(document.getElementById('root'));
    window.routes=ACTIVITY_ROUTES.map(r=>r.id);
    window.show=(id,mode)=>{
      const route=ACTIVITY_ROUTES.find(r=>r.id===id);
      const activity={route,phase:'complete',board:mode===2?'Unranked':'Unleashed',elapsed:682.234,
        best:573.591,record:mode===1,reward:mode===2?0:activityReward(route),waited:mode===1?0:24.9};
      flushSync(()=>root.render(<div className="app"><ActivityHUD key={id+mode} game={{activity}} say={(t)=>{window.said=t}} /></div>));
    };
  `},
  jsx:'automatic',bundle:true,write:false,loader:{'.css':'empty'},define:{'process.env.NODE_ENV':'"production"'}
});
const args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const browser=await chromium.launch({args}).catch(()=>chromium.launch({args,executablePath:'/opt/pw-browsers/chromium'}));
try {
  const page=await browser.newPage({hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">'+styles+
    '<style>*{animation:none!important;transition:none!important}</style><div id="root"></div>');
  await page.addScriptTag({content:outputFiles[0].text});
  await page.evaluate(async()=>{show(routes[0],0);await document.fonts.ready});
  for(const [width,height,top,side,bottom] of [[375,812,44,0,34],[812,375,0,44,21],[1440,810,0,0,0]]) {
    await page.setViewportSize({width,height});
    const samples=await page.evaluate(([top,side,bottom])=>{
      const css=document.documentElement.style;
      for(const [k,v] of Object.entries({t:top,l:side,r:side,b:bottom})) for(const el of [css,document.querySelector('.app').style]) el.setProperty('--sa-'+k,v+'px','important');   // (.app sets its own from the phone's)
      const rows=[];
      for(const id of routes) for(const mode of [0,1,2]) {
        show(id,mode);
        const d=document.querySelector('.activity-result'),r=d.getBoundingClientRect();
        if (document.querySelector('dialog[open]') || d.matches(':modal') || getComputedStyle(d).pointerEvents!=='none')
          throw Error('The result interrupted play');
        const buttons=[...d.querySelectorAll('button')];
        const fits=r.top>=top && r.bottom<=innerHeight-bottom && r.left>=side && r.right<=innerWidth-side &&
          d.scrollWidth<=d.clientWidth+1 && d.scrollHeight<=d.clientHeight+1;
        const actions=buttons.length===2 && buttons.every(b=>{
          const t=b.getBoundingClientRect();
          return getComputedStyle(b).pointerEvents==='auto' && t.height>=44 && t.width>=44 && t.top>=r.top && t.bottom<=r.bottom && t.left>=r.left && t.right<=r.right;
        });
        if (r.bottom >= innerHeight*.5) throw Error('Result covers the horizon '+id+' '+r.bottom);
        rows.push({id,mode,fits,box:[r.left,r.top,r.right,r.bottom,d.scrollWidth,d.clientWidth,d.scrollHeight,d.clientHeight].map(Math.round).join(),actions,red:window.said.includes('24.9 s excluded'),words:!!window.said&&![...d.childNodes].some(n=>n.nodeType===3)&&d.innerText.replace(/\s+/g,' ').trim()===buttons.map(b=>b.innerText.trim()).join(' ')});
      }
      return rows;
    },[top,side,bottom]);
    assert.equal(samples.length,18);
    for(const row of samples) {
      assert(row.fits && row.actions && row.words,JSON.stringify({width,...row}));
      assert.equal(row.red,['harbor','katella'].includes(row.id)&&row.mode!==1);
    }
    console.log('PASS',width,height,samples.length,'results in safe area with both actions');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}

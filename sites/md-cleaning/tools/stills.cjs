// the four stills, taken from the film itself without the page around it
const {chromium}=require('playwright');const Z='/tmp/claude-0/s/309391030655/scratchpad/cle/';
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
for(const [n,w,h] of (process.argv[2]==='tall'?[['tall',780,1688]]:[['wide',1600,900]])){const p=await b.newPage({viewport:{width:w,height:h}});await p.goto('http://127.0.0.1:8797/sites/md-cleaning/');await p.waitForSelector('.is-drawn');await p.waitForLoadState('networkidle');
await p.addStyleTag({content:'.board{opacity:0!important}.lines,.top,.ticks,.stage::after,.strip{display:none!important}'});
for(const [t,q] of [['',0],['-end',process.argv[2]==='tall'?.225:.23]]){await p.evaluate(q=>{const r=document.querySelector('.film-run');document.querySelector('.film').dataset.panel=0;scrollTo({top:r.offsetHeight*q,behavior:'instant'})},q);await p.waitForFunction(q=>Math.abs(+document.querySelector('.film').style.getPropertyValue('--p')-q)<.002,q,{timeout:20000});await p.waitForTimeout(600);await p.locator('.stage').screenshot({path:Z+`still-${n}${t}.png`})}await p.close()}
await b.close()})()

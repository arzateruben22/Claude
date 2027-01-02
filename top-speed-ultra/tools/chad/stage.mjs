// node tools/chad/stage.mjs <dist/top-speed-ultra.html> <output> [high|low]
//   [--model=original|ultra|retro] [--preload] [--time=noon|sunset|night] [--venue=lot57|stoppage]
//   [--phone] also records the unmodified production menu and picker by touch.
// CHAD_CHROME overrides the default Playwright browser. One browser per run.
// Loopback HTTP preserves a shared origin for the WebP assets. --file-url tests file://.
// Picker lights follow the outfit tier. Only a real venue reflects game time.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {createReadStream} from 'node:fs';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const {positionals,values}=parseArgs({allowPositionals:true,options:{
  model:{type:'string',default:'original'},preload:{type:'boolean',default:false},time:{type:'string',default:'noon'},
  venue:{type:'string'},dpr:{type:'string',default:'1'},'file-url':{type:'boolean'},phone:{type:'boolean'}
}});
const [file,output,quality='high']=positionals;
assert(file&&output&&existsSync(file),'Expected a built game and output directory');
const {model,venue}=values,dpr=Number(values.dpr),time=values.time==='noon'?'day':values.time;
assert(['high','low'].includes(quality)&&['day','sunset','night'].includes(time));
assert(['original','ultra','retro'].includes(model)&&[1,2].includes(dpr));
assert(!venue||['lot57','stoppage'].includes(venue));
const out=resolve(output),game=resolve(file);
let url=pathToFileURL(game),server;
if(!values['file-url']){
  // Only the requested built page and its four known maps and portrait still are served.
  server=createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    const page=path==='/top-speed-ultra.html',map=/^\/od-chad\/(portrait|surface|card)(-lite)?\.webp$/.test(path);
    if(req.method!=='GET'||(!page&&!map)){res.writeHead(404).end();return}
    const source=page?game:join(dirname(game),path.slice(1));
    if(!existsSync(source)){res.writeHead(404).end();return}
    res.writeHead(200,{'Content-Type':page?'text/html; charset=utf-8':'image/webp'});
    createReadStream(source).on('error',()=>res.destroy()).pipe(res);
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
  server.unref();
  url=new URL('http://127.0.0.1:'+server.address().port+'/top-speed-ultra.html');
}
if(venue){url.searchParams.set('venue',venue);url.searchParams.set('stills','1')}
url.hash='owner';
mkdirSync(out,{recursive:true});
const started=Date.now();
function report(message){console.log(Math.round((Date.now()-started)/1000)+'s',message)}
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const record={mode:venue??'picker',scheme:url.protocol,model,quality,time,dpr,
  preload:values.preload,images:[],frames:[],errors:[]};
const save=()=>writeFileSync(join(out,'capture.json'),JSON.stringify(record,null,2)+'\n');
let page;
try{
  const phone=!!(values.phone||venue);
  const ctx=await browser.newContext({deviceScaleFactor:dpr,viewport:phone?{width:390,height:844}:{width:1280,height:900},
    hasTouch:phone,isMobile:phone});
  await ctx.addInitScript(({quality,time,model})=>{
    localStorage.setItem('tsu.founderReveal','1');
    localStorage.setItem('lot57.seen','1');
    localStorage.setItem('tsu.settings',JSON.stringify({v:10,quality,style:quality==='low'?'retro':'standard',
      qualityChosen:true,adaptive:false,density:'none',time,weather:'clear',owner:true,packTest:true,
      character:'chad',presentation:'m',pursuitMusic:0,start:'I-405 North'}));
    if(model!=='original')window.__realChad=model;
    // Observe Three's own scene announcements. Keep no model alive for the test.
    const scenes=[];
    const tools=new EventTarget();
    tools.addEventListener('observe',e=>{if(e.detail?.isScene)scenes.push(new WeakRef(e.detail))});
    window.__THREE_DEVTOOLS__=tools;
    window.__inspectChad=()=>{
      const found=[];
      for(const ref of scenes)ref.deref()?.traverseVisible(obj=>{
        if(!obj.userData?.realChad)return;
        let tris=0,meshes=0;
        obj.traverseVisible(m=>{
          if(!m.isMesh)return;
          meshes++;
          tris+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
        });
        found.push({name:obj.name,meshes,tris});
      });
      return {scenes:scenes.filter(s=>s.deref()).length,found,shown:window.__chadShown??0,memory:navigator.deviceMemory??null,state:window.__chadState??null,maps:window.__chadMaps??null};
    };
  },{quality,time,model});
  page=await ctx.newPage();
  function noteImage(phase,url){
    const path=new URL(url).pathname;
    if(!path.startsWith('/od-chad/'))return;
    const event={phase,path,ms:Date.now()-started};
    record.images.push(event);report(JSON.stringify(event));save();
  }
  page.on('request',r=>noteImage('request',r.url()));
  page.on('response',r=>noteImage(r.status(),r.url()));
  page.on('requestfailed',r=>noteImage(r.failure()?.errorText??'failed',r.url()));
  page.setDefaultTimeout(900000);
  const issue=e=>{const msg=String(e).slice(0,240);record.errors.push(msg);report(msg);save()};
  const bootError=new Promise((_,reject)=>page.on('pageerror',e=>{issue(e);reject(e)}));
  page.on('console',m=>{if(m.type()==='error'&&/shader|program|THREE/i.test(m.text()))issue(m.text())});
  report('Opening '+record.mode+' '+model+' '+quality+' '+time);
  await Promise.race([page.goto(url.href,{waitUntil:'domcontentloaded'}),bootError]);
  report('Document loaded');save();
  let checking=false;
  const observer=setInterval(async()=>{
    if(checking||page.isClosed())return;
    checking=true;
    try{
      const state=await page.evaluate(()=>({
        menu:!!document.querySelector('.overlay.menu'),load:!!document.querySelector('.overlay.loading-screen'),
        game:!!window.__game,net:!!window.__game?.net,stage:window.__castStage?.id??null,
        percent:document.querySelector('.ls-pct')?.getAttribute('aria-valuenow')??null,
        tier:window.__realChad??null,model:window.__chadState??null,shown:window.__chadShown??0,
        memory:navigator.deviceMemory??null
      }));
      report(JSON.stringify(state));record.progress=state;save();
    }catch{}finally{checking=false}
  },30000);observer.unref();
  await Promise.race([page.waitForFunction(()=>window.__game?.net||window.__onfootError,null,{polling:500}),bootError]);
  const preview=async()=>{
    if(model==='original')return;
    await page.waitForFunction(()=>['ready','failed'].includes(window.__chadState),null,{polling:300,timeout:45000});
    record.preflight=await page.evaluate(()=>window.__inspectChad());
    report(JSON.stringify(record.preflight));save();
    assert.equal(record.preflight.state,'ready','Failed preflight');
  };
  record.settings=await page.evaluate(()=>{
    const {quality,style,character,time,owner,packTest}=window.__game.settings;
    return {quality,style,character,time,owner,packTest};
  });
  report(JSON.stringify(record.settings)); save();
  assert.equal(record.settings.character,'chad');
  assert.equal(record.settings.time,time);
  assert.equal(record.settings.quality,quality);
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const inspect=async()=>{
    const got=await page.evaluate(()=>window.__inspectChad());
    record.last=got;save();
    assert(got.scenes>0,'The Three observe hook did not see a scene');
    if(model!=='original'){
      assert.equal(got.state,'ready','The new character failed to load');
      assert(got.found.some(m=>m.tris>0),'No visible realChad group found');
    }else assert(!got.found.length,'Unexpected opt-in on default route');
    return got;
  };
  const shot=async(name,info,clip)=>{
    const frame={name,...info,geometry:await inspect()};
    await page.screenshot({path:join(out,name+'.png'),clip});
    record.frames.push(frame);save();report(name);
  };
  if(!venue){
    const mobileShot=async name=>{
      const state=await page.evaluate(()=>{
        const card=document.querySelector('.mp-who-face img');
        const photos=[...document.querySelectorAll('.cast-card.pack img')];
        const info=img=>img?{newPortrait:img.src===window.__chadCard,loaded:img.complete&&img.naturalWidth>0,
          width:img.naturalWidth,height:img.naturalHeight,box:img.getBoundingClientRect().toJSON()}:null;
        return {width:innerWidth,height:innerHeight,state:window.__chadState,menu:info(card),
          cards:photos.map(info),portraitReady:!!window.__chadCard,selected:window.__castStage?.id};
      });
      (record.phone??=[]).push({name,...state});
      save();report(name+' '+JSON.stringify(state));
      await page.screenshot({path:join(out,name+'.png')});
    };
    record.lighting='Character picker. Fixed key, rim and fill, modified by outfit tier only.';
    await page.waitForFunction(()=>document.querySelector('.overlay.menu')&&!document.querySelector('.overlay.loading-screen'),null,{polling:350});
    report('Menu ready');
    if(values.preload&&model!=='original'){
      // Exercise the game's real catalog query in isolation before its first
      // picker render. Keep the production eight-second deadline untouched.
      await settle();
      report('Requesting cast catalog');
      await page.evaluate(async()=>{await window.__castInfo()});
      await preview();
      record.preloaded=record.preflight;
      save();
    }
    if(values.phone){
      await mobileShot('menu');
      await page.locator('.mp-who:visible').first().tap();
    }else await page.locator('[data-tab="driver"]:visible').first().evaluate(b=>b.click());
    await page.waitForFunction(()=>window.__castStage||document.querySelector('.mp-who'),null,{polling:250});
    if(!await page.evaluate(()=>!!window.__castStage))await page.locator('.mp-who:visible').first().evaluate(b=>b.click());
    await page.waitForFunction(()=>window.__castStage?.lod===0,null,{polling:300});
    if(values.phone)await mobileShot('first-selection');
    await preview();
    if(model!=='original'&&!record.preflight.found.length){
      report('Reselecting Chad after the first picker load');
      await page.locator('button.cast-card:not(.pack):not(.case)').first().evaluate(b=>b.click());
      await page.waitForFunction(()=>window.__castStage?.id!=='chad',null,{polling:200,timeout:30000});
      await page.locator('button.cast-card.pack').filter({hasText:'Chad'}).first().evaluate(b=>b.click());
      await page.waitForFunction(()=>window.__castStage?.id==='chad'&&window.__castStage.lod===0,null,{polling:200,timeout:30000});
    }
    record.stage=await page.evaluate(()=>({...window.__castStage}));
    report(JSON.stringify(record.stage));
    assert.equal(record.stage.id,'chad');
    await page.waitForFunction(()=>window.__castStage.settled&&!(window.__chadMaps>0),null,{polling:250});
    await page.waitForTimeout(4500);
    if(values.phone){
      await mobileShot('picker');
      await page.setViewportSize({width:844,height:390});
      await settle();await mobileShot('picker-wide');
      await page.setViewportSize({width:1280,height:900});
      await settle();
    }
    // Same layout as tools/chad-sheet.mjs. Moving the existing canvas
    // removes menu occlusion. The renderer, lighting and character stay live.
    await page.evaluate(()=>{
      const c=document.querySelector('.cast-stage canvas');
      c.style.cssText='position:fixed;left:0;top:0;width:640px;height:880px;z-index:99999;background:#c9ccd2;max-width:none;max-height:none';
      document.body.append(c);dispatchEvent(new Event('resize'));
    });
    for(const [name,angle] of [['three-quarter',.7],['side',Math.PI/2],['back',Math.PI],['front',0]]){
      await page.evaluate(a=>{window.__castStage.hold=a},angle);
      await page.waitForFunction(a=>Math.abs(window.__castStage.turn-a)<1e-6,angle,{polling:150});
      await settle();
      await shot('chad-'+name,{angle},{x:0,y:0,width:640,height:880});
    }
  }else{
    await page.waitForFunction(()=>window.__onfootError||(window.__game?.venue()?.phase==='foot'&&window.__onfoot?.ready),null,{polling:500});
    await preview();
    const error=await page.evaluate(()=>window.__onfootError??null);
    assert.equal(error,null);
    await page.waitForFunction(()=>!(window.__chadMaps>0),null,{polling:250});
    await page.addStyleTag({content:'#onfoot-host *:not(canvas):not(:has(canvas)){visibility:hidden!important}'});
    const setup=await page.evaluate(()=>{
      const o=window.__onfoot;
      o.view('third');o.sim(2.5);
      const p=o.pos(),a=(p.heading??p.yaw??0)+205*Math.PI/180,y=p.y??0;
      const camera=[p.x-Math.sin(a)*3.6,y+1.5,p.z-Math.cos(a)*3.6,p.x,y+.92,p.z];
      o.camera(camera);for(let i=0;i<3;i++)o.render();
      const light=typeof o.light==='function'?o.light():o.light;
      return {avatar:o.cast().avatar,camera,lighting:{alt:light?.alt,az:light?.az,daylight:light?.daylight,city:light?.city}};
    });
    assert.equal(setup.avatar,'chad');
    record.lighting=setup.lighting;
    await settle();
    await shot(venue+'-'+time,setup);
  }
  assert.deepEqual(record.errors,[]);
  record.complete=true;
}catch(error){
  record.failure=String(error).slice(0,420); report(record.failure);save();
  if(page&&!page.isClosed()){
    record.last=await page.evaluate(()=>window.__inspectChad?.()).catch(()=>null);
    await page.screenshot({path:join(out,'diagnostic.png'),timeout:30000}).catch(()=>{});
  }
  throw error;
}finally{save();await browser.close();server?.close()}

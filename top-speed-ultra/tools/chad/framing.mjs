// node tools/chad/framing.mjs. Isolate the actual castStage and the real
// buildPerson path. Do not spend time drawing the freeway between angles.
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const out=resolve('tests/out/chad/framing');
mkdirSync(out,{recursive:true});
const result=await build({bundle:true,write:false,minify:true,format:'iife',globalName:'driver',
  entryPoints:['src/ui/castStage.ts'],platform:'browser',target:'es2020',
  define:{'import.meta.env':'{}','__IOS_APP__':'false','__PRIVATE_GARAGE__':'false','__HALO__':'false','__START_VENUE__':'""'},
  loader:{'.glb':'dataurl','.webp':'dataurl','.jpg':'dataurl','.jpeg':'dataurl','.png':'dataurl','.svg':'dataurl'}});
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const review=[];
try{
  for(const tier of ['ultra','retro']){
    const page=await browser.newPage({viewport:{width:640,height:880},deviceScaleFactor:1,reducedMotion:'reduce',hasTouch:true});
    page.setDefaultTimeout(90000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(String(e));console.error(String(e).slice(0,180))});
    await page.addInitScript(tier=>{window.__realChad=tier},tier);
    await page.route('**/*',route=>{
      const path=new URL(route.request().url()).pathname;
      if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0;background:#c9cdd5}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><script src="/stage.js"></script>'});
      if(path==='/stage.js')return route.fulfill({contentType:'text/javascript',body:Buffer.from(result.outputFiles[0].contents)});
      if(/^\/od-chad\/(portrait|surface)(-lite)?\.webp$/.test(path))
        return route.fulfill({contentType:'image/webp',body:readFileSync('public'+path)});
      return route.abort();
    });
    await page.goto('http://127.0.0.1/');
    console.log(tier,'boot',await page.evaluate(()=>[typeof window.driver,window.__chadState]));
    assert.deepEqual(errors,[]);
    await page.waitForFunction(()=>['ready','failed'].includes(window.__chadState));
    assert.equal(await page.evaluate(()=>window.__chadState),'ready');
    await page.evaluate(()=>{
      window.picker=window.driver.castStage(document.querySelector('canvas'));
      window.picker.show('chad');
    });
    await page.waitForFunction(()=>window.picker.state.lod===0);
    for(const [label,angle] of [['front',0],['three-quarter',.7],['side',Math.PI/2],['back',Math.PI]]){
      const info=await page.evaluate(async angle=>{
        const stage=window.picker;stage.state.hold=angle;
        const frame=()=>new Promise(done=>requestAnimationFrame(done));
        await frame();await frame();
        const canvas=document.querySelector('canvas');
        const probe=document.createElement('canvas');
        probe.width=canvas.width;probe.height=canvas.height;
        const ctx=probe.getContext('2d');
        ctx.drawImage(canvas,0,0);
        const data=ctx.getImageData(0,0,probe.width,probe.height).data;
        let top=Infinity,bottom=-1;
        for(let i=3;i<data.length;i+=4)if(data[i]>200){
          const y=Math.floor(i/4/probe.width);top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
        return {shown:window.__chadShown,tris:stage.state.tris,angle:stage.state.turn,top,bottom:probe.height-bottom-1};
      },angle);
      assert.equal(info.shown,1);assert.equal(info.angle,angle);
      assert(info.top>1&&info.bottom>1&&info.top<110&&info.bottom<110,'Clipped or missing body '+JSON.stringify(info));
      assert.deepEqual(errors,[]);
      const file=tier+'-'+label;
      await page.screenshot({path:resolve(out,file+'.png')});
      console.log(file,info.tris,info.top,info.bottom);
      review.push({file,...info});
    }
    await page.evaluate(()=>window.picker.dispose());await page.close();
    execFileSync('magick',['-limit','thread','1',...review.slice(-4).map(r=>r.file+'.png'),'+append',tier+'.png'],{cwd:out});
  }
  writeFileSync(out+'/result.json',JSON.stringify(review,null,2));
}finally{await browser.close()}

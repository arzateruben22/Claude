// node tools/motion/film.mjs tests/out/motion/before-studio before
// Each encoded image is drawn from two real studio cameras at one animation tick.
// A single page and a bounded batch of frames are retained, even on the long audit.
import {chromium} from 'playwright';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync,readFileSync,renameSync,existsSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const site=resolve(process.argv[2]||'tests/out/motion/before-studio','index.html');
const tag=process.argv[3]||'before',audit=process.argv.includes('--all');
const option=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d;
const width=Number(option('width',audit?'216':'324')),height=Math.round(width*4/3);
const fps=Number(option('fps',audit?'15':'30'));
const hash=createHash('sha256').update(readFileSync(site)).digest('hex');
const dir=resolve('tests/out/motion',tag), file=join(dir,audit?'all-actions':'OC-Ultra-motion-'+tag);
mkdirSync(dir,{recursive:true});
const cast=['mateo-reyes','luna','danny-tran','chad','kate-morgan','marcus-bell'];
const reel=[[0,'idle',2.4],[1,'walk',3],[3,'jog',3],[2,'stop',2.7],[4,'corner',3.3],[5,'wave',3],[1,'talk',3],[0,'sit',4.8],[4,'two-step',3]];
const browser=await chromium.launch({executablePath:process.env.MOTION_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
let ff,errors=[];
try {
  const page=await browser.newPage();
  page.setDefaultTimeout(300000);
  page.on('pageerror',e=>{console.error(String(e).slice(0,400));errors.push(e.message)});
  page.on('console',m=>{if(m.type()==='error') console.log(m.text().slice(0,200))});
  await page.goto(pathToFileURL(site).href+'?capture=1&w='+width+'&h='+height);
  await page.waitForFunction(()=>window.__studio?.ready);
  const actions=await page.evaluate(()=>window.__studio.actions);
  const shots=audit?actions.flatMap(action=>cast.map((id,i)=>[i,action,action==='idle'?22:action==='sit'||action==='stool'?5.5:4])):reel;
  const include=new RegExp(option('match','.*'));
  assert(/^[a-zA-Z0-9_-]+$/.test(tag));
  const clips=join(dir,'clips');
  if(audit)mkdirSync(clips,{recursive:true});
  const duration=shots.reduce((a,v)=>a+Math.round(v[2]*fps),0)/fps;
  console.log(new Date(),hash,shots.length,duration,'seconds');
  await page.evaluate(({tag,width,height})=>{
    const studio=window.__studio, source=document.getElementById('c');
    const out=document.createElement('canvas');out.width=width*2+220;out.height=height+76;
    const ctx=out.getContext('2d',{alpha:false});
    const txt=(s,x,y,px,col,bold=600)=>{ctx.font=bold+' '+px+'px system-ui,sans-serif';ctx.fillStyle=col;ctx.fillText(s,x,y)};
    function block(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
    const ink='#0a111b',light='#eff6fa',accent='#76e5cd',grey='#9daec0';
    window.takeFrames=({frames,step,actor,move,index,duration})=>{
      const result=[];
      for(let i=0;i<frames;i++){
        let t=0;
        for(let k=0;k<step;k++) t=studio.advance(1/60,k===step-1);
        const z=studio.sample(),X=width*2+29;
        block(0,0,out.width,out.height,ink);ctx.drawImage(source,10,38);
        block(width+9,38,2,height,ink);
        txt('FRONT',11,25,12,grey);txt('SIDE',width+12,25,12,grey);
        txt('OC ULTRA',X,26,14,light,800);
        txt(tag.toUpperCase()+'     /     '+String(index+1).padStart(2,'0'),X,78,13,accent,700);
        const label=move.replaceAll('-',' ');
        txt(label[0].toUpperCase()+label.slice(1),X,116,label.length>10?20:27,light,700);
        txt(actor,X,141,16,grey,500);
        block(X,164,163,1,'#2a3b4b');
        txt('HIP HEIGHT',X,194,11,grey);txt((z.hips[1]*100).toFixed(1)+' cm',X,219,19,light);
        txt('ELAPSED',X,252,11,grey);txt(t.toFixed(2)+' s',X,277,19,light);
        txt('10 cm floor grid',11,out.height-15,12,grey,500);
        txt('1×    /    60 Hz simulation',X,out.height-15,12,grey,500);
        block(10,height+39,width*2,3,'#273345');block(10,height+39,width*2*t/duration,3,accent);
        result.push(out.toDataURL('image/jpeg',.935).split(',')[1]);
      }
      return result;
    };
  },{tag,width,height});
  function openClip(base){
    ff=spawn('ffmpeg',['-v','error','-threads','1','-filter_threads','1','-y','-framerate',String(fps),'-f','image2pipe','-vcodec','mjpeg','-i','pipe:0','-an','-pix_fmt','yuv420p','-c:v','libx264','-threads','2','-crf','17','-preset','veryfast','-movflags','+faststart',base+'.part.mp4'],{stdio:['pipe','inherit','inherit']});
    const exited=once(ff,'close');
    return async()=>{ff.stdin.end();assert.equal((await exited)[0],0);renameSync(base+'.part.mp4',base+'.mp4')};
  }
  const closeReel=audit?null:openClip(file);
  const history=[];
  for(let i=0;i<shots.length;i++){
    const [id,move,duration]=shots[i],who=cast[id];
    const title=who+'-'+move;
    if(audit&&!include.test(title))continue;
    const name=join(clips,title);
    const params={siteHash:hash,index:i,who,move,width,fps,duration};
    if(audit&&existsSync(name+'.json')&&existsSync(name+'.mp4')){
      assert.deepEqual(JSON.parse(readFileSync(name+'.json','utf8')),params,'Use another output name when changing the studio or sampling');
      history.push(params);continue;
    }
    const close=audit?openClip(name):null;
    const actor=await page.evaluate(({who,move})=>{const s=window.__studio;s.setup(who,move);return s.people.find(a=>a[0]===who)[1]},{who,move});
    const n=Math.round(duration*fps);assert(Number.isInteger(60/fps));
    console.log(new Date(),actor,move,n);
    for(let j=0;j<n;j+=6){
      const samples=await page.evaluate(job=>window.takeFrames(job),{frames:Math.min(6,n-j),step:60/fps,actor,move,index:i,duration});
      for(const [k,src] of samples.entries()){
        const png=Buffer.from(src,'base64');assert(png.length>3500);
        if(j+k===Math.floor(n*.56)||j+k===0)writeFileSync(join(dir,[actor,move,j+k].join('-')+'.jpg'),png);
        if(!ff.stdin.write(png)) await once(ff.stdin,'drain');
      }
      if(errors.length)throw Error(errors[0]);
    }
    if(close){
      await close();
      writeFileSync(name+'.json',JSON.stringify(params));
    }
    history.push({...params,frames:n});
    writeFileSync(file+'.json',JSON.stringify({siteHash:hash,history},null,1));
  }
  if(closeReel)await closeReel();
  console.log('Finished',history.length, audit?clips:file+'.mp4');
}finally{if(ff?.stdin.writable)ff.stdin.end();await browser.close()}

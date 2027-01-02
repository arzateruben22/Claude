// Run node tools/chad/close-up.mjs [folder] [--living] from top-speed-ultra.
// Requires Chromium and ffmpeg. The lens stays fixed throughout.
import {chromium} from 'playwright';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';

const living=process.argv.includes('--living');
const root=resolve('tests/out/chad',process.argv.slice(2).find(a=>a!=='--living')||'close-up');
// A smooth move with short acceleration ramps. Keep the long crossing
// through the front view steady enough to inspect the contours.
function ease(frame,start,end,ramp){
  const d=end-start,t=Math.max(0,Math.min(d,frame-start));
  const u=Math.min(t,d-t);
  const s=(u<ramp?u*u/(2*ramp):u-ramp/2)/(d-ramp);
  return t>d/2?1-s:s;
}
function turn(i){
  const glasses=i>=156;
  const yaw=Math.PI/2*(ease(i,0,39,10)-2*ease(i,39,117,11)+ease(i,117,156,10))
    -.79*(ease(i,156,180,8)-ease(i,180,204,8));
  // Look slightly ahead of a turn, then settle. A quick lid closure
  // and gentler reopening hide the two largest eye movements.
  const blinkAt=k=>ease(i,k-2,k,1)-ease(i,k,k+3,1);
  const shift=(i0,i1)=>ease(i,i0,i0+3,1)-ease(i,i1,i1+4,1);
  const phase=2*Math.PI*i/204;
  const gaze=[-.35*Math.sin(yaw)+.19*shift(18,52)-.21*shift(65,92)+.16*shift(91,136),
    .035-.094*shift(17,54)+.11*shift(90,139)];
  const motion={blink:blinkAt(19)+blinkAt(91),gaze,
    pitch:.029*Math.sin(3*phase)*Math.cos(yaw),
    yaw:.113*Math.sin(yaw),
    roll:.018*Math.sin(2*phase)*Math.cos(yaw)};
  return {yaw,glasses,motion};
}
mkdirSync(root,{recursive:true});
await studio(root);
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage(),errors=[];
  page.setDefaultTimeout(180000);
  page.on('pageerror',error=>errors.push(error.message));
  const url=pathToFileURL(root+'/index.html').href+'?body=1&capture=1&portrait=1&level-camera=1';
  async function open(level){
    await page.goto(url+'&level='+level);
    await page.waitForFunction(()=>window.__portrait&&window.__chadMaps===0);
  }
  async function shot(yaw,glasses,sunset,motion){
    const data=await page.evaluate(args=>window.__portrait(...args),[yaw,glasses,'smirk',false,sunset,false,motion]);
    assert.deepEqual(errors,[]);
    const frame=Buffer.from(data,'base64');
    assert.equal(frame.readUInt32BE(16),600);
    assert.equal(frame.readUInt32BE(20),720);
    return frame;
  }
  for(const level of ['retro','ultra']){
    await open(level);
    writeFileSync(root+'/'+level+'.png',await shot(.38,true,false));
    console.log(level);
  }
  const frames=[];
  if(living){
    for(const i of [39,117])assert.equal(Math.abs(turn(i).yaw),Math.PI/2);
    for(const i of [19,91])assert.equal(turn(i).motion.blink,1);
    for(let i=0;i<204;i++){
      const {yaw,glasses,motion}=turn(i);
      frames.push(await shot(yaw,glasses,true,motion));
      if(i%12===0)console.log(glasses?'Glasses':'Bare',i);
    }
  }else{
    // Original mirrored comparison, with glasses changing at centre.
    for(const glasses of [false,true]){
      const half=[];
      for(let i=0;i<=36;i++){
        const yaw=(glasses?-1:1)*.698*(1-Math.cos(Math.PI*i/36));
        half.push(await shot(yaw,glasses,true));
        if(i%12===0)console.log(glasses?'Glasses':'Bare',i);
      }
      frames.push(...half,...half.slice(1,-1).reverse());
    }
  }
  assert.equal(frames.length,living?204:144);
  const encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate','24',
    '-threads','2','-f','image2pipe','-vcodec','png','-i','pipe:0','-an','-c:v','libx264',
    '-threads','2','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',root+'/Chad.mp4'],
    {stdio:['pipe','ignore','inherit']});
  const done=once(encoder,'close');
  for(const frame of frames)if(!encoder.stdin.write(frame))await once(encoder.stdin,'drain');
  encoder.stdin.end();
  assert.equal((await done)[0],0);
  console.log(frames.length,'frames at 24 fps');
}finally{await browser.close()}

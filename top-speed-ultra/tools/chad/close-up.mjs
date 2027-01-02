// Run node tools/chad/close-up.mjs from top-speed-ultra. Requires Chromium
// and ffmpeg. The lens stays fixed for both tiers and the entire movie.
import {chromium} from 'playwright';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';

const root=resolve('tests/out/chad',process.argv[2]||'close-up');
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
  async function shot(yaw,glasses,sunset){
    const data=await page.evaluate(args=>window.__portrait(...args),[yaw,glasses,'smirk',false,sunset]);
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
  // Reverse the same 36 steps back to centre to avoid a jerk at the turn.
  // Swap the frames at the centre, when he is looking straight at the camera.
  for(const glasses of [false,true]){
    const half=[];
    for(let i=0;i<=36;i++){
      const yaw=(glasses?-1:1)*.698*(1-Math.cos(Math.PI*i/36));
      half.push(await shot(yaw,glasses,true));
      if(i%12===0)console.log(glasses?'Glasses':'Bare',i);
    }
    frames.push(...half,...half.slice(1,-1).reverse());
  }
  assert.equal(frames.length,144);
  const encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate','24',
    '-threads','2','-f','image2pipe','-vcodec','png','-i','pipe:0','-an','-c:v','libx264',
    '-threads','2','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',root+'/Chad.mp4'],
    {stdio:['pipe','ignore','inherit']});
  const done=once(encoder,'close');
  for(const frame of frames)if(!encoder.stdin.write(frame))await once(encoder.stdin,'drain');
  encoder.stdin.end();
  assert.equal((await done)[0],0);
  console.log('144 frames at 24 fps');
}finally{await browser.close()}

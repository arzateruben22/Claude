// Short paired-camera takes, replayed at quarter speed. Each argument after
// the tag is id/action/startingSecond, e.g. danny-tran/idle/0.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const [tag, ...shots] = process.argv.slice(2);
assert.match(tag,/^[a-z0-9-]+$/);
assert(shots.length);
const root = resolve('tests/out/motion');
const site = resolve(root, tag+'-studio/index.html');
const dir = resolve(root, tag);
mkdirSync(dir,{ recursive:true });
const browser = await chromium.launch({executablePath:process.env.MOTION_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const errors = [];
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(180000);
  page.on('console',msg=>{
    if(msg.type()==='error' && /shader error|invalid_operation/i.test(msg.text()))errors.push(msg.text());
  });
  page.on('pageerror', e=>{console.error(e.message); errors.push(String(e))});
  await page.goto(pathToFileURL(site).href+'?capture=1&w=180&h=240');
  await page.waitForFunction(()=>window.__studio?.ready);
  let n = 0;
  const width = 360, height = 240;
  for(const shot of shots){
    const [id, move, start] = shot.split('/');
    console.log(tag,shot);
    await page.evaluate(({id,move,start})=>{
      const s = window.__studio;
      s.setup(id,move);
      for(let k=0;k<Math.round(Number(start)*60);k++) s.advance(1/60,false);
    },{id,move,start});
    for(let k=0;k<8;k++){
      const frames=await page.evaluate(()=>{
        const s=window.__studio, c=document.getElementById('c'), out=[];
        for(let f=0;f<5;f++){
          for(let i=0;i<4;i++) s.advance(1/60,i===3);
          out.push(c.toDataURL('image/jpeg',.93).split(',')[1]);
        }
        return out;
      });
      for(const b64 of frames) {
        const f=Buffer.from(b64,'base64');
        assert(f.length>1500);
        writeFileSync(resolve(dir,String(n++).padStart(4,'0')+'.jpg'),f);
      }
      assert.deepEqual(errors,[]);
    }
  }
  const encode = (...a)=>execFileSync('ffmpeg',['-v','error','-threads','1','-filter_threads','1','-y',
    '-framerate','15/4','-i',dir+'/%04d.jpg','-an',...a]);
  encode('-frames:v',String(n),'-pix_fmt','yuv420p','-c:v','libx264','-threads','1','-crf','18','-preset','veryfast','-movflags','+faststart',dir+'/slow.mp4');
  encode('-vf','select=eq(mod(n\\,10)\\,3),scale=270:180,tile=4x'+shots.length,'-frames:v','1','-q:v','2',dir+'/review.jpg');
  writeFileSync(dir+'/take.json',JSON.stringify({shots,frames:n,width,height,hash:createHash('sha256').update(readFileSync(site)).digest('hex')},null,2));
} finally {
  await browser.close();
}

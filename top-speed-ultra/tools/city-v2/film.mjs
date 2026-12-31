// node tools/city-v2/film.mjs [--rotate] [--only=harbor|diamond] [--game=dist/top-speed-ultra.html]
// One continuous pass per street at 30 Hz game time, 4 real physics ticks per
// rendered frame. Capture time on software can be much longer than playback.
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {run,option,traverse} from './drive.mjs';

const takes=[
  {street:'harbor',light:'golden',time:'sunset',mph:36,frames:150,
   route:{name:'harbor-north',id:13,back:false,lane:2,start:5,cam:'cockpit',right:.39}},
  {street:'diamond',light:'night',time:'night',mph:24,frames:150,
   route:{name:'diamond-north',id:630,back:true,lane:3,start:29,cam:'chase',right:.23}}
];
const rotate=process.argv.includes('--rotate');
const pick=option('only','both'), out=resolve('tests/out/city-v2',option('out','film'));
const gameHash=createHash('sha256').update(readFileSync(option('game','dist/top-speed-ultra.html'))).digest('hex');
const selected=takes.filter(t=>pick==='both'||t.street===pick);
assert(selected.length);
assert.equal(option('tier','ultra'),'ultra');
await run(async(page,errors,quality)=>{
  for(const take of selected) {
    const {street,light,time,mph,route,frames}=take;
    const name=street+'-'+light, folder=out+'/'+name;
    mkdirSync(folder,{recursive:true});
    if(existsSync(folder+'/manifest.json'))throw Error('Completed take exists. Choose another --out.');
    await page.evaluate(time=>{
      const g=window.__game;
      g.hold(true);g.settings.time=time;g.settings.weather='clear';g.env.set(time,'clear',true);
      g.weatherTick(0);g.env.flushEnv();
      g.time=0;g.steps=0;
    },time);
    const info=await page.evaluate(traverse,{route,mph,quality,clip:true});
    assert.equal(info.time,time);assert.equal(info.cam,route.cam);assert.equal(info.quality,'ultra');
    assert(info.metres>route.start+mph*.44704*frames/30+7);
    const trace=[],unique=new Set();
    let metrics;
    try {
      for(let i=0;i<frames;i++){
        const state=await page.evaluate(()=>window.__cityClip.next());
        assert.deepEqual(errors,[]);assert.deepEqual(state.failures,[]);
        assert(!state.done);assert.equal(state.ticks,4*(i+1));assert.equal(state.contact,0);
        assert(state.s>(trace.at(-1)?.s??route.start));
        const png=await page.screenshot({type:'png',timeout:300000});
        assert.equal(png.readUInt32BE(16),2556);assert.equal(png.readUInt32BE(20),1179);
        const hash=createHash('sha256').update(png).digest('hex');
        assert(!unique.has(hash),'duplicate comparison frame '+i);unique.add(hash);
        writeFileSync(folder+'/'+String(i).padStart(3,'0')+'.png',png);
        trace.push({...state,hash});
        if(i%10===0)console.log(name,i,frames,state.s.toFixed(1));
      }
    }finally{
      metrics=await page.evaluate(()=>{const m=window.__cityClip.finish();delete window.__cityClip;return m});
      writeFileSync(folder+'/trace.json',JSON.stringify({take,gameHash,info,metrics,trace},null,2));
    }
    assert.deepEqual(metrics.failures,[]); assert.equal(metrics.ticks,frames*4);
    assert(metrics.peakLateral<=2&&metrics.peakCalls>0&&metrics.peakTriangles>0);
    // Pad the odd source height by one black pixel so YUV420 preserves every row.
    const enc=spawnSync('ffmpeg',['-v','error','-y','-threads','1','-framerate','30','-i',folder+'/%03d.png',
      '-frames:v',String(frames),'-vf','pad=iw:ih+1:0:0:black','-c:v','libx264','-threads','2','-crf','17','-pix_fmt','yuv420p',
      '-movflags','+faststart','-an',folder+'/temp.mp4'],{encoding:'utf8'});
    assert.equal(enc.status,0,enc.stderr);
    const probe=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries',
      'stream=width,height,nb_read_frames,r_frame_rate,duration','-of','json',folder+'/temp.mp4'],{encoding:'utf8'});
    assert.equal(probe.status,0,probe.stderr);
    const [stream]=JSON.parse(probe.stdout).streams;
    assert.equal(+stream.nb_read_frames,frames);assert.equal(stream.width,2556);assert.equal(stream.height,1180);
    assert.equal(+stream.duration,frames/30);assert.equal(stream.r_frame_rate,'30/1');
    renameSync(folder+'/temp.mp4',out+'/'+name+'.mp4');
    writeFileSync(folder+'/manifest.json',JSON.stringify({take,rotate,gameHash,stream,unique:unique.size},null,2));
    console.log('Saved',name,stream);
  }
},{rotate});

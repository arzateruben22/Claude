// Build the review HTML with tools/motion/build.mjs, then run
// node tools/motion/compare.mjs tests/out/motion/site after
// Use the frozen audit clips on the left. Capture the right from a single
// build, at the same 60 simulation steps and 15 camera frames per second.
// Optional third argument: a separately captured 30 fps gait reel tag.
// Replace only the first four chapters, recording both viewer hashes.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync, renameSync, copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';

const [site='tests/out/motion/site',tag='after',gait] = process.argv.slice(2);
assert.match(tag,/^[a-z0-9-]+$/);
assert.notEqual(tag,'audit');
const shots=[
  ['mateo-reyes-walk','01    WALK    /    JORDY'],
  ['chad-jog','02    RUN    /    CHAD'],
  ['danny-tran-stop','03    STOP    /    DANNY'],
  ['kate-morgan-corner','04    TURN    /    KATE'],
  ['marcus-bell-wave','05    WAVE    /    TYRONE'],
  ['luna-talk','06    TALK    /    LUNA'],
  ['mateo-reyes-sit','07    SIT    /    JORDY'],
  ['kate-morgan-two-step','08    DANCE    /    KATE']
];
const src=resolve('tests/out/motion');
const original=join(src,tag);
const names=shots.map(a=>a[0]).join('|');
let cut;
if(gait){
  assert.match(gait,/^[a-z0-9-]+$/);
  assert(gait!==tag&&gait!=='audit');
  cut=JSON.parse(readFileSync(join(original,'comparison.json'),'utf8'));
  assert.equal(cut.next,createHash('sha256').update(readFileSync(join(site,'index.html'))).digest('hex'));
  assert.deepEqual(cut.shots,shots);
}else{
  execFileSync(process.execPath,['tools/motion/film.mjs',site,tag,'--all','--match=^('+names+')$'],{stdio:'inherit'});
}
const out=gait?join(src,gait):original;

const run=(...args)=>execFileSync('ffmpeg',['-v','error','-filter_complex_threads','1','-threads','1','-y',...args]);
const left=join(src,'audit/clips'),right=join(original,'clips'), list=[];
let prior, next, revised;
for(const [name,title] of shots) {
  const a=join(left,name),b=join(right,name);
  const {siteHash:H,index:first,...before}=JSON.parse(readFileSync(a+'.json','utf8'));
  const {siteHash:J,index:second,...after}=JSON.parse(readFileSync(b+'.json','utf8'));
  prior??=H;next??=J;
  assert.equal(H,prior);assert.equal(J,next);
  assert.notEqual(H,J);
  // New actions shift the dropdown index. Verify the actual shot name
  // against its file as well as matching both exports and sampling clocks.
  assert(Number.isSafeInteger(first)&&Number.isSafeInteger(second));
  assert.equal(before.who+'-'+before.move,name);
  assert.deepEqual(before,after);
  assert.equal(before.width,216);
  assert.equal(before.fps,15);
  assert(before.duration>=3.75);
  let source=b, select='';
  if(cut){
    assert.equal(prior,cut.prior);
    assert.equal(next,cut.next);
    if(list.length>=4){
      copyFileSync(join(original,name+'.part.mp4'),join(out,name+'.part.mp4'));
      list.push("file '"+name+".part.mp4'");
      continue;
    }
    source=join(out,'clips',name);
    const {siteHash,index,...motion}=JSON.parse(readFileSync(source+'.json','utf8'));
    revised??=siteHash;
    assert.equal(revised,siteHash);
    assert(revised!==prior&&revised!==next&&index===second);
    assert.deepEqual(motion,{...after,fps:30});
    // Each camera records after a tick. 30 Hz frame 1 (zero based) and
    // 15 Hz frame 0 both represent tick 4. Sample 1, 3, 5... unchanged.
    select='select=mod(n\\,2),';
  }
  // 3.75 s of action per comparison. Both cameras share each sample.
  const clock='crop=432:288:10:38,setpts=(PTS-STARTPTS)*4,fps=24,trim=end_frame=360';
  const text=(x,y,font,color,t)=>'drawtext=font=DejaVuSans-Bold:fontsize='+font+':fontcolor='+color+':x='+x+':y='+y+':text='+t;
  const filters=[
    '[0:v]'+clock+'[a]','[1:v]'+select+clock+'[b]',
    '[a][b]hstack,pad=928:416:32:70:color=0x0a111b,drawbox=x=462:y=70:w=4:h=288:t=fill:color=0x0a111b,'+
    text(32,27,18,'0xCBD2DB','BEFORE')+','+text(480,27,18,'0x76e5cd','AFTER')+','+text(32,377,16,'white',title)+','+
    text(663,377,14,'0xb4c1d0','FRONT + SIDE    /    0.25x')
  ];
  run('-i',a+'.mp4','-i',source+'.mp4','-filter_complex',filters.join(';'),'-an','-c:v','libx264','-pix_fmt','yuv420p',
    '-threads','1','-preset','veryfast','-crf','17',join(out,name+'.part.mp4'));
  list.push("file '"+name+".part.mp4'");
}
writeFileSync(join(out,'parts.txt'),list.join('\n')+'\n');
const part=join(out,'comparison.part.mp4');
run('-f','concat','-safe','1','-i',join(out,'parts.txt'),'-c','copy','-movflags','+faststart',part);
const seconds=Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',part]));
assert(Math.abs(seconds-120)<.02);
renameSync(part,join(out,'comparison.mp4'));
const updates=cut?{chapters1to4:revised,chapters5to8:next}:undefined;
writeFileSync(join(out,'comparison.json'),JSON.stringify({prior,next,updates,shots,seconds},null,2));

// Run from top-speed-ultra. Assemble verified media and notes for review.
// node tools/motion/review-pack.mjs stride30-studio 6d143e11e [patio27b]
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {dirname,join,relative,resolve} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync,readdirSync,renameSync} from 'node:fs';
import assert from 'node:assert/strict';

const [viewer,source,venue]=process.argv.slice(2);
assert.match(viewer,/^[a-z0-9-]+$/);
assert.match(source,/^[0-9a-f]{7,40}$/);
if(venue)assert.match(venue,/^[a-z0-9-]+$/);
const root=resolve('tests/out/motion');
const notes=resolve('docs/motion');
const dir=join(root,'pack-'+Date.now());
const target=join(root,'OC-Ultra-Motion-Review.zip');
const files=new Set();
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const add=(from,to)=>{
  assert(!files.has(to)&&resolve(dir,to).startsWith(dir+'/'));
  mkdirSync(dirname(join(dir,to)),{recursive:true});
  copyFileSync(from,join(dir,to));files.add(to);
};
const text=(to,value)=>{
  assert(!files.has(to)&&resolve(dir,to).startsWith(dir+'/'));
  mkdirSync(dirname(join(dir,to)),{recursive:true});
  writeFileSync(join(dir,to),value);files.add(to);
};
const site=join(root,viewer,'index.html');
const version=execFileSync('git',['rev-parse',source],{encoding:'utf8'}).trim();
const rev=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
// An archived package remains reproducible after the optional control
// adapter changes. Require the exact HTML and both recorded source trees.
const record=join(notes,'review/standalone-30.json');
const pinned=JSON.parse(readFileSync(record,'utf8'));
if(viewer===pinned.viewer){
  assert.equal(version,pinned.source);
  const tree=path=>execFileSync('git',['rev-parse',version+':top-speed-ultra/'+path],{encoding:'utf8'}).trim();
  assert.equal(tree('src'),pinned.gameTree);
  assert.equal(tree('tools/motion/studio'),pinned.studioTree);
  assert.equal(hash(site),pinned.sha256);
  assert.equal(readFileSync(site).length,pinned.bytes);
  add(record,'review/standalone-30.json');
} else {
  assert.equal(execFileSync('git',['diff','--name-only',version,'--','src','tools/motion/studio'],{encoding:'utf8'}),'');
}
add(site,'index.html');
const checked=['portrait','landscape'].every(img=>existsSync(join(root,viewer,img+'.png')));
if(checked)for(const img of ['portrait','landscape'])add(join(root,viewer,img+'.png'),'review/latest-'+img+'.png');
for(const name of ['OC-Ultra-motion-comparison','stride-28']) {
  for(const ext of ['mp4','json'])add(join(notes,'review',name+'.'+ext),'review/'+name+'.'+ext);
}
const metadata=file=>JSON.parse(readFileSync(join(dir,'review',file+'.json'),'utf8'));
assert.equal(metadata('OC-Ultra-motion-comparison').updates.chapters1to4,metadata('stride-28').version);
for(const f of readdirSync(join(notes,'review'))){
  // The optional thumb pad and the two-branch comparison have their own download.
  if(f==='driver-pad.txt'||f==='thumbpad.txt')continue;
  if(/\.(txt|log)$/.test(f)||['stride-28.jpg','reversal-31.jpg','run-contact.jpg','phone-portrait.png','phone-landscape.png','walk-28.jpg','jog-28.jpg',
    'stop-settled.jpg','stop-early-fidget.jpg','turn-28.jpg','clap-28.jpg','patio-7s.jpg','handshake-final.png'].includes(f))
    add(join(notes,'review',f),'review/'+f);
}
if(venue){
  const page=join(root,venue);
  const proof=JSON.parse(readFileSync(join(page,'proof.json'),'utf8'));
  assert(proof.seconds===60&&proof.mode==='still'&&proof.maxDrift<.01);
  assert.equal(hash(join(page,'film.mp4')),proof.videoSHA256);
  for(const [src,dst] of [['film.mp4','patio-60.mp4'],['proof.json','patio-60.json'],['review.jpg','patio-60.jpg']]){
    add(join(page,src),'review/'+dst);
  }
}
const pages=['README.md','METRICS-BEFORE.md','REVIEW.md','TESTS.md','BASELINE.md','SOURCES.md','INTEGRATION.md','WORST-30.md','LOG.md'];
const repo='https://github.com/arzateruben22/Claude/blob/'+rev+'/';
for(const name of pages){
  const md=readFileSync(join(notes,name),'utf8');
  // Keep small evidence files offline. Link older and larger material
  // to the recorded revision so local paths remain useful after unzip.
  text(name,md.replace(/\]\(([^\s)]+)\)/g,(all,link)=>{
    const short=link.split('#')[0];
    if(!short||files.has(short)||pages.includes(short)||/^https?:/.test(short))return all;
    const path=relative(resolve('..'),resolve(notes,short));
    return ']('+repo+path+(link.slice(short.length))+')';
  }));
}
text('START-HERE.txt',[
  'OC Ultra  /  Human motion',
  '',
  '1. Extract the entire archive. Open index.html in a browser, or serve that one file on a private site.',
  '2. Watch review/stride-28.mp4 at normal speed. Four takes, 16 seconds, 30 fps.',
  '3. Watch review/OC-Ultra-motion-comparison.mp4 at quarter speed. Eight paired takes, two minutes.',
  venue?'4. Watch review/patio-60.mp4 for a real fixed first-person camera at Saturday 21:00.':
    '4. The patio minute is still recording. review/patio-7s.jpg shows one game frame at 7.3 seconds.',
  '5. Read REVIEW.md for the scores and five weakest actions. TESTS.md and INTEGRATION.md explain limits.',
  '',
  'The viewer includes the shared movement code at '+source+'.',
  'It contains the full catalog for inspection. The studio does not simulate player input latency.',
  'The normal-speed reel and the first four comparison chapters use db219b0c7.',
  'The later chapters use 6ab56dc9c, with 55addddc6 as the original on the left.',
  'The patio uses f4954e774. The controller pickup and missed-draw fixes came later.',
  checked?'The latest portrait and landscape images are from this viewer in desktop Chromium.':
    'Viewer phone images show the earlier db219b0c7 build in desktop Chromium.',
  'Physical iPhone performance and the separate Part 4 character are outside this check.',
  'The full development record links to the private repository and requires access.',
  '',
  'Viewer SHA-256 '+hash(site),
  'Documentation '+rev,
  ''
].join('\n'));
text('SHA256SUMS.txt',[...files].sort().map(file=>hash(join(dir,file))+'  '+file).join('\n')+'\n');
const archive=dir+'.zip';
execFileSync('zip',['-q','-1',archive,...files],{cwd:dir});
execFileSync('unzip',['-tqq',archive]);
execFileSync('sha256sum',['--check','--quiet','SHA256SUMS.txt'],{cwd:dir});
renameSync(archive,target);
console.log(target,files.size,'files',hash(target));

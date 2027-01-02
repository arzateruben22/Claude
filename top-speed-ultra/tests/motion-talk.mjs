// node tests/motion-talk.mjs [--break]
// The fault replays the same timer regardless of the utterance, as before.
// Separate visual takes check the live decals. These assertions exercise
// the actual cue timing, not rendered pixels or an audio decoder.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {transform} from 'esbuild';
const text=await readFile(new URL('../src/onfoot/people/utterance.ts',import.meta.url),'utf8');
const {code}=await transform(text,{loader:'ts',format:'esm'});
const {Utterance}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const broken=process.argv.includes('--break');
function speak(line,rate,seconds=3) {
  const u=new Utterance(()=>.33);
  u.say(broken?'Hi.':line,seconds);
  const shape=[], beats=[], lift=[], gaze=[];
  for(let i=1;i<=seconds*rate;i++){
    u.step(1/rate,0);
    shape.push(u.shape);beats.push(u.stroke);lift.push(u.lift);gaze.push(Math.abs(u.glance));
  }
  assert.ok(shape[0]>0,'Mouth did not start');
  assert.equal(shape.at(-1),0,'Mouth did not close on time');
  assert.equal(u.active,false);
  return {shape,beats,lift,gaze};
}
const line='Five bright moons, by our hotel?';
let prev;
for(const rate of [30,60,120]){
  const {shape,beats,lift,gaze}=speak(line,rate);
  assert.notDeepEqual(shape,speak('Hi.',rate).shape,'Timing ignores the words');
  assert.ok(new Set(shape).size>=6,'Too few shapes');
  // The question above contains no open A. Count the six *speaking*
  // cues separately from silence and check the sound each belongs to.
  const all=speak('Move it, fall back.',rate).shape;
  assert.deepEqual([...new Set(all)].sort(),[0,1,2,3,4,5,6],'Missing mouth cue');
  for(const [index,word] of ['a','e','o','f','s','m'].entries()){
    assert.equal(speak(word,rate,1).shape[0],index+1,'Wrong cue for '+word);
  }
  assert.ok(Math.max(...lift)>.45 && Math.max(...beats)>.45,'Question or beat missing');
  assert.ok(Math.max(...gaze)>.7 && gaze.at(-1)<.1,'Gaze did not return');
  if(prev)assert.deepEqual(shape.filter((_,i)=>i%2),prev,'Rate-dependent syllables');
  const pauses=speak('One, one',rate).shape;
  const mid=pauses.slice(Math.floor(rate*1.3),Math.floor(rate*1.7));
  assert.ok(mid.every(s=>s===0),'Comma not held');
  assert.ok(Math.max(...speak('One. Two.',rate).lift)===0,'Statement moved as a question');
  const u=new Utterance(()=>.41);
  u.hear(2.4);
  let nod=0,lean=0,blink=0,closed=false;
  const blinks=[];
  for(let i=1;i<=18*rate;i++){
    u.step(1/rate,i<3*rate?0:.34);
    nod=Math.max(nod,u.nod);lean=Math.max(lean,u.lean);
    if(u.blink&&!closed) {
      if(blink)assert.ok((i-blink)/rate>=2 && (i-blink)/rate<=8,'Blink spacing');
      blink=i;blinks.push(i/rate);
    }
    assert.equal(u.shape,0,'Listener talked over the speaker');
    closed=u.blink;
  }
  assert.ok(blinks.length>=3&&nod>.5&&lean>.8&&u.nod<.01&&u.lean<.01);
  u.say('Open!',1);
  u.step(.15,0,0);assert.equal(u.shape,0);
  u.step(.15,0,.75);assert.ok(u.shape>0);
  u.say('Mmm',.5);u.step(.02,0);assert.equal(u.shape,6);
  u.step(.6,0);assert.equal(u.shape,0);
  console.log('PASS',rate,'Hz shapes',new Set(shape).size,'blink at',blinks.map(x=>x.toFixed(2)),'nod',nod.toFixed(2),'lean',lean.toFixed(2));
  prev=shape;
}

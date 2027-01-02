// node tests/motion-conversation.mjs
// node tests/motion-conversation.mjs --break  (expect a detected missing line)
import {build} from 'esbuild';
import assert from 'node:assert/strict';
const {outputFiles}=await build({stdin:{contents:`
export * from './src/onfoot/engine/onfoot-social';
export * from './src/onfoot/venues/sportsbar/conversation';
export * from './src/onfoot/people/utterance';`,loader:'ts',resolveDir:process.cwd()},write:false,format:'esm',bundle:true});
const {Greeter,guestLine,welcome,Utterance}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
for(const hz of [30,60,120]){
  const cues=[], lines=[], listening=[];
  const group={id:9,members:[1,2,3,4,0],speaker:1,turnT:2};
  const members=group.members.map(id=>{
    const voice=new Utterance(()=>.55);
    const p={
      say(text,s){lines.push({id,text,s});voice.say(text,s)},
      hear(s){listening.push({id,s});voice.hear(s)},
      gesture(name,delay=0){cues.push({id,name,delay})},
      seated(){return 0},rising(){return false},
    };
    return {id,p,voice,shownP:p,mode:'live',hand:{},name:'Guest '+id,x:id-1.5,z:3,heading:Math.PI,grp:group};
  });
  const [a,b,c,d]=members;
  const room={
    npc(id){return members.find(n=>n.id===id)},
    bodyOf(id){assert(id>0,'Unexpected player animation');return id===4?null:this.npc(id)?.p},
    present(g,id){return g===group&&id!==3}
  };
  if(!process.argv.includes('--break'))guestLine(room,1,'Move it, fall back.',3,100);
  assert.equal(lines.length,1,'Speaker never received line');
  assert.deepEqual(lines[0],{id:1,text:'Move it, fall back.',s:1.915});
  assert.deepEqual(listening,[{id:2,s:1.915}]);
  assert.equal(a.sayTill,101.915);
  const shapes=new Set();
  let leaned=false,nodded=false;
  for(let i=0;i<hz*3;i++){
    for(const n of members)n.voice.step(1/hz,0);
    shapes.add(a.voice.shape);
    assert.equal(b.voice.shape,0,'Listener talked over speaker');
    leaned ||= b.voice.lean>.25;
    nodded ||= b.voice.nod>.12;
    assert.equal(c.voice.lean+d.voice.lean,0,'Hidden or absent listener moved');
  }
  assert(leaned&&nodded);
  assert.equal(a.voice.shape,0);
  assert.equal(shapes.size,7,'Missing rest or one of six mouth cues');
  group.turnT=.75;
  guestLine(room,1,'Longer than the available turn',4,111);
  assert.equal(lines.at(-1).s,.75);
  guestLine(room,4,'Only heard',2,112);
  assert.equal(lines.length,2,'Card allocated a voice');
  assert.equal(listening.filter(n=>n.id===2).length,3,'Visible listener missed card');
  for(const n of [{path:{}},{exit:true},{fan:true},{partying:true},{clip:'cheer'},
    {hand:{drink:{}}},{hand:{food:{}}},{shownP:null},{mode:'queued'}]){
    welcome({...a,...n},null,false);
  }
  a.p.seated=()=>1; b.p.rising=()=>true; welcome(a,b,false);
  a.p.seated=()=>0; b.p.rising=()=>false; welcome(a,b,true);
  assert.deepEqual(cues,[],'Motion overrode a seat, a held object, another action or Reduce Motion');
  const g=new Greeter({
    player:{x:0,z:0},facing:()=>0,venue:'bar',hour:()=>21,
    groups:()=>[{id:9,cx:0,cz:3,members:[a,b]}],free:()=>true,quiet:()=>true,sees:()=>true,
    welcome:(by,partner)=>welcome(by,partner,false),
    say(n,text,s){guestLine(room,n.id,text,s,114)},chips(){},hush(){},attend(){},you(){}
  },()=>.9);
  for(let i=0;i<1.5*hz;i++)g.tick(1/hz);
  assert.equal(g.count,1);
  assert.equal(cues.length,2);
  assert.equal(cues[0].id,lines.at(-1).id);
  assert.equal(cues[0].delay,0);
  assert.notEqual(cues[0].id,cues[1].id);
  assert.equal(cues[1].name,'lazy-wave');
  assert(cues[1].delay>=.34&&cues[1].delay<=.71);
  console.log('PASS',hz,'Hz, six speaking poses and rest, listener response, turn limit, staggered greetings and busy hands');
}

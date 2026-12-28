// node --test tests/guest-visits.mjs — runs the same scheduler and reply banks as both venue builds.
import { build } from 'esbuild';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const {outputFiles} = await build({stdin: { contents: `
  export * from './src/onfoot/engine/guest-visits';
  export { Replies, maskLine } from './src/onfoot/venues/sportsbar/chat';
  export { TYPED } from './src/onfoot/lot57/talk';
  export { ColliderSet, box } from './src/onfoot/lot57/collide';
`, loader:'ts', resolveDir:process.cwd() }, write:false, format:'esm', bundle:true });
const {GuestVisits, Replies, maskLine, TYPED, localReaction, outfitName, ColliderSet, box} =
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const person = (id=1,x=0,z=3.5) => ({id,name:id===1?'Dee':'Bo',x,z,heading:0});
function room(seed=1) {
  const player={x:0,z:0}, guests=[person()], messages=[], menu=[];
  let seconds=0, enabled=true;
  const scene={
    player, guests:()=>guests, set:new ColliderSet(),
    standing:()=>true, busy:()=>false, voiceGain:()=>0,
    audible:n=>Math.hypot(player.x-n.x,player.z-n.z)<4.8,
    nearby:()=>({game:'pool',tv:'Tied!',playing:'Nice shot!'}),
    car:'Rossini GT', outfit:outfitName([{kind:'workJacket'}]),
    say:(n,line)=>messages.push({id:n.id,line,seconds}), you:line=>messages.push({id:0,line,seconds}),chips:p=>menu.push(p),
  };
  const visits = new GuestVisits(scene,()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296));
  const tick=n=>{for(let i=0;i<Math.round(n*30);i++){
    const before=guests.map(g=>[g.x,g.z]); seconds+=1/30; visits.tick(1/30,enabled);
    guests.forEach((g,i)=>assert(Math.hypot(g.x-before[i][0],g.z-before[i][1])<=1.12/30+1e-7,'guest jumped'));
  }};
  return {scene,visits,player,guests,messages,menu,tick,setEnabled:v=>enabled=v};
}
test('real guest walks over, asks a question and returns to the reserved spot. No player movement',()=>{
  const {guests:[n],visits:v,player:p,tick,messages,menu}=room();
  // (since 2026-12-21 they turn to you on the spot first, then set off, engine/stride.ts: 2.4 s for this walk, where it was 1.7)
  tick(4.4);assert.equal(v.report().phase,'approach');assert.equal(n.z,3.5);assert(Math.abs(n.heading)>.8,'turns to the player first');
  tick(1);assert.equal(v.report().phase,'approach');assert(n.z<3.5 && n.z>1.65);assert(Math.abs(Math.abs(n.heading)-Math.PI)<.35,'faces the way they walk');
  tick(1.2);assert.equal(v.report().phase,'talk');assert.equal(v.speaker,n);assert(v.offering);
  assert.equal(n.z,1.65);assert.deepEqual(p,{x:0,z:0});
  assert(v.reply(0)); assert(!v.reply(0));tick(1.5);assert(v.offering);assert(v.reply(1));tick(8);
  assert.deepEqual(n,person());assert.equal(v.report().phase,'quiet');
  assert.deepEqual(messages.map(m=>m.id),[1,0,1,0,1]); assert.equal(menu.at(-1),null);
});
test('no walk-up through furniture or another person, while moving, or during another action',()=>{
  for (const mode of ['wall','person','moving','blocked','menu','out-of-earshot']) {
    const {scene,visits:v,player,guests,tick,setEnabled}=room();
    if(mode==='wall'){
      // Clear straight ahead, but the edge of the table would catch a shoulder.
      scene.set.add(box(.25,2.2,.12,.45,0,'table'));scene.set.rebuild();
      assert.equal(scene.set.ray(0,3.5,0,1.65),1);
    }
    if(mode==='person') guests.push(person(2,0,2.1));
    if(mode==='blocked') setEnabled(false);
    if(mode==='menu') scene.busy=()=>true;
    if(mode==='out-of-earshot') scene.audible=()=>false;
    for(let i=0;i<300;i++){if(mode==='moving')player.x+=.02;tick(1/30)}
    assert.equal(v.report().approaches,0,mode);
    if(['blocked','menu','out-of-earshot'].includes(mode)) assert.equal(v.report().count,0);
  }
});
test('walk away or take an action mid-conversation, guest returns without holding the player',()=>{
  for(const leave of [true,false]){
    const {visits:v,player,guests:[n],menu,tick,setEnabled}=room();tick(6.6);assert(v.offering);
    if(leave)player.x=8;else setEnabled(false);
    tick(.1);assert.equal(menu.at(-1),null);assert.equal(v.speaker,undefined);
    tick(3);assert.deepEqual(n,person());assert.equal(player.x,leave?8:0);
  }
});
test('randomised ten-minute visits obey cooldown, banter stays nearby and all ambient topics appear',()=>{
  const topics=new Set(), counts=[];
  for(let seed=1;seed<=24;seed++){
    const {visits:v,scene,guests,tick,messages}=room(seed);
    scene.standing=()=>false;guests.push(person(2,1,3));
    let prev=-1,last=0;
    for(let i=0;i<1200;i++){
      tick(.5);const s=v.report(); if(s.count===last)continue;
      if(prev!==-1)assert((i-prev)*.5>=24,'unsolicited call too soon');
      topics.add(s.topic);last=s.count;prev=i;
      if(s.topic==='banter')assert(messages.at(-1).line.startsWith(messages.at(-1).id===1?'Bo':'Dee'));
    }
    counts.push(last);assert(last>=11&&last<=21);
  }
  for(const topic of ['game','tv','banter','drink','outfit','car','call'])assert(topics.has(topic),topic);
  console.log('24 seeded ten-minute visits, unsolicited starts',Math.min(...counts),'to',Math.max(...counts));
});
test('one parked greeting, real car and outfit, then quiet',()=>{
  const {scene,visits:v,tick}=room(),lines=[];
  assert.equal(scene.outfit,'jacket');
  for(let i=0;i<8;i++)v.parked(l=>lines.push(l));
  assert.equal(lines.length,1);assert.match(lines[0],/Rossini GT/);tick(15);assert.equal(v.report().count,0);
});
for(const [venue,bank] of [['sportsbar',undefined],['lot57',TYPED]])test(venue+' replies remember only this speaker this visit',()=>{
  const {guests:[n],visits:v}=room(),lines=new Replies(bank);
  const reply=(s,who=n,memory=v)=>memory.typed(who,maskLine(s).text,lines).line;
  assert.equal(reply('you look dumb'),'That just sounds like a hater talking. Am I right, guys?');
  assert.equal(reply('***'),'Get a load of this guy.');
  reply('my car');assert.match(reply('remember?'),/ride/);
  assert.match(reply('my car'),/Twice/);assert.doesNotMatch(reply('my car',person(2)),/Twice/);
  v.choice(n,'Keep score.');assert.match(reply('remember?'),/Keep score/);
  assert.doesNotMatch(reply('remember?',n,room().visits),/Keep score/);
});
test('reactions can only use installed voices. A muted or busy device is silent',()=>{
  const output=[];globalThis.document={hidden:false};globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  const voices=[{lang:'en-US',localService:false}];
  globalThis.speechSynthesis={getVoices:()=>voices,speak:u=>output.push(u)};
  localReaction('test',1);assert.equal(output.length,0);
  voices.push({lang:'en-US',localService:true});
  localReaction('test',0);localReaction('Tied!',1);
  speechSynthesis.pending=true;localReaction('test',1);
  assert.equal(output.length,1);assert.equal(output[0].voice,voices[1]);assert.equal(output[0].text,'Tied!');
});
test('score and game reactions share the encounter budget and never take input',()=>{
  const {visits:v,tick,messages,menu,setEnabled}=room();setEnabled(false);
  tick(25);assert(v.reaction('What a game!', 'game'));assert(!v.reaction('Tied!', 'tv'));
  tick(23);assert(!v.reaction('Tied!', 'tv'));
  tick(2);assert(v.reaction('Tied!', 'tv'));assert.equal(messages.length,2);assert.equal(menu.length,0);
});
test('twelve simulated ten-minute standing visits: every walk-up reaches speaking distance and returns before the next',()=>{
  let total=0, conversations=0, minimum=Infinity;
  for(let seed=1;seed<=12;seed++){
    const {visits:v,guests:[n],tick}=room(seed);
    let at=-Infinity, previous='quiet', arrivals=0;
    for(let i=0;i<6000;i++){
      tick(.1); const s=v.report(); if(s.phase===previous)continue;
      if(s.phase==='approach'){
        assert.equal(previous,'quiet');minimum=Math.min(minimum,(i-at)/10);at=i;total++;
      }
      if(s.phase==='talk'){
        assert.equal(previous,'approach');assert(Math.abs(n.z-1.65)<.001);
        assert(s.choices);arrivals++;
      }
      if(s.phase==='quiet')assert.deepEqual(n,person());
      previous=s.phase;
    }
    assert(arrivals>=3);conversations+=arrivals;
  }
  console.log('12 seeded ten-minute standing visits, attempts',total,'arrivals',conversations,'shortest walk-up interval (s)',minimum);
  assert(minimum>=24);assert(conversations>=total-12);
});

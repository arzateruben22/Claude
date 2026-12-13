// Exercise both flag states with a simulated live-rooms transport. No network is required.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';

async function bundle(enabled) {
  const outfile='tests/out/social/club-'+enabled+'.mjs';
  await build({stdin:{contents:`
    export * from './src/net/clubRoom.ts';
    export * from './src/game/clubProfile.ts';
  `, resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',outfile,
  define:{'import.meta.env.VITE_CLUB_ROOMS':JSON.stringify(String(enabled))}});
  return import(pathToFileURL(outfile));
}

const store = new Map();
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
const off = await bundle(false);
const auth = {allowed13Plus:true,token:'stub',code:'OC-57'};
const pos = () => ({x:0,z:0,h:.48});
const forbidden = () => { throw Error('A disabled room touched the transport'); };
assert.equal(await off.joinClub(auth,pos,forbidden),null);
const on = await bundle(true);
for(const change of [{token:''},{code:'!code'},{allowed13Plus:false}]) {
  assert.equal(await on.joinClub({...auth,...change},pos,forbidden),null);
}
store.set('tsu.club.v1',JSON.stringify({alias:'Private name',crew:1000,colour:-6}));
assert.equal(on.raceAlias(),'Slipstream');
assert.ok(on.saveClub({alias:1,crew:2,colour:3}));
assert.equal(on.raceAlias(),'[APX] Sunflare');

const calls=[],listeners={};
const record = name=>(...args)=>calls.push([name,...args]);
const players = [{id:'A',handle:'Private name',x:0,z:20},{id:'B',handle:'Nightfall',x:14,z:15}];
const directory = {
  entries:async()=>[
    {sid:'A',alias:900,mutual:true,mileMs:58000},
    {sid:'B',alias:4,mutual:false,mileMs:44000},
    {sid:'C',alias:2,mutual:false,mileMs:1},
  ],
  request:record('request'), remove:record('remove'), report:record('dir-report'), block:record('dir-block'),
};
const room = {
  kind:'online',id:'me',problem:'',
  async open(params){assert.equal(params.handle,'Sunflare');assert.equal(params.venue,'lot57');return ''},
  join(location,me){
    assert.equal(location,'lot57');const state=me();assert.equal(state.voice,false);assert.equal(state.talking,false);
  },
  on(name,fn){listeners[name]=fn;return ()=>delete listeners[name]},
  signal:forbidden,sendText:record('text'),leave:record('left'),block:record('block'),report:record('report'),
  peers:()=>players,
};
const c=await on.joinClub(auth,pos,()=>({room,directory}));
assert.deepEqual(c.people().map(p=>p.alias),['Driver','Nightfall']);
const {friends,board}=await c.lists();
assert.deepEqual(friends.map(f=>f.alias),['Driver']);
assert.deepEqual(board.map(r=>r.ms),[44000,58000]);
for(const text of ['1234567890','contact@example.net','My name is Martin','I am at 75 Broadway','ass','https://example.com'])assert.equal(c.send(text),false);
assert.equal(c.send('Good race!'),true);
assert.equal(c.send('Hello!'),false);
for(const m of [{from:'A',text:'Hello!'},{from:'B',text:'Hello!'},{from:'A',text:'Call me at 555-123-4567'},{from:'unknown',text:'Hello!'}])listeners.text(m);
assert.deepEqual(c.messages().map(m=>m.text),['Hello!']);
for(const item of [friends[0],board[0],c.messages()[0],c.people()[0]]) {
  assert.equal(typeof item.report,'function');assert.equal(typeof item.block,'function');
}
await friends[0].remove();await c.people()[1].request();
await c.messages()[0].report('safety');await board[1].block();
assert.deepEqual(calls.map(c=>c[0]),['text','remove','request','report','dir-report','block','dir-block']);
assert.deepEqual(c.messages(),[]);
assert.equal((await c.lists()).friends.length,0);
assert.equal((await c.lists()).board.length,1);
listeners.block({from:'B',to:'me',on:true});
assert.deepEqual(c.people(),[]);
assert.equal((await c.lists()).board.length,0);
c.leave();assert.equal(c.send('Hello!'),false);assert.deepEqual(listeners,{});
console.log('PASS: disabled flag, eligibility gates, alias allowlist, muted presence, radius, phrase/rate filter, mutual friends, ranked board, reports, two-way blocks and teardown');
